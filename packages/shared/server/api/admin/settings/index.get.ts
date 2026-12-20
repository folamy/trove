export default defineEventHandler(async event => {
  const { admin } = await requireAdmin(event)

  const [settingsRes, logsRes] = await Promise.all([
    admin.from('platform_settings').select('*').eq('id', 1).maybeSingle(),
    admin.from('admin_audit_logs').select('*').order('created_at', { ascending: false }).limit(100)
  ])

  return {
    settings: settingsRes.data ?? null,
    auditLogs: logsRes.data ?? []
  }
})
