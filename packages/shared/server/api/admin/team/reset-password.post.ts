import { createHash } from 'node:crypto'
import { serverSupabaseServiceRole } from '#supabase/server'

export default defineEventHandler(async event => {
  await enforceRateLimit(event, { scope: 'admin-reset-pwd', maxHits: 5, windowSeconds: 300 })

  const body = await readBody<{
    token?: string
    newPassword?: string
    confirmPassword?: string
  }>(event)

  const rawToken = String(body?.token ?? '').trim()
  if (!rawToken) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing password reset token. Please use the link sent to your email.'
    })
  }

  const parsed = adminResetPasswordSchema.safeParse({
    newPassword: body?.newPassword ?? '',
    confirmPassword: body?.confirmPassword ?? ''
  })

  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: parsed.error.issues[0]?.message || 'Invalid password'
    })
  }

  const admin = serverSupabaseServiceRole<Database>(event)

  // 1. Strictly verify single-use email recovery token
  const tokenHash = createHash('sha256').update(rawToken).digest('hex')
  const { data: resetRow, error: lookupErr } = await admin
    .from('admin_password_resets')
    .select('id, user_id, expires_at, used_at')
    .eq('token_hash', tokenHash)
    .maybeSingle()

  if (lookupErr) {
    throw createError({ statusCode: 500, statusMessage: lookupErr.message })
  }

  if (!resetRow) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid password reset link. Please request a new reset email.'
    })
  }

  if (resetRow.used_at) {
    throw createError({
      statusCode: 400,
      statusMessage: 'This password reset link has already been used.'
    })
  }

  if (new Date(resetRow.expires_at).getTime() <= Date.now()) {
    throw createError({
      statusCode: 400,
      statusMessage: 'This password reset link has expired. Please request a new one.'
    })
  }

  // 2. Ensure target user is still an active admin
  const { data: profile } = await admin
    .from('profiles')
    .select('is_admin')
    .eq('id', resetRow.user_id)
    .maybeSingle()

  if (!profile?.is_admin) {
    throw createError({ statusCode: 403, statusMessage: 'Admin privileges required.' })
  }

  // 3. Update password in Supabase Auth
  const { error: updateErr } = await admin.auth.admin.updateUserById(resetRow.user_id, {
    password: parsed.data.newPassword
  })

  if (updateErr) {
    throw createError({ statusCode: 400, statusMessage: updateErr.message })
  }

  // 4. Mark password configured, invalidate active sessions & burn single-use token
  await Promise.all([
    admin
      .from('profiles')
      .update({ admin_password_set: true, active_admin_session_id: null })
      .eq('id', resetRow.user_id),
    admin
      .from('admin_password_resets')
      .update({ used_at: new Date().toISOString() })
      .eq('id', resetRow.id)
  ])

  return { ok: true }
})
