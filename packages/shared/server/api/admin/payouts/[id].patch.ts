interface FlutterwaveTransferResponse {
  status?: string
  message?: string
  data?: {
    id?: number
    reference?: string
    status?: string
    complete_message?: string
  }
}

export default defineEventHandler(async event => {
  const { admin, adminUser } = await requireAdmin(event, 'ops_admin')
  const id = getRouterParam(event, 'id')
  const body = await readBody<{
    action?: 'disburse' | 'paid' | 'rejected'
    status?: 'processing' | 'paid' | 'rejected'
    adminNote?: string
  }>(event)

  const action = body?.action || (body?.status === 'processing' ? 'disburse' : body?.status)

  if (!id || !action || !['disburse', 'paid', 'rejected'].includes(action)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid payout action payload' })
  }

  // 1. Fetch existing payout record
  const { data: existing, error: fetchErr } = await admin
    .from('seller_payouts')
    .select('*')
    .eq('id', id)
    .single()

  if (fetchErr || !existing) {
    throw createError({ statusCode: 404, statusMessage: 'Payout request not found' })
  }

  if (existing.status === 'paid') {
    throw createError({ statusCode: 400, statusMessage: 'This payout has already been settled' })
  }

  // 2. AUTOMATED FLUTTERWAVE BANK TRANSFER
  if (action === 'disburse') {
    if (!existing.bank_code || !existing.account_number) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Seller bank code or account number is missing'
      })
    }

    if (existing.flw_transfer_id && existing.status === 'processing') {
      throw createError({
        statusCode: 400,
        statusMessage: 'Transfer is already processing on Flutterwave'
      })
    }

    const config = useRuntimeConfig(event)
    const flwSecret = String(config.flwSecretKey || '').trim()
    if (!flwSecret) {
      throw createError({ statusCode: 500, statusMessage: 'Flutterwave secret key not configured' })
    }

    // Lock row to 'processing' first to prevent concurrent double-disbursement
    const { data: lockedRow, error: lockErr } = await admin
      .from('seller_payouts')
      .update({
        status: 'processing',
        admin_note: body?.adminNote?.trim() || existing.admin_note || null,
        failure_reason: null,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .in('status', ['pending', 'rejected'])
      .select()
      .single()

    if (lockErr || !lockedRow) {
      throw createError({
        statusCode: 409,
        statusMessage: 'Payout is already being processed or settled'
      })
    }

    // oxlint-disable-next-line init-declarations
    let flwRes: FlutterwaveTransferResponse
    try {
      flwRes = await $fetch<FlutterwaveTransferResponse>(
        'https://api.flutterwave.com/v3/transfers',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${flwSecret}`,
            'Content-Type': 'application/json'
          },
          body: {
            account_bank: existing.bank_code,
            account_number: existing.account_number,
            amount: Number(existing.amount),
            currency: 'NGN',
            narration: `Trove Payout (${existing.reference})`,
            reference: existing.reference,
            debit_currency: 'NGN'
          }
        }
      )
    } catch (error: unknown) {
      const errMsg =
        (error as { data?: { message?: string }; message?: string })?.data?.message ||
        (error as Error)?.message ||
        'Flutterwave transfer request failed'

      // Revert status back to pending so admin can retry once resolved
      await admin
        .from('seller_payouts')
        .update({
          status: 'pending',
          failure_reason: errMsg,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)

      throw createError({ statusCode: 502, statusMessage: `Flutterwave Transfer Error: ${errMsg}` })
    }

    if (flwRes?.status !== 'success' || !flwRes.data?.id) {
      const failMsg = flwRes?.message || 'Flutterwave rejected the transfer'
      await admin
        .from('seller_payouts')
        .update({
          status: 'pending',
          failure_reason: failMsg,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)

      throw createError({ statusCode: 400, statusMessage: failMsg })
    }

    const transferState = String(flwRes.data.status || 'NEW').toUpperCase()
    const isInstantSuccess = transferState === 'SUCCESSFUL'

    await admin
      .from('seller_payouts')
      .update({
        status: isInstantSuccess ? 'paid' : 'processing',
        flw_transfer_id: String(flwRes.data.id),
        flw_transfer_status: transferState,
        paid_at: isInstantSuccess ? new Date().toISOString() : null,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)

    await logAdminAction(admin, {
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: adminUser.admin_role,
      actionType: 'payout_disburse',
      targetId: id,
      summary: `Initiated Flutterwave transfer #${flwRes.data.id} (${existing.reference}) for ₦${Number(existing.amount).toLocaleString()} (${transferState})`
    })

    return {
      ok: true,
      transferId: flwRes.data.id,
      transferStatus: transferState
    }
  }

  // 3. MANUAL OVERRIDE ('paid' or 'rejected')
  const nextStatus = action === 'paid' ? 'paid' : 'rejected'
  const { data: payout, error } = await admin
    .from('seller_payouts')
    .update({
      status: nextStatus,
      admin_note: body?.adminNote?.trim() || null,
      paid_at: nextStatus === 'paid' ? new Date().toISOString() : null,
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
      title: `Payout ${nextStatus.toUpperCase()}`,
      body: `Your payout request (${payout.reference}) of ₦${Number(payout.amount).toLocaleString()} is now ${nextStatus}.`,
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
        subject: `Payout ${nextStatus.toUpperCase()} — ${payout.reference}`,
        heading: `Your payout request is now ${nextStatus.toUpperCase()}`,
        bodyHtml: `
          <p>Hi ${sellerOwner.full_name || 'Merchant'},</p>
          <p>Your payout request <strong>${payout.reference}</strong> for <strong>₦${Number(payout.amount).toLocaleString()}</strong> to <strong>${payout.bank_name} (${payout.account_number})</strong> has been updated to <strong>${nextStatus.toUpperCase()}</strong>.</p>
          ${body?.adminNote?.trim() ? `<p><strong>Admin Note:</strong> ${body.adminNote.trim()}</p>` : ''}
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
    summary: `Marked payout ${payout?.reference ?? id} (₦${Number(payout?.amount ?? 0).toLocaleString()}) as ${nextStatus.toUpperCase()}`
  })

  return { ok: true }
})
