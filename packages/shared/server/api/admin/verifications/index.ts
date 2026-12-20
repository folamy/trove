export default defineEventHandler(async event => {
  const { admin } = await requireAdmin(event, 'super_admin')

  const [reqRes, sellersRes, profilesRes] = await Promise.all([
    admin
      .from('verification_requests')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(150),
    admin.from('sellers').select('id, business_name, slug, is_verified, state, city'),
    admin.from('profiles').select('id, full_name, email, phone_number')
  ])

  const sellersMap = new Map((sellersRes.data ?? []).map(s => [s.id, s]))
  const profilesMap = new Map((profilesRes.data ?? []).map(p => [p.id, p]))

  return (reqRes.data ?? []).map(row => ({
    ...row,
    seller: sellersMap.get(row.seller_id) ?? null,
    owner: profilesMap.get(row.seller_id) ?? null
  }))
})
