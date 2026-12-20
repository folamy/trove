export default defineEventHandler(async event => {
  const { admin } = await requireAdmin(event)

  const [payoutsRes, sellersRes] = await Promise.all([
    admin.from('seller_payouts').select('*').order('created_at', { ascending: false }).limit(150),
    admin.from('sellers').select('id, business_name, is_verified')
  ])

  const sellersMap = new Map((sellersRes.data ?? []).map(s => [s.id, s]))

  return (payoutsRes.data ?? []).map(p => ({
    ...p,
    sellers: sellersMap.get(p.seller_id) ?? null
  }))
})
