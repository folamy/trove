export default defineEventHandler(async event => {
  const { admin, adminUser } = await requireAdmin(event, 'super_admin')
  const id = getRouterParam(event, 'id')

  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Missing merchant ID' })
  }
  if (id === adminUser.id) {
    throw createError({ statusCode: 400, statusMessage: 'You cannot delete your own store' })
  }

  const { error } = await admin.from('sellers').delete().eq('id', id)
  if (error) {
    throw createError({ statusCode: 500, statusMessage: error.message })
  }

  await logAdminAction(admin, {
    actorId: adminUser.id,
    actorEmail: adminUser.email,
    actorRole: adminUser.admin_role,
    actionType: 'delete_seller',
    targetId: id,
    summary: `Permanently removed seller store (${id})`
  })

  return { ok: true }
})
