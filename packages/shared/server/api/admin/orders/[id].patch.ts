export default defineEventHandler(async event => {
  const { admin, adminUser } = await requireAdmin(event, 'support_admin')
  const id = getRouterParam(event, 'id')
  const body = await readBody<{ fulfillmentStatus?: 'shipped' | 'delivered' | 'cancelled' }>(event)

  if (!id || !body?.fulfillmentStatus) {
    throw createError({ statusCode: 400, statusMessage: 'Missing fulfillmentStatus' })
  }

  const { error } = await admin
    .from('order_items')
    .update({
      fulfillment_status: body.fulfillmentStatus,
      delivered_at: body.fulfillmentStatus === 'delivered' ? new Date().toISOString() : undefined
    })
    .eq('id', id)

  if (error) {
    throw createError({ statusCode: 500, statusMessage: error.message })
  }

  await logAdminAction(admin, {
    actorId: adminUser.id,
    actorEmail: adminUser.email,
    actorRole: adminUser.admin_role,
    actionType: 'order_item_status',
    targetId: id,
    summary: `Overrode order item (${id}) fulfillment status to ${body.fulfillmentStatus.toUpperCase()}`
  })

  return { ok: true }
})
