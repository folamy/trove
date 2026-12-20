export default defineEventHandler(async event => {
  const { admin, adminUser } = await requireAdmin(event, 'support_admin')
  const id = getRouterParam(event, 'id')
  const body = await readBody<{ status?: 'resolved' | 'escalated'; adminNote?: string }>(event)

  if (!id || (body?.status !== 'resolved' && body?.status !== 'escalated')) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid dispute payload' })
  }

  const { data: dispute, error } = await admin
    .from('order_disputes')
    .update({
      status: body.status,
      seller_response: body.adminNote?.trim()
        ? `[Trove Admin]: ${body.adminNote.trim()}`
        : undefined,
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .select()
    .single()

  if (error) {
    throw createError({ statusCode: 500, statusMessage: error.message })
  }

  if (dispute) {
    await admin.from('notifications').insert([
      {
        user_id: dispute.buyer_id,
        title: `Dispute ${body.status.toUpperCase()}`,
        body: `Trove Support updated your dispute on order ${dispute.order_id} to ${body.status}.`,
        link: '/users/orders',
        category: 'dispute'
      },
      {
        user_id: dispute.seller_id,
        title: `Dispute ${body.status.toUpperCase()}`,
        body: `Trove Support updated the dispute on order ${dispute.order_id} to ${body.status}.`,
        link: '/store/orders',
        category: 'dispute'
      }
    ])
  }

  await logAdminAction(admin, {
    actorId: adminUser.id,
    actorEmail: adminUser.email,
    actorRole: adminUser.admin_role,
    actionType: 'dispute',
    targetId: id,
    summary: `Marked dispute on order ${dispute?.order_id ?? id} as ${body.status.toUpperCase()}`
  })

  return { ok: true }
})
