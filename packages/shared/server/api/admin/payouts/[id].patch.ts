export default defineEventHandler(async event => {
  const { admin, adminUser } = await requireAdmin(event, 'ops_admin')
  const id = getRouterParam(event, 'id')
  const body = await readBody<{
    status?: 'processing' | 'paid' | 'rejected'
    adminNote?: string
  }>(event)

  if (!id || !body?.status || !['processing', 'paid', 'rejected'].includes(body.status)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid payout update payload' })
  }

  const { data: payout, error } = await admin
    .from('seller_payouts')
    .update({
      status: body.status,
      admin_note: body.adminNote?.trim() || null,
      paid_at: body.status === 'paid' ? new Date().toISOString() : null,
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .select()
    .single()

  if (error) {
    throw createError({ statusCode: 500, statusMessage: error.message })
  }

  if (payout?.seller_id) {
    await admin.from('notifications').insert({
      user_id: payout.seller_id,
      title: `Payout ${body.status.toUpperCase()}`,
      body: `Your payout request (${payout.reference}) of ₦${Number(payout.amount).toLocaleString()} is now ${body.status}.`,
      link: '/store/payouts',
      category: 'system'
    })

    const { data: sellerOwner } = await admin
      .from('profiles')
      .select('email, full_name')
      .eq('id', payout.seller_id)
      .maybeSingle()

    const sellerUrl = String(
      useRuntimeConfig(event).public.sellerUrl || 'http://localhost:3001'
    ).replace(/\/$/, '')

    if (sellerOwner?.email) {
      await sendTroveEmail({
        to: sellerOwner.email,
        subject: `Payout ${body.status.toUpperCase()} — ${payout.reference}`,
        heading: `Your payout request is now ${body.status.toUpperCase()}`,
        bodyHtml: `
          <p>Hi ${sellerOwner.full_name || 'Merchant'},</p>
          <p>Your payout request <strong>${payout.reference}</strong> for <strong>₦${Number(payout.amount).toLocaleString()}</strong> to <strong>${payout.bank_name} (${payout.account_number})</strong> has been updated to <strong>${body.status.toUpperCase()}</strong>.</p>
          ${body.adminNote?.trim() ? `<p><strong>Admin Note:</strong> ${body.adminNote.trim()}</p>` : ''}
        `,
        ctaLabel: 'Open Payouts & Escrow',
        ctaUrl: `${sellerUrl}/store/payouts`
      })
    }
  }

  await logAdminAction(admin, {
    actorId: adminUser.id,
    actorEmail: adminUser.email,
    actorRole: adminUser.admin_role,
    actionType: 'payout',
    targetId: id,
    summary: `Marked payout ${payout?.reference ?? id} (₦${Number(payout?.amount ?? 0).toLocaleString()}) as ${body.status.toUpperCase()}`
  })

  return { ok: true }
})
