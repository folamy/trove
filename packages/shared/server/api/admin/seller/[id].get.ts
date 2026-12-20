export default defineEventHandler(async event => {
  const { admin } = await requireAdmin(event)
  const sellerId = getRouterParam(event, 'id')

  if (!sellerId) {
    throw createError({ statusCode: 400, statusMessage: 'Missing seller ID' })
  }

  const [
    sellerRes,
    profileRes,
    settingsRes,
    orderItemsRes,
    rentalsRes,
    rentalListingsRes,
    renterProfilesRes,
    payoutsRes,
    itemsRes
  ] = await Promise.all([
    admin.from('sellers').select('*').eq('id', sellerId).single(),
    admin
      .from('profiles')
      .select('id, full_name, email, phone_number')
      .eq('id', sellerId)
      .maybeSingle(),
    admin
      .from('platform_settings')
      .select('retail_commission_percent, rental_commission_percent')
      .eq('id', 1)
      .maybeSingle(),
    admin
      .from('order_items')
      .select('*')
      .eq('seller_id', sellerId)
      .order('id', { ascending: false })
      .limit(150),
    admin
      .from('rental_bookings')
      .select('*')
      .eq('seller_id', sellerId)
      .order('created_at', { ascending: false })
      .limit(150),
    admin.from('rental_listings').select('id, title, slug').eq('seller_id', sellerId),
    admin.from('profiles').select('id, full_name, email'),
    admin
      .from('seller_payouts')
      .select('*')
      .eq('seller_id', sellerId)
      .order('created_at', { ascending: false }),
    admin
      .from('items')
      .select('item_id, name, slug, price, qty_in_store, published, condition')
      .eq('seller_id', sellerId)
      .order('created_at', { ascending: false })
      .limit(100)
  ])

  if (sellerRes.error || !sellerRes.data) {
    throw createError({ statusCode: 404, statusMessage: 'Seller not found' })
  }

  const itemsNameMap = new Map(
    (itemsRes.data ?? []).map(it => [it.item_id, { name: it.name, slug: it.slug }])
  )

  const rawOrderItems = orderItemsRes.data ?? []
  const orderIds = [...new Set(rawOrderItems.map(oi => oi.order_id).filter(Boolean))]
  const ordersMap = new Map<
    string,
    {
      order_id: string
      status: string
      tx_ref: string | null
      flw_ref: string | null
      flw_transaction_id: string | null
      created_at: string
    }
  >()

  if (orderIds.length > 0) {
    const { data: parentOrders } = await admin
      .from('orders')
      .select('order_id, status, tx_ref, flw_ref, flw_transaction_id, created_at')
      .in('order_id', orderIds)

    for (const o of parentOrders ?? []) {
      ordersMap.set(o.order_id, o)
    }
  }

  let inEscrow = 0
  let retailSettled = 0

  const enrichedOrderItems = rawOrderItems.map(row => {
    const parentOrder = ordersMap.get(row.order_id) ?? null
    const lineTotal = Number(row.subtotal ?? Number(row.quantity) * Number(row.unit_price))
    const settledOrderStatuses = new Set(['paid', 'processing', 'shipped', 'delivered'])
    if (parentOrder && settledOrderStatuses.has(parentOrder.status)) {
      if (row.fulfillment_status === 'delivered') {
        retailSettled += lineTotal
      } else if (row.fulfillment_status !== 'cancelled') {
        inEscrow += lineTotal
      }
    }

    return {
      ...row,
      items: itemsNameMap.get(row.item_id) ?? null,
      orders: parentOrder
    }
  })

  const rentalListingsMap = new Map(
    (rentalListingsRes.data ?? []).map(rl => [rl.id, { title: rl.title, slug: rl.slug }])
  )
  const profilesMap = new Map(
    (renterProfilesRes.data ?? []).map(p => [p.id, { full_name: p.full_name, email: p.email }])
  )

  const rawRentals = rentalsRes.data ?? []
  const enrichedRentals = rawRentals.map(rb => ({
    ...rb,
    rental_listings: rentalListingsMap.get(rb.listing_id) ?? null,
    profiles: profilesMap.get(rb.renter_id) ?? null
  }))

  const rentalSettled = rawRentals
    .filter(r => r.payment_status === 'paid')
    .reduce((sum, r) => sum + Number(r.total_amount ?? 0), 0)

  const retailRate = Number(settingsRes.data?.retail_commission_percent ?? 5)
  const rentalRate = Number(settingsRes.data?.rental_commission_percent ?? 8)

  const netSettled =
    Math.round(retailSettled * (1 - retailRate / 100) * 100) / 100 +
    Math.round(rentalSettled * (1 - rentalRate / 100) * 100) / 100

  const payouts = payoutsRes.data ?? []
  const totalWithdrawn = payouts
    .filter(p => p.status === 'paid')
    .reduce((sum, p) => sum + Number(p.amount ?? 0), 0)
  const pendingPayouts = payouts
    .filter(p => p.status === 'pending' || p.status === 'processing')
    .reduce((sum, p) => sum + Number(p.amount ?? 0), 0)

  return {
    seller: sellerRes.data,
    ownerProfile: profileRes.data,
    balances: {
      inEscrow,
      settledGross: retailSettled + rentalSettled,
      netSettled,
      retailRate,
      rentalRate,
      totalWithdrawn,
      pendingPayouts,
      availableBalance: Math.max(0, netSettled - totalWithdrawn - pendingPayouts)
    },
    orderItems: enrichedOrderItems,
    rentalBookings: enrichedRentals,
    payouts,
    items: itemsRes.data ?? []
  }
})
