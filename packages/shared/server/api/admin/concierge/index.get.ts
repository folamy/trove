export default defineEventHandler(async event => {
  const { admin } = await requireAdmin(event, 'support_admin')

  const [threadsRes, profilesRes, sellersRes, itemsRes, rentalsRes] = await Promise.all([
    admin
      .from('support_threads')
      .select('*')
      .order('last_message_at', { ascending: false })
      .limit(150),
    admin.from('profiles').select('id, full_name, email'),
    admin.from('sellers').select('id, business_name, slug, is_verified'),
    admin.from('items').select('item_id, name, slug'),
    admin.from('rental_listings').select('id, title, slug')
  ])

  const profilesMap = new Map((profilesRes.data ?? []).map(p => [p.id, p]))
  const sellersMap = new Map((sellersRes.data ?? []).map(s => [s.id, s]))
  const itemsMap = new Map((itemsRes.data ?? []).map(i => [i.item_id, i]))
  const rentalsMap = new Map((rentalsRes.data ?? []).map(r => [r.id, r]))

  return (threadsRes.data ?? []).map(thread => ({
    ...thread,
    user: profilesMap.get(thread.user_id) ?? null,
    sellerProfile:
      thread.portal === 'seller'
        ? (sellersMap.get(thread.user_id) ?? null)
        : thread.context_seller_id
          ? (sellersMap.get(thread.context_seller_id) ?? null)
          : null,
    contextItem: thread.context_item_id ? (itemsMap.get(thread.context_item_id) ?? null) : null,
    contextRental: thread.context_rental_id
      ? (rentalsMap.get(thread.context_rental_id) ?? null)
      : null
  }))
})
