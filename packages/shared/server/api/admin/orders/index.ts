export default defineEventHandler(async event => {
  const { admin } = await requireAdmin(event)

  const [ordersRes, orderItemsRes, itemsRes, profilesRes] = await Promise.all([
    admin.from('orders').select('*').order('created_at', { ascending: false }).limit(150),
    admin.from('order_items').select('*').order('id', { ascending: false }).limit(500),
    admin.from('items').select('item_id, name'),
    admin.from('profiles').select('id, full_name, email, phone_number')
  ])

  const itemsMap = new Map((itemsRes.data ?? []).map(i => [i.item_id, { name: i.name }]))
  const profilesMap = new Map((profilesRes.data ?? []).map(p => [p.id, p]))
  const itemsByOrderId = new Map<string, Record<string, unknown>[]>()

  for (const oi of orderItemsRes.data ?? []) {
    const list = itemsByOrderId.get(oi.order_id) ?? []
    list.push({ ...oi, items: itemsMap.get(oi.item_id) ?? null })
    itemsByOrderId.set(oi.order_id, list)
  }

  return (ordersRes.data ?? []).map(o => ({
    ...o,
    profiles: profilesMap.get(o.user_id) ?? null,
    order_items: itemsByOrderId.get(o.order_id) ?? []
  }))
})
