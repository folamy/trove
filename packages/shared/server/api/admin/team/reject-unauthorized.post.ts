export default defineEventHandler(async event => {
  const { admin } = await requireAdmin(event, 'super_admin')

  const [profilesRes, allowlistRes] = await Promise.all([
    admin
      .from('profiles')
      .select('id, full_name, email, admin_role')
      .eq('is_admin', true)
      .order('full_name', { ascending: true }),
    admin.from('admin_allowlist').select('*').order('created_at', { ascending: false })
  ])

  const activeEmails = new Set(
    (profilesRes.data ?? []).map(p =>
      String(p.email || '')
        .toLowerCase()
        .trim()
    )
  )

  const pendingInvites = (allowlistRes.data ?? []).filter(
    row =>
      !activeEmails.has(
        String(row.email || '')
          .toLowerCase()
          .trim()
      )
  )

  return {
    activeAdmins: profilesRes.data ?? [],
    pendingInvites
  }
})
