export default defineEventHandler(async event => {
  const { admin, adminUser } = await requireAdmin(event, 'support_admin')
  const id = getRouterParam(event, 'id')
  const body = await readBody<{ status?: 'confirmed' | 'active' | 'returned' | 'cancelled' }>(event)

  if (!id || !body?.status) {
    throw createError({ statusCode: 400, statusMessage: 'Missing rental status' })
  }

  const { error } = await admin
    .from('rental_bookings')
    .update({ status: body.status, updated_at: new Date().toISOString() })
    .eq('id', id)

  if (error) {
    throw createError({ statusCode: 500, statusMessage: error.message })
  }

  await logAdminAction(admin, {
    actorId: adminUser.id,
    actorEmail: adminUser.email,
    actorRole: adminUser.admin_role,
    actionType: 'rental_status',
    targetId: id,
    summary: `Overrode rental booking (${id}) status to ${body.status.toUpperCase()}`
  })

  return { ok: true }
})
