export default defineEventHandler(async event => {
  const { admin } = await requireAdmin(event, 'super_admin')

  const { data, error } = await admin
    .from('profiles')
    .select('id, full_name, email, admin_role, is_admin')
    .eq('is_admin', true)
    .order('full_name', { ascending: true })

  if (error) {
    throw createError({ statusCode: 500, statusMessage: error.message })
  }

  return data ?? []
})
