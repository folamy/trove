export default defineEventHandler(async event => {
  const { admin, adminUser } = await requireAdmin(event, 'super_admin')
  const body = await readBody<{
    email?: string
    role?: 'super_admin' | 'ops_admin' | 'support_admin' | null
  }>(event)

  const cleanEmail = String(body?.email ?? '')
    .trim()
    .toLowerCase()
  if (!cleanEmail) {
    throw createError({ statusCode: 400, statusMessage: 'Email is required' })
  }

  const { data: targetProfile, error: findErr } = await admin
    .from('profiles')
    .select('id, email')
    .ilike('email', cleanEmail)
    .maybeSingle()

  if (findErr || !targetProfile) {
    throw createError({ statusCode: 404, statusMessage: 'No user account found with that email' })
  }

  if (targetProfile.id === adminUser.id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'You cannot modify or remove your own Super Admin role'
    })
  }

  const nextRole = body?.role ?? null
  const { error: updateErr } = await admin
    .from('profiles')
    .update({
      is_admin: Boolean(nextRole),
      admin_role: nextRole
    })
    .eq('id', targetProfile.id)

  if (updateErr) {
    throw createError({ statusCode: 500, statusMessage: updateErr.message })
  }

  await logAdminAction(admin, {
    actorId: adminUser.id,
    actorEmail: adminUser.email,
    actorRole: adminUser.admin_role,
    actionType: 'set_admin_role',
    targetId: targetProfile.id,
    summary: nextRole
      ? `Assigned ${nextRole.replace('_', ' ').toUpperCase()} role to ${cleanEmail}`
      : `Revoked admin privileges from ${cleanEmail}`
  })

  return { ok: true }
})
