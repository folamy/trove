export default defineEventHandler(async event => {
  const { admin, adminUser } = await requireAdmin(event, 'super_admin')
  const id = getRouterParam(event, 'id')
  const body = await readBody<{ decision?: 'approved' | 'rejected'; adminNote?: string }>(event)

  if (!id || (body?.decision !== 'approved' && body?.decision !== 'rejected')) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid verification review payload' })
  }

  const { data: reqRow, error: updateErr } = await admin
    .from('verification_requests')
    .update({
      review_status: body.decision,
      admin_note: body.adminNote?.trim() || null,
      reviewed_by: adminUser.id,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .select()
    .single()

  if (updateErr || !reqRow) {
    throw createError({ statusCode: 500, statusMessage: updateErr?.message || 'Request not found' })
  }

  if (body.decision === 'approved') {
    await admin
      .from('sellers')
      .update({ is_verified: true, updated_at: new Date().toISOString() })
      .eq('id', reqRow.seller_id)
  }

  await admin.from('notifications').insert({
    user_id: reqRow.seller_id,
    title:
      body.decision === 'approved' ? 'Store Verification Approved!' : 'Store Verification Update',
    body:
      body.decision === 'approved'
        ? 'Your KYC screening passed! Your Verified Merchant badge is now live across Trove.'
        : `Your verification submission was not approved: ${body.adminNote?.trim() || 'Please review your KYC details and resubmit.'}`,
    link: '/store/verify',
    category: 'system'
  })

  await logAdminAction(admin, {
    actorId: adminUser.id,
    actorEmail: adminUser.email,
    actorRole: adminUser.admin_role,
    actionType: 'review_verification',
    targetId: id,
    summary: `${body.decision === 'approved' ? 'Approved' : 'Rejected'} verification request (${id}) for seller ${reqRow.seller_id}`
  })

  return { ok: true }
})
