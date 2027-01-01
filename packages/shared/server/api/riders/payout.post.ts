interface FlutterwaveTransferResponse {
  status?: string
  message?: string
  data?: {
    id?: number | string
    reference?: string
    status?: string
    complete_message?: string
  }
}

export default defineEventHandler(async event => {
  const { admin, adminUser } = await requireAdmin(event, 'ops_admin')
  const body = await readBody<{
    payoutId?: string
    action?: 'disburse' | 'paid' | 'rejected'
    adminNote?: string
  }>(event)

  const payoutId = String(body?.payoutId ?? '').trim()
  const action = body?.action

  if (!payoutId || !action || !['disburse', 'paid', 'rejected'].includes(action)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid rider payout action payload' })
  }

  // 1. Fetch existing rider payout record
  const { data: existing, error: fetchErr } = await admin
    .from('rider_payouts')
    .select('*')
    .eq('id', payoutId)
    .single()

  if (fetchErr || !existing) {
    throw createError({ statusCode: 404, statusMessage: 'Rider payout request not found' })
  }

  if (existing.status === 'paid') {
    throw createError({
      statusCode: 400,
      statusMessage: 'This rider payout has already been settled'
    })
  }

  const { data: rider } = await admin
    .from('riders')
    .select(
      'id, full_name, email, payout_bank_code, payout_bank_name, payout_account_number, payout_account_name'
    )
    .eq('id', existing.rider_id)
    .maybeSingle()

  const config = useRuntimeConfig(event)
  // oxlint-disable-next-line typescript/no-base-to-string
  const ridersUrl = String(config.public.ridersUrl || 'http://localhost:3003').replace(/\/$/, '')
  const sellerUrl = String(config.public.sellerUrl || 'http://localhost:3001').replace(/\/$/, '')
  const amountNgn = Number(existing.amount)

  // 2. AUTOMATED FLUTTERWAVE NUBAN BANK TRANSFER
  if (action === 'disburse') {
    const bankCode = String(existing.bank_code || rider?.payout_bank_code || '').trim()
    const accountNumber = String(
      existing.account_number || rider?.payout_account_number || ''
    ).trim()

    if (!bankCode || !accountNumber) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Rider bank code or NUBAN account number is missing'
      })
    }

    if (existing.flw_transfer_id && existing.status === 'processing') {
      throw createError({
        statusCode: 400,
        statusMessage: 'Transfer is already processing on Flutterwave'
      })
    }

    const flwSecret = String(config.flwSecretKey || '').trim()
    if (!flwSecret) {
      throw createError({ statusCode: 500, statusMessage: 'Flutterwave secret key not configured' })
    }

    const rawRef = String(existing.reference || `RIDER-PAYOUT-${payoutId.slice(0, 8)}`)
    const retryIdx = rawRef.indexOf('-r')
    const baseRef = retryIdx === -1 ? rawRef : rawRef.slice(0, retryIdx)
    const transferRef = `${baseRef}-r${Date.now().toString(36)}`

    // Atomic lock to 'processing' so double-clicks cannot trigger duplicate transfers
    const { data: lockedRow, error: lockErr } = await admin
      .from('rider_payouts')
      .update({
        status: 'processing',
        reference: transferRef,
        admin_note: body?.adminNote?.trim() || existing.admin_note || null,
        failure_reason: null,
        updated_at: new Date().toISOString()
      })
      .eq('id', payoutId)
      .in('status', ['pending', 'rejected'])
      .select()
      .single()

    if (lockErr || !lockedRow) {
      throw createError({
        statusCode: 409,
        statusMessage: 'Rider payout is already being processed or settled'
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
            account_bank: import.meta.dev ? '044' : bankCode,
            account_number: import.meta.dev ? '0690000040' : accountNumber,
            amount: amountNgn,
            currency: 'NGN',
            narration: `Trove Rider Payout (${transferRef})`,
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
        .from('rider_payouts')
        .update({
          status: 'pending',
          failure_reason: errMsg,
          updated_at: new Date().toISOString()
        })
        .eq('id', payoutId)

      throw createError({ statusCode: 502, statusMessage: `Flutterwave Transfer Error: ${errMsg}` })
    }

    if (flwRes?.status !== 'success' || !flwRes.data?.id) {
      const failMsg = flwRes?.message || 'Flutterwave rejected the transfer'
      await admin
        .from('rider_payouts')
        .update({
          status: 'pending',
          failure_reason: failMsg,
          updated_at: new Date().toISOString()
        })
        .eq('id', payoutId)

      throw createError({ statusCode: 400, statusMessage: failMsg })
    }

    const nowIso = new Date().toISOString()

    await admin
      .from('rider_payouts')
      .update({
        status: 'paid',
        flw_transfer_id: String(flwRes.data.id),
        processed_at: nowIso,
        updated_at: nowIso
      })
      .eq('id', payoutId)

    await admin.from('notifications').insert({
      user_id: existing.rider_id,
      title: 'Rider Payout Sent to Your Bank!',
      body: `₦${amountNgn.toLocaleString()} (${transferRef}) has been transferred to ${existing.bank_name || rider?.payout_bank_name}.`,
      link: '/earnings',
      category: 'system'
    })

    if (rider?.email) {
      await sendTroveEmail({
        to: rider.email,
        subject: `Rider Bank Transfer Completed — ${transferRef}`,
        heading: 'Your rider payout has been sent!',
        bodyHtml: `
          <p>Hi ${rider.full_name || 'Rider'},</p>
          <p>We have completed your bank transfer of <strong>₦${amountNgn.toLocaleString()}</strong> to <strong>${existing.bank_name || rider.payout_bank_name} (${accountNumber})</strong>.</p>
          <p>Reference: <strong>${transferRef}</strong></p>
        `,
        ctaLabel: 'View Earnings & Wallet',
        ctaUrl: `${ridersUrl}/earnings`
      })
    }

    await logAdminAction(admin, {
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: adminUser.admin_role,
      actionType: 'rider_payout_disburse',
      targetId: payoutId,
      summary: `Disbursed Flutterwave rider transfer #${flwRes.data.id} (${transferRef}) for ₦${amountNgn.toLocaleString()} and marked PAID`
    })

    return {
      ok: true,
      transferId: flwRes.data.id,
      transferStatus: String(flwRes.data.status || 'NEW').toUpperCase()
    }
  }

  // 3. MANUAL OVERRIDE ('paid' or 'rejected')
  const nextStatus = action === 'paid' ? 'paid' : 'rejected'
  const nowIso = new Date().toISOString()

  const { data: payout, error } = await admin
    .from('rider_payouts')
    .update({
      status: nextStatus,
      admin_note: body?.adminNote?.trim() || null,
      failure_reason:
        nextStatus === 'rejected' ? body?.adminNote?.trim() || 'Rejected by admin' : null,
      processed_at: nextStatus === 'paid' ? nowIso : null,
      updated_at: nowIso
    })
    .eq('id', payoutId)
    .select()
    .single()

  if (error) {
    throw createError({ statusCode: 500, statusMessage: error.message })
  }

  await admin.from('notifications').insert({
    user_id: existing.rider_id,
    title: `Rider Payout ${nextStatus.toUpperCase()}`,
    body: `Your withdrawal request (${payout.reference}) of ₦${amountNgn.toLocaleString()} is now ${nextStatus}.`,
    link: '/earnings',
    category: 'system'
  })

  if (rider?.email) {
    await sendTroveEmail({
      to: rider.email,
      subject: `Rider Payout ${nextStatus.toUpperCase()} — ${payout.reference}`,
      heading: `Your withdrawal request is now ${nextStatus.toUpperCase()}`,
      bodyHtml: `
        <p>Hi ${rider.full_name || 'Rider'},</p>
        <p>Your withdrawal request <strong>${payout.reference}</strong> for <strong>₦${amountNgn.toLocaleString()}</strong> to <strong>${payout.bank_name} (${payout.account_number})</strong> has been updated to <strong>${nextStatus.toUpperCase()}</strong>.</p>
        ${body?.adminNote?.trim() ? `<p><strong>Admin Note:</strong> ${body.adminNote.trim()}</p>` : ''}
      `,
      ctaLabel: 'Open Rider Wallet',
      ctaUrl: `${ridersUrl}/earnings`
    })
  }

  await logAdminAction(admin, {
    actorId: adminUser.id,
    actorEmail: adminUser.email,
    actorRole: adminUser.admin_role,
    actionType: 'rider_payout',
    targetId: payoutId,
    summary: `Marked rider payout ${payout?.reference ?? payoutId} (₦${amountNgn.toLocaleString()}) as ${nextStatus.toUpperCase()}`
  })

  return { ok: true }
})
