import { serverSupabaseServiceRole, serverSupabaseUser } from '#supabase/server'

export default defineEventHandler(async event => {
  const user = await serverSupabaseUser(event)
  const uid = user?.sub ?? user?.id
  if (!uid) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  const body = await readBody<{
    fullName?: string
    password?: string
  }>(event)

  const fullName = String(body?.fullName ?? '').trim()
  const password = String(body?.password ?? '')

  if (fullName.length < 2) {
    throw createError({ statusCode: 400, statusMessage: 'Please enter your desired display name.' })
  }
  if (password.length < 8) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Admin password must be at least 8 characters long.'
    })
  }

  const admin = serverSupabaseServiceRole<Database>(event)

  // Ensure caller is an authorized admin
  const { data: profile } = await admin
    .from('profiles')
    .select('is_admin')
    .eq('id', uid)
    .maybeSingle()

  if (!profile?.is_admin) {
    throw createError({ statusCode: 403, statusMessage: 'Admin privileges required' })
  }

  // Set password on Supabase Auth user
  const { error: authErr } = await admin.auth.admin.updateUserById(uid, {
    password,
    user_metadata: { full_name: fullName }
  })

  if (authErr) {
    throw createError({ statusCode: 400, statusMessage: authErr.message })
  }

  // Update profile display name & mark password as configured
  await admin
    .from('profiles')
    .update({
      full_name: fullName,
      admin_password_set: true
    })
    .eq('id', uid)

  return { ok: true }
})
