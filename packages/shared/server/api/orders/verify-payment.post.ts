import { serverSupabaseServiceRole, serverSupabaseUser } from '#supabase/server'

interface VerifyPaymentBody {
  orderId: string
  transactionId: number | string
  txRef: string
  shipping?: {
    fullName: string
    email?: string
    phone: string
    state: number | string | null
    city: string
    streetAddress: string
    notes?: string
  }
}

interface FlutterwaveVerifyResponse {
  status: string
  message: string
  data?: {
    id: number
    tx_ref: string
    flw_ref: string
    amount: number
    currency: string
    charged_amount: number
    status: string
    created_at: string
  }
}

export default defineEventHandler(async event => {
  try {
    // 1. Ensure the user is authenticated
    const user = await serverSupabaseUser(event)
    const userId = user?.sub ?? user?.id
    if (!userId) {
      throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
    }

    // 2. Validate request payload
    const body = await readBody<VerifyPaymentBody>(event)
    if (!body?.transactionId || !body?.txRef || !body?.orderId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Missing required payment verification fields'
      })
    }

    const adminClient = serverSupabaseServiceRole<Database>(event)

    // 3. Fetch authoritative order record from DB (never trust client expectedAmount)
    const { data: dbOrder, error: orderFetchError } = await adminClient
      .from('orders')
      .select('*')
      .eq('order_id', body.orderId)
      .eq('tx_ref', body.txRef)
      .single()

    if (orderFetchError || !dbOrder) {
      throw createError({ statusCode: 404, statusMessage: 'Order not found' })
    }

    if (dbOrder.user_id !== userId) {
      throw createError({ statusCode: 403, statusMessage: 'Forbidden' })
    }

    // Idempotency: return immediately if already verified
    if (dbOrder.status === 'paid') {
      return { verified: true, alreadyPaid: true, order: dbOrder }
    }

    const expectedAmount = Number(dbOrder.total_amount ?? 0)
    if (expectedAmount <= 0) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid order total' })
    }

    // 4. Prevent transaction replay across multiple orders
    const txIdStr = String(body.transactionId)
    const { data: existingTx } = await adminClient
      .from('orders')
      .select('order_id')
      .eq('flw_transaction_id', txIdStr)
      .neq('order_id', body.orderId)
      .maybeSingle()

    if (existingTx) {
      throw createError({
        statusCode: 400,
        statusMessage: 'This payment transaction has already been applied to another order'
      })
    }

    const config = useRuntimeConfig(event)
    const secretKey = config.flwSecretKey as string
    if (!secretKey) {
      throw createError({
        statusCode: 500,
        statusMessage: 'Flutterwave secret key is not configured on the server'
      })
    }

    // 5. Verify transaction directly with Flutterwave's server API
    const flwResponse = await $fetch<FlutterwaveVerifyResponse>(
      `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(txIdStr)}/verify`,
      {
        headers: {
          Authorization: `Bearer ${secretKey}`
        }
      }
    )

    const txData = flwResponse?.data
    if (flwResponse?.status !== 'success' || !txData || txData.status !== 'successful') {
      throw createError({
        statusCode: 400,
        statusMessage: 'Payment was not successful on Flutterwave'
      })
    }

    // 6. Verify tx_ref, currency, and authoritative DB amount
    if (txData.tx_ref !== dbOrder.tx_ref) {
      throw createError({ statusCode: 400, statusMessage: 'Transaction reference mismatch' })
    }

    const expectedCurrency = dbOrder.currency || 'NGN'
    if (txData.currency !== expectedCurrency) {
      throw createError({
        statusCode: 400,
        statusMessage: `Currency mismatch: expected ${expectedCurrency}, got ${txData.currency}`
      })
    }

    if (Number(txData.amount) < expectedAmount) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Paid amount is less than authoritative order total'
      })
    }

    // 7. Atomically mark order paid (guarded by .neq('status', 'paid'))
    const { data: updatedOrder, error: updateError } = await adminClient
      .from('orders')
      .update({
        status: 'paid',
        flw_transaction_id: txIdStr,
        flw_ref: txData.flw_ref,
        paid_amount: txData.amount,
        currency: txData.currency,
        paid_at: txData.created_at,
        shipping_details: body.shipping ?? dbOrder.shipping_details ?? undefined,
        updated_at: new Date().toISOString()
      })
      .eq('order_id', body.orderId)
      .eq('tx_ref', body.txRef)
      .neq('status', 'paid')
      .select()
      .maybeSingle()

    if (updateError) {
      throw createError({
        statusCode: 500,
        statusMessage: `Failed to update order: ${updateError.message}`
      })
    }

    // If a concurrent webhook already marked this order paid while verifying, fetch it idempotently
    let finalOrder = updatedOrder
    if (!finalOrder) {
      const { data: alreadyPaidOrder } = await adminClient
        .from('orders')
        .select('*')
        .eq('order_id', body.orderId)
        .eq('tx_ref', body.txRef)
        .maybeSingle()

      if (!alreadyPaidOrder || alreadyPaidOrder.status !== 'paid') {
        throw createError({
          statusCode: 409,
          statusMessage: 'Order could not be confirmed after payment verification'
        })
      }
      finalOrder = alreadyPaidOrder
    }

    // 8. Fetch order items + 6-digit PINs and email receipt to buyer
    const { data: orderItems } = await adminClient
      .from('order_items')
      .select('item_id, quantity, delivery_pin')
      .eq('order_id', body.orderId)

    const itemIds = [...new Set((orderItems ?? []).map(oi => oi.item_id).filter(Boolean))]
    const itemNamesMap = new Map<string, string>()
    if (itemIds.length > 0) {
      const { data: itemRows } = await adminClient
        .from('items')
        .select('item_id, name')
        .in('item_id', itemIds)

      for (const row of itemRows ?? []) {
        itemNamesMap.set(row.item_id, row.name)
      }
    }

    const recipientEmail = String(body.shipping?.email || user?.email || '').trim()
    const buyerUrl = String(config.public.buyerUrl || 'http://localhost:3000').replace(/\/$/, '')

    if (recipientEmail) {
      const itemsHtml = (orderItems ?? [])
        .map(it => {
          const itemName = itemNamesMap.get(it.item_id) || 'Product'
          return `<li>${itemName} (Qty ${it.quantity}) — Delivery PIN: <strong style="font-family:monospace;font-size:16px;color:#ea580c;">${it.delivery_pin || 'Pending'}</strong></li>`
        })
        .join('')

      await sendTroveEmail({
        to: recipientEmail,
        subject: `Order Confirmed (${body.orderId}) — Your Trove Delivery PIN`,
        heading: `Thank you for your order (${body.orderId})!`,
        bodyHtml: `
          <p>Your payment of <strong>₦${expectedAmount.toLocaleString()}</strong> is safely held in <strong>Trove Escrow</strong>.</p>
          <p>Only share your <strong>6-digit Delivery PIN</strong> with the seller or rider <em>after</em> you inspect and receive your item:</p>
          <ul style="padding-left:18px;">${itemsHtml}</ul>
        `,
        ctaLabel: 'View My Order & PINs',
        ctaUrl: `${buyerUrl}/users/orders`
      })
    }

    return {
      verified: true,
      order: finalOrder
    }
  } catch (error) {
    handleUnexpectedError(error, 'POST /api/orders/verify-payment')
  }
})
