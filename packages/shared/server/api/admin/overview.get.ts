export default defineEventHandler(async event => {
  const { admin, adminUser } = await requireAdmin(event)

  const [
    payoutsRes,
    disputesRes,
    sellersRes,
    ordersRes,
    orderItemsRes,
    rentalsRes,
    rentalListingsRes,
    itemsRes,
    profilesRes,
    adminsRes,
    settingsRes,
    auditLogsRes
  ] = await Promise.all([
    admin.from('seller_payouts').select('*').order('created_at', { ascending: false }).limit(150),
    admin.from('order_disputes').select('*').order('created_at', { ascending: false }).limit(150),
    admin.from('sellers').select('*').order('created_at', { ascending: false }).limit(200),
    admin.from('orders').select('*').order('created_at', { ascending: false }).limit(150),
    admin.from('order_items').select('*').order('id', { ascending: false }).limit(500),
    admin.from('rental_bookings').select('*').order('created_at', { ascending: false }).limit(150),
    admin.from('rental_listings').select('id, title, slug'),
    admin.from('items').select('item_id, name'),
    admin.from('profiles').select('id, full_name, email, phone_number'),
    admin
      .from('profiles')
      .select('id, full_name, email, admin_role, is_admin')
      .eq('is_admin', true)
      .order('full_name', { ascending: true }),
    admin.from('platform_settings').select('*').eq('id', 1).maybeSingle(),
    admin.from('admin_audit_logs').select('*').order('created_at', { ascending: false }).limit(100)
  ])

  const sellersMap = new Map(
    (sellersRes.data ?? []).map(s => [
      s.id,
      { business_name: s.business_name, is_verified: s.is_verified }
    ])
  )
  const profilesMap = new Map(
    (profilesRes.data ?? []).map(p => [
      p.id,
      { full_name: p.full_name, email: p.email, phone_number: p.phone_number }
    ])
  )
  const itemsMap = new Map((itemsRes.data ?? []).map(i => [i.item_id, { name: i.name }]))
  const rentalListingsMap = new Map(
    (rentalListingsRes.data ?? []).map(rl => [rl.id, { title: rl.title, slug: rl.slug }])
  )

  const orderCountBySeller: Record<string, number> = {}
  const itemsByOrderId = new Map<string, Record<string, unknown>[]>()

  for (const oi of orderItemsRes.data ?? []) {
    if (oi.seller_id) {
      orderCountBySeller[oi.seller_id] = (orderCountBySeller[oi.seller_id] ?? 0) + 1
    }
    const list = itemsByOrderId.get(oi.order_id) ?? []
    list.push({
      ...oi,
      items: itemsMap.get(oi.item_id) ?? null
    })
    itemsByOrderId.set(oi.order_id, list)
  }

  const rentalCountBySeller: Record<string, number> = {}
  for (const rb of rentalsRes.data ?? []) {
    if (rb.seller_id) {
      rentalCountBySeller[rb.seller_id] = (rentalCountBySeller[rb.seller_id] ?? 0) + 1
    }
  }

  const enrichedSellers = (sellersRes.data ?? []).map(seller => ({
    ...seller,
    order_count: orderCountBySeller[seller.id] ?? 0,
    rental_count: rentalCountBySeller[seller.id] ?? 0
  }))

  const enrichedPayouts = (payoutsRes.data ?? []).map(p => ({
    ...p,
    sellers: sellersMap.get(p.seller_id) ?? null
  }))

  const enrichedDisputes = (disputesRes.data ?? []).map(d => ({
    ...d,
    sellers: sellersMap.get(d.seller_id) ?? null,
    profiles: profilesMap.get(d.buyer_id) ?? null
  }))

  const enrichedOrders = (ordersRes.data ?? []).map(o => ({
    ...o,
    profiles: profilesMap.get(o.user_id) ?? null,
    order_items: itemsByOrderId.get(o.order_id) ?? []
  }))

  const enrichedRentals = (rentalsRes.data ?? []).map(rb => ({
    ...rb,
    rental_listings: rentalListingsMap.get(rb.listing_id) ?? null,
    sellers: sellersMap.get(rb.seller_id) ?? null,
    profiles: profilesMap.get(rb.renter_id) ?? null
  }))

  const grossPaidVolume = enrichedOrders
    .filter(o => o.status === 'paid')
    .reduce((sum, o) => sum + Number(o.total_amount ?? 0), 0)

  const rentalPaidVolume = enrichedRentals
    .filter(r => r.payment_status === 'paid')
    .reduce((sum, r) => sum + Number(r.total_amount ?? 0), 0)

  return {
    currentAdminRole: adminUser.admin_role,
    adminTeam: adminsRes.data ?? [],
    payouts: enrichedPayouts,
    disputes: enrichedDisputes,
    sellers: enrichedSellers,
    orders: enrichedOrders,
    rentals: enrichedRentals,
    grossPaidVolume: grossPaidVolume + rentalPaidVolume,
    settings: settingsRes.data,
    auditLogs: auditLogsRes.data ?? []
  }
})
