import { serverSupabaseServiceRole, serverSupabaseUser } from '#supabase/server'

export default defineEventHandler(async event => {
  const user = await serverSupabaseUser(event)
  const sellerId = user?.sub ?? user?.id
  if (!sellerId) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  const admin = serverSupabaseServiceRole<Database>(event)

  const [settingsRes, orderItemsRes, rentalsRes, payoutsRes] = await Promise.all([
    admin
      .from('platform_settings')
      .select('retail_commission_percent, rental_commission_percent, min_payout_amount')
      .eq('id', 1)
      .maybeSingle(),
    admin
      .from('order_items')
      .select('order_id, quantity, unit_price, subtotal, fulfillment_status')
      .eq('seller_id', sellerId),
    admin
      .from('rental_bookings')
      .select('total_amount, payment_status')
      .eq('seller_id', sellerId)
      .eq('payment_status', 'paid'),
    admin
      .from('seller_payouts')
      .select('*')
      .eq('seller_id', sellerId)
      .order('created_at', { ascending: false })
  ])

  const retailRate = Number(settingsRes.data?.retail_commission_percent ?? 5)
  const rentalRate = Number(settingsRes.data?.rental_commission_percent ?? 8)
  const minPayout = Number(settingsRes.data?.min_payout_amount ?? 1000)

  const rawOrderItems = orderItemsRes.data ?? []
  const orderIds = [...new Set(rawOrderItems.map(oi => oi.order_id).filter(Boolean))]
  const paidOrderIds = new Set<string>()

  if (orderIds.length > 0) {
    const { data: paidOrders } = await admin
      .from('orders')
      .select('order_id, status')
      .in('order_id', orderIds)
      .in('status', ['paid', 'processing', 'shipped', 'delivered'])

    for (const o of paidOrders ?? []) {
      paidOrderIds.add(o.order_id)
    }
  }

  let retailGross = 0
  let inEscrow = 0

  for (const row of rawOrderItems) {
    if (paidOrderIds.has(row.order_id)) {
      const lineTotal = Number(row.subtotal ?? Number(row.quantity) * Number(row.unit_price))
      if (row.fulfillment_status === 'delivered') {
        retailGross += lineTotal
      } else if (row.fulfillment_status !== 'cancelled') {
        inEscrow += lineTotal
      }
    }
  }

  const rentalGross = (rentalsRes.data ?? []).reduce(
    (sum, r) => sum + Number(r.total_amount ?? 0),
    0
  )

  const retailFee = Math.round(retailGross * (retailRate / 100) * 100) / 100
  const rentalFee = Math.round(rentalGross * (rentalRate / 100) * 100) / 100
  const commissionDeducted = retailFee + rentalFee
  const settledEarnings = Math.max(0, retailGross + rentalGross - commissionDeducted)

  const payouts = payoutsRes.data ?? []
  const totalWithdrawn = payouts
    .filter(p => p.status === 'paid')
    .reduce((sum, p) => sum + Number(p.amount ?? 0), 0)

  const pendingPayouts = payouts
    .filter(p => p.status === 'pending' || p.status === 'processing')
    .reduce((sum, p) => sum + Number(p.amount ?? 0), 0)

  const availableBalance = Math.max(0, settledEarnings - totalWithdrawn - pendingPayouts)

  return {
    retailRate,
    rentalRate,
    minPayout,
    retailGross,
    rentalGross,
    commissionDeducted,
    settledEarnings,
    inEscrow,
    totalWithdrawn,
    pendingPayouts,
    availableBalance,
    payouts
  }
})
