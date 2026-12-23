import { createHash, randomBytes } from 'node:crypto'
import { serverSupabaseServiceRole } from '#supabase/server'

export default defineEventHandler(async event => {
  await enforceRateLimit(event, { scope: 'admin-forgot-pwd', maxHits: 3, windowSeconds: 600 })
  const parsed = await readValidatedBody(event, body => adminForgotPasswordSchema.safeParse(body))
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: parsed.error.issues[0]?.message || 'Invalid email address'
    })
  }

  const email = parsed.data.email.toLowerCase().trim()
  const admin = serverSupabaseServiceRole<Database>(event)

  // 1. Check if email belongs to an active admin
  const { data: profile } = await admin
    .from('profiles')
    .select('id, full_name, is_admin')
    .ilike('email', email)
    .maybeSingle()

  // Always return { ok: true } even if not found to prevent email enumeration
  if (!profile?.is_admin || !profile.id) {
    return { ok: true }
  }

  // 2. Generate secure 32-byte token & store only its SHA-256 hash
  const rawToken = randomBytes(32).toString('hex')
  const tokenHash = createHash('sha256').update(rawToken).digest('hex')
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString() // 30 minutes

  // Invalidate any previous unused tokens for this admin
  await admin
    .from('admin_password_resets')
    .update({ used_at: new Date().toISOString() })
    .eq('user_id', profile.id)
    .is('used_at', null)

  const { error: insertErr } = await admin.from('admin_password_resets').insert({
    user_id: profile.id,
    token_hash: tokenHash,
    expires_at: expiresAt
  })

  if (insertErr) {
    throw createError({ statusCode: 500, statusMessage: 'Could not generate reset token' })
  }

  // 3. Send Trove-branded email via Resend
  const config = useRuntimeConfig(event)
  const sellerUrl = String(config.public.sellerUrl || getRequestURL(event).origin).replace(
    /\/$/,
    ''
  )
  const resetUrl = `${sellerUrl}/admin/reset-password?token=${encodeURIComponent(rawToken)}`

  const delivered = await sendTroveEmail({
    to: email,
    subject: 'Reset Your Trove Admin Password',
    heading: 'Admin Password Reset Request',
    bodyHtml: `
      <p>Hi ${profile.full_name || 'Staff Member'},</p>
      <p>We received a request to reset your <strong>Trove Operations Portal</strong> password. Click the button below to choose a new password. This link expires in <strong>30 minutes</strong>.</p>
      <p style="font-size:12px;color:#64748b;">If you did not request this reset, you can safely ignore this email.</p>
    `,
    ctaLabel: 'Set New Admin Password',
    ctaUrl: resetUrl
  })

  if (!delivered) {
    console.warn(
      `[Admin Reset] Email not delivered to ${email}. Check RESEND_API_KEY and EMAIL_FROM.`
    )
  }

  return { ok: true }
})
