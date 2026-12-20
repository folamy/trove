export default defineEventHandler(async event => {
  const { admin } = await requireAdmin(event)

  const [disputesRes, sellersRes, profilesRes] = await Promise.all([
    admin.from('order_disputes').select('*').order('created_at', { ascending: false }).limit(150),
    admin.from('sellers').select('id, business_name'),
    admin.from('profiles').select('id, full_name, email')
  ])

  const sellersMap = new Map((sellersRes.data ?? []).map(s => [s.id, s]))
  const profilesMap = new Map((profilesRes.data ?? []).map(p => [p.id, p]))

  return (disputesRes.data ?? []).map(d => ({
    ...d,
    sellers: sellersMap.get(d.seller_id) ?? null,
    profiles: profilesMap.get(d.buyer_id) ?? null
  }))
})
