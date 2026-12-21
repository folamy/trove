import type { H3Event } from 'h3'
import { serverSupabaseServiceRole, serverSupabaseUser } from '#supabase/server'

export type AdminRole = 'support_admin' | 'ops_admin' | 'super_admin'

const ROLE_WEIGHT: Record<AdminRole, number> = {
  support_admin: 1,
  ops_admin: 2,
  super_admin: 3
}

export async function requireAdmin(event: H3Event, minRole: AdminRole = 'support_admin') {
  const user = await serverSupabaseUser(event)
  const userId = user?.sub ?? user?.id
  if (!userId) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  const admin = serverSupabaseServiceRole<Database>(event)
  const { data: profile, error } = await admin
    .from('profiles')
    .select('id, is_admin, admin_role, full_name, email, active_admin_session_id')
    .eq('id', userId)
    .single()

  const resolvedRole: AdminRole | null =
    (profile?.admin_role as AdminRole | null) ?? (profile?.is_admin ? 'super_admin' : null)

  if (error || !resolvedRole) {
    throw createError({ statusCode: 403, statusMessage: 'Admin access required' })
  }

  if (ROLE_WEIGHT[resolvedRole] < ROLE_WEIGHT[minRole]) {
    throw createError({
      statusCode: 403,
      statusMessage: `Requires ${minRole.replace('_', ' ')} privileges`
    })
  }
  const currentSid = getCookie(event, 'trove_admin_sid')
  if (!currentSid || profile?.active_admin_session_id !== currentSid) {
    throw createError({
      statusCode: 401,
      statusMessage:
        'Session expired: your admin account was signed in on another device or browser.'
    })
  }
  return { admin, adminUser: { ...profile, admin_role: resolvedRole } }
}
