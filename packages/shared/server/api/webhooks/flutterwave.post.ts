// oxlint-disable typescript/no-base-to-string
import { timingSafeEqual } from 'node:crypto'
import { serverSupabaseServiceRole } from '#supabase/server'

function isValidSignature(receivedHash: string | undefined, expectedHash: string): boolean {
  if (!receivedHash || !expectedHash) {
    return false
  }
  const receivedBuf = Buffer.from(receivedHash)
  const expectedBuf = Buffer.from(expectedHash)
  if (receivedBuf.length !== expectedBuf.length) {
    return false
  }
  return timingSafeEqual(receivedBuf, expectedBuf)
}

export default defineEventHandler(async event => {
  const config = useRuntimeConfig(event)
  const webhookHash = config.flwWebhookHash as string
  const secretKey = config.flwSecretKey as string

  if (!webhookHash || !secretKey) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Flutterwave webhook configuration is incomplete'
    })
  }

  // 1. Verify Flutterwave's `verif-hash` header using constant-time comparison
  const signature = getHeader(event, 'verif-hash')
  if (!isValidSignature(signature, webhookHash)) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Invalid webhook signature'
    })
  }

  // 2. Parse webhook payload
  const payload = await readBody<{
    event?: string
    data?: Record<string, unknown>
  }>(event)

  const adminClient = serverSupabaseServiceRole<Database>(event)

  // 2A. HANDLE AUTOMATED SELLER PAYOUT TRANSFERS (`transfer.completed`)
  if (payload?.event === 'transfer.completed' && payload.data) {
    const ref = String(payload.data.reference || '').trim()
    const transferStatus = String(payload.data.status || '').toUpperCase()
    const completeMessage = String(payload.data.complete_message || '')

    if (!ref) {
      return { received: true, ignored: true }
    }

    const { data: payout } = await adminClient
      .from('seller_payouts')
      .select('*')
      .eq('reference', ref)
      .maybeSingle()

    if (!payout || payout.status === 'paid') {
      return { received: true, alreadyProcessed: true }
    }

    if (transferStatus === 'SUCCESSFUL') {
      await adminClient
        .from('seller_payouts')
        .update({
          status: 'paid',
          flw_transfer_status: 'SUCCESSFUL',
          failure_reason: null,
          paid_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', payout.id)

      await adminClient.from('notifications').insert({
        user_id: payout.seller_id,
        title: 'Payout Sent to Your Bank!',
        body: `₦${Number(payout.amount).toLocaleString()} (${payout.reference}) has been transferred to ${payout.bank_name}.`,
        link: '/store/payouts',
        category: 'system'
      })

      const { data: owner } = await adminClient
        .from('profiles')
        .select('email, full_name')
        .eq('id', payout.seller_id)
        .maybeSingle()

      const sellerUrl = String(config.public.sellerUrl || 'http://localhost:3001').replace(
        /\/$/,
        ''
      )
      if (owner?.email) {
        await sendTroveEmail({
          to: owner.email,
          subject: `Bank Transfer Completed — ${payout.reference}`,
          heading: 'Your payout has been sent!',
          bodyHtml: `
            <p>Hi ${owner.full_name || 'Merchant'},</p>
            <p>We have completed your bank transfer of <strong>₦${Number(payout.amount).toLocaleString()}</strong> to <strong>${payout.bank_name} (${payout.account_number})</strong>.</p>
            <p>Reference: <strong>${payout.reference}</strong></p>
          `,
          ctaLabel: 'View Payout Ledger',
          ctaUrl: `${sellerUrl}/store/payouts`
        })
      }
    } else if (transferStatus === 'FAILED') {
      await adminClient
        .from('seller_payouts')
        .update({
          status: 'pending',
          flw_transfer_status: 'FAILED',
          failure_reason: completeMessage || 'Bank transfer failed on Flutterwave',
          updated_at: new Date().toISOString()
        })
        .eq('id', payout.id)
    }

    return { received: true, transferHandled: true }
  }

  // 2B. HANDLE ORDER PAYMENTS (`charge.completed`)
  if (payload?.event !== 'charge.completed' || !payload.data) {
    return { received: true, ignored: true }
  }

  const transactionId = payload.data.id as number | string | undefined
  const txRef = payload.data.tx_ref as string | undefined
  const status = payload.data.status as string | undefined

  if (status !== 'successful' || !transactionId || !txRef) {
    return { received: true, status: status ?? 'unsuccessful' }
  }

  const { data: existingOrder, error: fetchError } = await adminClient
    .from('orders')
    .select('order_id, status, total_amount, currency')
    .eq('tx_ref', txRef)
    .maybeSingle()

  if (fetchError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Database lookup error: ${fetchError.message}`
    })
  }

  if (!existingOrder) {
    return { received: true, matched: false }
  }

  if (existingOrder.status === 'paid') {
    return { received: true, alreadyProcessed: true, orderId: existingOrder.order_id }
  }

  const verifyRes = await $fetch<FlutterwaveVerifyResponse>(
    `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(String(transactionId))}/verify`,
    {
      headers: {
        Authorization: `Bearer ${secretKey}`
      }
    }
  )

  const verifiedTx = verifyRes?.data
  if (
    verifyRes?.status !== 'success' ||
    !verifiedTx ||
    verifiedTx.status !== 'successful' ||
    verifiedTx.tx_ref !== txRef
  ) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Transaction verification failed against Flutterwave API'
    })
  }

  if (Number(verifiedTx.amount) < Number(existingOrder.total_amount)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Verified payment amount is less than expected order total'
    })
  }

  const { data: updatedOrder, error: updateError } = await adminClient
    .from('orders')
    .update({
      status: 'paid',
      flw_transaction_id: String(verifiedTx.id),
      flw_ref: verifiedTx.flw_ref,
      paid_amount: verifiedTx.amount,
      currency: verifiedTx.currency,
      paid_at: verifiedTx.created_at ?? new Date().toISOString(),
      updated_at: new Date().toISOString()
    })
    .eq('order_id', existingOrder.order_id)
    .eq('status', 'pending')
    .select('order_id, status')
    .maybeSingle()

  if (updateError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Failed to update order from webhook: ${updateError.message}`
    })
  }

  return {
    received: true,
    verified: true,
    orderId: updatedOrder?.order_id ?? existingOrder.order_id
  }
})
