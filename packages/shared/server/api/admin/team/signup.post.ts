import { serverSupabaseServiceRole } from '#supabase/server'

export default defineEventHandler(async event => {
  await enforceRateLimit(event, { scope: 'admin-forgot-pwd', maxHits: 3, windowSeconds: 600 })

  const body = await readBody<{
    fullName?: string
    email?: string
    password?: string
  }>(event)

  const fullName = String(body?.fullName ?? '').trim()
  const email = String(body?.email ?? '')
    .toLowerCase()
    .trim()
  const password = String(body?.password ?? '')

  if (fullName.length < 2) {
    throw createError({ statusCode: 400, statusMessage: 'Please enter your full name.' })
  }
  if (!email || !email.includes('@')) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Please enter a valid staff email address.'
    })
  }
  if (password.length < 6) {
    throw createError({ statusCode: 400, statusMessage: 'Password must be at least 6 characters.' })
  }

  const admin = serverSupabaseServiceRole<Database>(event)

  // 1. Verify email is on admin_allowlist
  const { data: allowed } = await admin
    .from('admin_allowlist')
    .select('email, admin_role')
    .eq('email', email)
    .maybeSingle()

  if (!allowed) {
    throw createError({
      statusCode: 403,
      statusMessage:
        'This email is not authorized for Trove Admin access. Ask a Super Admin to add your email first.'
    })
  }

  // 2. Create the confirmed Auth user on the server
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName
    }
  })

  if (createErr || !created.user) {
    const rawMsg = createErr?.message || ''
    const friendlyMsg = rawMsg.toLowerCase().includes('already')
      ? 'An account with this email already exists. Switch to "Sign In" above to log in.'
      : rawMsg || 'Could not activate staff account. Please try again.'

    throw createError({
      statusCode: 400,
      statusMessage: friendlyMsg
    })
  }

  // 3. Ensure profile is promoted with their allowlisted role
  await admin
    .from('profiles')
    .update({
      full_name: fullName,
      is_admin: true,
      admin_role: allowed.admin_role,
      admin_password_set: true
    })
    .eq('id', created.user.id)

  return { ok: true }
})
