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

    const sellerUrl = String(config.public.sellerUrl || 'http://localhost:3001').replace(/\/$/, '')
    const rawRef = String(existing.reference || `PAYOUT-${id.slice(0, 8)}`)
    const retryIdx = rawRef.indexOf('-r')
    const baseRef = retryIdx === -1 ? rawRef : rawRef.slice(0, retryIdx)

    const transferRef = `${baseRef}-r${Date.now().toString(36)}`

    // Lock row to 'processing' and stamp transferRef so retries & webhooks stay in sync
    const { data: lockedRow, error: lockErr } = await admin
      .from('seller_payouts')
      .update({
        status: 'processing',
        reference: transferRef,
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
            'Content-Type': 'application/json',
            accept: 'application/json'
          },
          body: {
            account_bank: import.meta.dev ? '044' : existing.bank_code,
            account_number: import.meta.dev ? '0690000040' : existing.account_number,
            amount: Number(existing.amount),
            currency: 'NGN',
            narration: `Trove Payout (${transferRef})`,
            reference: transferRef,
            debit_currency: 'NGN',
            ...(sellerUrl.startsWith('https://')
              ? { callback_url: `${sellerUrl}/api/webhooks/flutterwave` }
              : {})
          }
        }
      )
    } catch (error: unknown) {
      const errMsg =
        (error as { data?: { message?: string }; message?: string })?.data?.message ||
        (error as Error)?.message ||
        'Flutterwave transfer request failed'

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
    const nowIso = new Date().toISOString()

    // Mark payout as 'paid' immediately once Flutterwave accepts the transfer
    await admin
      .from('seller_payouts')
      .update({
        status: 'paid',
        flw_transfer_id: String(flwRes.data.id),
        flw_transfer_status: transferState,
        paid_at: nowIso,
        updated_at: nowIso
      })
      .eq('id', id)

    if (existing.seller_id) {
      await admin.from('notifications').insert({
        user_id: existing.seller_id,
        title: 'Payout Sent to Your Bank!',
        body: `₦${Number(existing.amount).toLocaleString()} (${transferRef}) has been transferred to ${existing.bank_name}.`,
        link: '/store/payouts',
        category: 'system'
      })

      const { data: sellerOwner } = await admin
        .from('profiles')
        .select('email, full_name')
        .eq('id', existing.seller_id)
        .maybeSingle()

      if (sellerOwner?.email) {
        await sendTroveEmail({
          to: sellerOwner.email,
          subject: `Bank Transfer Completed — ${transferRef}`,
          heading: 'Your payout has been sent!',
          bodyHtml: `
            <p>Hi ${sellerOwner.full_name || 'Merchant'},</p>
            <p>We have completed your bank transfer of <strong>₦${Number(existing.amount).toLocaleString()}</strong> to <strong>${existing.bank_name} (${existing.account_number})</strong>.</p>
            <p>Reference: <strong>${transferRef}</strong></p>
          `,
          ctaLabel: 'View Payout Ledger',
          ctaUrl: `${sellerUrl}/store/payouts`
        })
      }
    }

    await logAdminAction(admin, {
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: adminUser.admin_role,
      actionType: 'payout_disburse',
      targetId: id,
      summary: `Disbursed Flutterwave transfer #${flwRes.data.id} (${transferRef}) for ₦${Number(existing.amount).toLocaleString()} and marked PAID`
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
