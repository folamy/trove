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
  const payload = await readBody<FlutterwaveWebhookPayload>(event)

  // Acknowledge non-charge events cleanly with 200 OK so Flutterwave stops retrying
  if (payload?.event !== 'charge.completed' || !payload.data) {
    return { received: true, ignored: true }
  }

  const { id: transactionId, tx_ref: txRef, status } = payload.data
  if (status !== 'successful' || !transactionId || !txRef) {
    return { received: true, status: status ?? 'unsuccessful' }
  }

  const adminClient = serverSupabaseServiceRole<Database>(event)

  // 3. Look up the order by tx_ref (idempotency check)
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
    // Return 200 if tx_ref doesn't belong to this store so Flutterwave doesn't retry endlessly
    return { received: true, matched: false }
  }

  // Already processed by client verify-payment.post.ts or an earlier webhook delivery
  if (existingOrder.status === 'paid') {
    return { received: true, alreadyProcessed: true, orderId: existingOrder.order_id }
  }

  // 4. Re-verify the transaction directly with Flutterwave's API (never trust webhook body alone)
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

  // Verify the paid amount is at least the order's expected total
  if (Number(verifiedTx.amount) < Number(existingOrder.total_amount)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Verified payment amount is less than expected order total'
    })
  }

  // 5. Atomically mark the pending order as 'paid' (only if still 'pending')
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
