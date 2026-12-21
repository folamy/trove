export default defineEventHandler(async event => {
  const { admin, adminUser } = await requireAdmin(event, 'super_admin')
  const body = await readBody<{
    email?: string
    adminRole?: 'support_admin' | 'ops_admin' | 'super_admin'
  }>(event)

  const email = String(body?.email ?? '')
    .toLowerCase()
    .trim()
  const adminRole = body?.adminRole || 'support_admin'

  if (!email || !email.includes('@')) {
    throw createError({ statusCode: 400, statusMessage: 'Enter a valid staff email address' })
  }

  if (!['support_admin', 'ops_admin', 'super_admin'].includes(adminRole)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid admin role' })
  }

  // 1. Upsert into admin_allowlist
  const { error: allowErr } = await admin.from('admin_allowlist').upsert(
    {
      email,
      admin_role: adminRole,
      invited_by: adminUser.id
    },
    { onConflict: 'email' }
  )

  if (allowErr) {
    throw createError({ statusCode: 500, statusMessage: allowErr.message })
  }

  // 2. If staff member already has a Trove profile, promote them immediately
  const { data: existingProfile } = await admin
    .from('profiles')
    .select('id')
    .ilike('email', email)
    .maybeSingle()

  if (existingProfile?.id) {
    await admin
      .from('profiles')
      .update({ is_admin: true, admin_role: adminRole })
      .eq('id', existingProfile.id)
  }

  await logAdminAction(admin, {
    actorId: adminUser.id,
    actorEmail: adminUser.email,
    actorRole: adminUser.admin_role,
    actionType: 'admin_team_authorize',
    targetId: existingProfile?.id ?? email,
    summary: `Authorized staff email ${email} as ${adminRole}`
  })

  return { ok: true, activatedImmediately: Boolean(existingProfile?.id) }
})
