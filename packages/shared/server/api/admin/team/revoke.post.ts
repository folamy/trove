export default defineEventHandler(async event => {
  const { admin, adminUser } = await requireAdmin(event, 'super_admin')
  const body = await readBody<{ email?: string }>(event)
  const email = String(body?.email ?? '')
    .toLowerCase()
    .trim()

  if (!email) {
    throw createError({ statusCode: 400, statusMessage: 'Missing staff email' })
  }

  if (
    email ===
    String(adminUser.email || '')
      .toLowerCase()
      .trim()
  ) {
    throw createError({ statusCode: 400, statusMessage: 'You cannot revoke your own admin access' })
  }

  await admin.from('admin_allowlist').delete().eq('email', email)

  await admin.from('profiles').update({ is_admin: false, admin_role: null }).ilike('email', email)

  await logAdminAction(admin, {
    actorId: adminUser.id,
    actorEmail: adminUser.email,
    actorRole: adminUser.admin_role,
    actionType: 'admin_team_revoke',
    targetId: email,
    summary: `Revoked admin privileges for ${email}`
  })

  return { ok: true }
})
