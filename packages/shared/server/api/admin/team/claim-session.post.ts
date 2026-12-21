import { randomUUID } from 'node:crypto'
import { serverSupabaseServiceRole, serverSupabaseUser } from '#supabase/server'

export default defineEventHandler(async event => {
  const user = await serverSupabaseUser(event)
  const uid = user?.sub ?? user?.id
  if (!uid) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  const admin = serverSupabaseServiceRole<Database>(event)
  const { data: profile } = await admin
    .from('profiles')
    .select('is_admin')
    .eq('id', uid)
    .maybeSingle()

  if (!profile?.is_admin) {
    throw createError({ statusCode: 403, statusMessage: 'Admin privileges required' })
  }

  const sessionId = randomUUID()

  await admin.from('profiles').update({ active_admin_session_id: sessionId }).eq('id', uid)

  setCookie(event, 'trove_admin_sid', sessionId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: !import.meta.dev,
    path: '/',
    maxAge: 60 * 60 * 8 // 8-hour shift
  })

  return { ok: true, sessionId }
})
