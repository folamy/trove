export default defineEventHandler(async event => {
  const { admin } = await requireAdmin(event)

  const [sellersRes, orderCountsRes, rentalCountsRes] = await Promise.all([
    admin.from('sellers').select('*').order('created_at', { ascending: false }).limit(250),
    admin.from('order_items').select('seller_id'),
    admin.from('rental_bookings').select('seller_id')
  ])

  const orderCountBySeller: Record<string, number> = {}
  for (const row of orderCountsRes.data ?? []) {
    if (row.seller_id) {
      orderCountBySeller[row.seller_id] = (orderCountBySeller[row.seller_id] ?? 0) + 1
    }
  }

  const rentalCountBySeller: Record<string, number> = {}
  for (const row of rentalCountsRes.data ?? []) {
    if (row.seller_id) {
      rentalCountBySeller[row.seller_id] = (rentalCountBySeller[row.seller_id] ?? 0) + 1
    }
  }

  return (sellersRes.data ?? []).map(seller => ({
    ...seller,
    order_count: orderCountBySeller[seller.id] ?? 0,
    rental_count: rentalCountBySeller[seller.id] ?? 0
  }))
})
