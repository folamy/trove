import { serverSupabaseServiceRole } from '#supabase/server'

interface RiderResetBody {
  email: string
  redirectTo?: string
}

export default defineEventHandler(async event => {
  const body = await readBody<RiderResetBody>(event)
  const cleanEmail = String(body?.email ?? '')
    .trim()
    .toLowerCase()

  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw createError({ statusCode: 400, statusMessage: 'Enter a valid email address' })
  }

  const admin = serverSupabaseServiceRole<Database>(event)

  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: 'recovery',
    email: cleanEmail
  })

  if (linkError || !linkData?.properties?.hashed_token) {
    return { ok: true }
  }

  const baseTarget = String(body?.redirectTo || 'http://localhost:3003/reset-password').trim()
  const resetUrl = new URL(baseTarget)
  resetUrl.searchParams.set('token_hash', linkData.properties.hashed_token)
  resetUrl.searchParams.set('type', 'recovery')

  await sendTroveEmail({
    to: cleanEmail,
    subject: 'Reset your Trove Riders password',
    heading: 'Reset Your Rider Password',
    bodyHtml:
      '<p>We received a request to reset the password for your Trove Riders account. Tap below to set a new password.</p>',
    ctaLabel: 'Reset Password',
    ctaUrl: resetUrl.toString()
  })

  return { ok: true }
})
