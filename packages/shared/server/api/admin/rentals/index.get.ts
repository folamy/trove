export default defineEventHandler(async event => {
  const { admin } = await requireAdmin(event)

  const [rentalsRes, listingsRes, sellersRes, profilesRes] = await Promise.all([
    admin.from('rental_bookings').select('*').order('created_at', { ascending: false }).limit(150),
    admin.from('rental_listings').select('id, title, slug'),
    admin.from('sellers').select('id, business_name'),
    admin.from('profiles').select('id, full_name, email')
  ])

  const listingsMap = new Map((listingsRes.data ?? []).map(rl => [rl.id, rl]))
  const sellersMap = new Map((sellersRes.data ?? []).map(s => [s.id, s]))
  const profilesMap = new Map((profilesRes.data ?? []).map(p => [p.id, p]))

  return (rentalsRes.data ?? []).map(rb => ({
    ...rb,
    rental_listings: listingsMap.get(rb.listing_id) ?? null,
    sellers: sellersMap.get(rb.seller_id) ?? null,
    profiles: profilesMap.get(rb.renter_id) ?? null
  }))
})
