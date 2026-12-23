import { serverSupabaseServiceRole, serverSupabaseUser } from '#supabase/server'

interface CartLineInput {
  itemId: string
  quantity: number
}

export default defineEventHandler(async event => {
  await enforceRateLimit(event, { scope: 'admin-reset-pwd', maxHits: 5, windowSeconds: 300 })

  const user = await serverSupabaseUser(event)
  if (!user?.sub && !user?.id) {
    throw createError({ statusCode: 401, statusMessage: 'Please sign in to apply a promo code' })
  }

  const body = await readBody<{ code?: string; items?: CartLineInput[] }>(event)
  const normalizedCode = String(body?.code ?? '')
    .trim()
    .toUpperCase()
  const lines = Array.isArray(body?.items) ? body.items : []

  if (!normalizedCode) {
    throw createError({ statusCode: 400, statusMessage: 'Please enter a promo code' })
  }
  if (lines.length === 0) {
    throw createError({ statusCode: 400, statusMessage: 'Your cart is empty' })
  }

  const admin = serverSupabaseServiceRole<Database>(event)

  // 1. Fetch promo code
  const { data: promo, error: promoError } = await admin
    .from('promo_codes')
    .select('*')
    .eq('code', normalizedCode)
    .maybeSingle()

  if (promoError || !promo || !promo.is_active) {
    throw createError({ statusCode: 404, statusMessage: 'Invalid or inactive promo code' })
  }

  if (promo.expires_at && new Date(promo.expires_at).getTime() < Date.now()) {
    throw createError({ statusCode: 400, statusMessage: 'This promo code has expired' })
  }

  if (promo.usage_limit !== null && promo.used_count >= promo.usage_limit) {
    throw createError({
      statusCode: 400,
      statusMessage: 'This promo code has reached its usage limit'
    })
  }

  // 2. Fetch authoritative item prices & seller_ids from DB
  const itemIds = lines.map(l => l.itemId).filter(Boolean)
  const { data: dbItems, error: itemsError } = await admin
    .from('items')
    .select('item_id, seller_id, price, discount_percent')
    .in('item_id', itemIds)

  if (itemsError || !dbItems) {
    throw createError({ statusCode: 500, statusMessage: 'Could not verify cart items' })
  }

  const itemMap = new Map(dbItems.map(i => [i.item_id, i]))

  // Calculate subtotal strictly for items belonging to this promo's seller
  let eligibleSubtotal = 0
  for (const line of lines) {
    const dbItem = itemMap.get(line.itemId)
    if (dbItem && dbItem.seller_id === promo.seller_id) {
      const basePrice = Number(dbItem.price ?? 0)
      const itemDiscount = Number(dbItem.discount_percent ?? 0)
      const effectiveUnit = itemDiscount > 0 ? basePrice * (1 - itemDiscount / 100) : basePrice
      eligibleSubtotal += effectiveUnit * Math.max(1, Number(line.quantity ?? 1))
    }
  }

  if (eligibleSubtotal <= 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'This promo code does not apply to any items in your cart'
    })
  }

  const minSpend = Number(promo.min_order_amount ?? 0)
  if (eligibleSubtotal < minSpend) {
    throw createError({
      statusCode: 400,
      statusMessage: `Minimum spend of ₦${minSpend.toLocaleString()} required on this store's items`
    })
  }

  let discountAmount =
    promo.discount_type === 'percent'
      ? (eligibleSubtotal * Number(promo.discount_value)) / 100
      : Number(promo.discount_value)

  if (promo.max_discount_amount !== null && Number(promo.max_discount_amount) > 0) {
    discountAmount = Math.min(discountAmount, Number(promo.max_discount_amount))
  }

  discountAmount = Math.min(Math.round(discountAmount), Math.round(eligibleSubtotal))

  return {
    valid: true,
    code: promo.code,
    discountType: promo.discount_type,
    discountValue: Number(promo.discount_value),
    eligibleSubtotal: Math.round(eligibleSubtotal),
    discountAmount
  }
})
