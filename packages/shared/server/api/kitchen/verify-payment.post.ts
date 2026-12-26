import { serverSupabaseServiceRole, serverSupabaseUser } from '#supabase/server'

interface VerifyKitchenPayload {
  transaction_id: string | number
  tx_ref: string
  delivery_speed?: 'standard' | 'express'
  scheduled_for?: string | null
  shipping: {
    fullName: string
    email: string
    phone: string
    state: string
    city: string
    streetAddress: string
    notes?: string
  }
  items: {
    dishId: string
    quantity: number
    selectedModifiers?: { groupTitle: string; name: string; price: number; quantity: number }[]
    selectedPackagingId?: string | null
    specialInstructions?: string
  }[]
}

export default defineEventHandler(async event => {
  const user = await serverSupabaseUser(event)
  const uid = user?.sub ?? user?.id
  if (!uid) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  const body = await readBody<VerifyKitchenPayload>(event)
  const txId = String(body?.transaction_id ?? '').trim()
  const txRef = String(body?.tx_ref ?? '').trim()

  if (!txId || !txRef || !Array.isArray(body?.items) || body.items.length === 0) {
    throw createError({ statusCode: 400, statusMessage: 'Missing transaction or kitchen items' })
  }

  const supabase = serverSupabaseServiceRole(event)

  // 1. Idempotency check — if this tx_ref was already recorded, return existing order
  const { data: existingOrder } = await supabase
    .from('kitchen_orders')
    .select('id, order_number, delivery_pin, total_amount')
    .eq('tx_ref', txRef)
    .maybeSingle()

  if (existingOrder) {
    return {
      status: 'verified',
      orderId: existingOrder.id,
      orderNumber: existingOrder.order_number,
      deliveryPin: existingOrder.delivery_pin
    }
  }

  // 2. Load authoritative dish records & kitchen seller info
  const dishIds = [...new Set(body.items.map(i => i.dishId))]
  const { data: dbDishes, error: dishErr } = await supabase
    .from('kitchen_menu_items')
    .select(
      `
      id,
      seller_id,
      name,
      order_type,
      price,
      discount_percent,
      requires_packaging,
      modifier_groups,
      sellers (
        id,
        state,
        city,
        packaging_options
      )
    `
    )
    .in('id', dishIds)

  if (dishErr || !dbDishes || dbDishes.length === 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid kitchen menu items' })
  }

  const dishMap = new Map(dbDishes.map(d => [d.id, d]))
  const sellerIds = [...new Set(dbDishes.map(d => d.seller_id))]
  if (sellerIds.length !== 1) {
    throw createError({
      statusCode: 400,
      statusMessage: 'All items in a kitchen order must belong to one kitchen'
    })
  }

  const sellerId = sellerIds[0]!
  const sellerInfo = dbDishes[0]?.sellers as unknown as {
    state: string | null
    city: string | null
    packaging_options: { id: string; name: string; price: number }[] | null
  } | null

  // 3. Recompute authoritative food subtotal & packaging fees server-side
  let foodSubtotal = 0
  let packagingTotal = 0
  let hasPreorder = false

  const orderItemsToInsert: {
    menu_item_id: string
    item_name: string
    quantity: number
    unit_price: number
    selected_modifiers: { groupTitle: string; name: string; price: number }[]
    selected_packaging: { id: string; name: string; price: number } | null
    packaging_fee: number
    special_instructions: string | null
  }[] = []

  for (const cartItem of body.items) {
    const dbDish = dishMap.get(cartItem.dishId)
    if (!dbDish) {
      throw createError({ statusCode: 400, statusMessage: 'Dish no longer exists' })
    }

    if (dbDish.order_type === 'preorder') {
      hasPreorder = true
    }

    const qty = Math.max(1, Math.floor(Number(cartItem.quantity) || 1))
    const rawPrice = Number(dbDish.price ?? 0)
    const disc = Number(dbDish.discount_percent ?? 0)
    const baseUnit = disc > 0 && disc < 100 ? Math.round(rawPrice * (1 - disc / 100)) : rawPrice

    // Validate modifier prices against DB modifier_groups
    // Validate modifier prices & quantities against DB modifier_groups
    const dbGroups = Array.isArray(dbDish.modifier_groups)
      ? (dbDish.modifier_groups as unknown as {
          title: string
          maxSelect?: number
          choices: { name: string; price: number }[]
        }[])
      : []

    let modifierAddon = 0
    const validatedModifiers: {
      groupTitle: string
      name: string
      price: number
      quantity: number
    }[] = []

    for (const chosen of cartItem.selectedModifiers ?? []) {
      const grp = dbGroups.find(g => g.title === chosen.groupTitle)
      const ch = grp?.choices.find(c => c.name === chosen.name)
      const maxAllowed = Math.max(1, Number(grp?.maxSelect) || 20)
      // oxlint-disable-next-line unicorn/max-nested-calls
      const modQty = Math.max(1, Math.min(maxAllowed, Math.floor(Number(chosen.quantity) || 1)))
      const verifiedPrice = ch ? Math.max(0, Number(ch.price) || 0) : 0

      modifierAddon += verifiedPrice * modQty
      validatedModifiers.push({
        groupTitle: chosen.groupTitle,
        name: chosen.name,
        price: verifiedPrice,
        quantity: modQty
      })
    }

    const unitPrice = baseUnit + modifierAddon
    foodSubtotal += unitPrice * qty

    // Validate packaging tier
    let packObj: { id: string; name: string; price: number } | null = null
    let itemPackFee = 0

    if (dbDish.requires_packaging) {
      const sellerPacks = Array.isArray(sellerInfo?.packaging_options)
        ? sellerInfo.packaging_options
        : [{ id: 'std-pack', name: 'Standard Takeaway Pack', price: 200 }]

      packObj =
        sellerPacks.find(p => p.id === cartItem.selectedPackagingId) ?? sellerPacks[0] ?? null
      if (packObj) {
        itemPackFee = Math.max(0, Number(packObj.price) || 0) * qty
        packagingTotal += itemPackFee
      }
    }

    orderItemsToInsert.push({
      menu_item_id: dbDish.id,
      item_name: dbDish.name,
      quantity: qty,
      unit_price: unitPrice,
      selected_modifiers: validatedModifiers,
      selected_packaging: packObj,
      packaging_fee: itemPackFee,
      special_instructions: cartItem.specialInstructions?.trim() || null
    })
  }

  // 4. Load Trove Kitchen delivery rates from platform_settings
  const { data: settings } = await supabase
    .from('platform_settings')
    .select('kitchen_delivery_fee_ngn, kitchen_express_surcharge_ngn')
    .eq('id', 1)
    .maybeSingle()

  const speed = body.delivery_speed === 'express' ? 'express' : 'standard'
  const baseDelivery = Number(settings?.kitchen_delivery_fee_ngn ?? 1500)
  const expressAddon =
    speed === 'express' ? Number(settings?.kitchen_express_surcharge_ngn ?? 1000) : 0
  const deliveryFee = baseDelivery + expressAddon
  const expectedTotal = foodSubtotal + packagingTotal + deliveryFee

  // 5. Verify payment directly with Flutterwave API
  const config = useRuntimeConfig()
  const flwSecret = String(config.flwSecretKey || process.env.NUXT_FLW_SECRET_KEY || '').trim()

  const flwRes = await $fetch<{
    status: string
    data?: {
      status: string
      tx_ref: string
      amount: number
      currency: string
    }
  }>(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(txId)}/verify`, {
    headers: { Authorization: `Bearer ${flwSecret}` }
  })

  const flwData = flwRes?.data
  if (
    flwRes?.status !== 'success' ||
    flwData?.status !== 'successful' ||
    flwData?.tx_ref !== txRef ||
    flwData?.currency !== 'NGN' ||
    Number(flwData?.amount ?? 0) < expectedTotal
  ) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Payment verification failed or amount mismatch'
    })
  }

  // 6. Insert verified kitchen_orders & kitchen_order_items
  const orderNumber = `KIT-${Date.now().toString(36).toUpperCase()}`
  const { data: createdOrder, error: orderErr } = await supabase
    .from('kitchen_orders')
    .insert({
      order_number: orderNumber,
      tx_ref: txRef,
      buyer_id: uid,
      seller_id: sellerId,
      order_type: hasPreorder ? 'preorder' : 'instant',
      scheduled_for: body.scheduled_for || null,
      status: 'received',
      food_subtotal: foodSubtotal,
      packaging_total: packagingTotal,
      delivery_fee: deliveryFee,
      delivery_speed: speed,
      total_amount: expectedTotal,
      shipping_details: body.shipping,
      flw_transaction_id: txId,
      paid_at: new Date().toISOString()
    })
    .select('id, order_number, delivery_pin')
    .single()

  if (orderErr || !createdOrder) {
    throw createError({
      statusCode: 500,
      statusMessage: orderErr?.message || 'Failed to save kitchen order'
    })
  }

  const { error: itemsErr } = await supabase.from('kitchen_order_items').insert(
    orderItemsToInsert.map(item => ({
      ...item,
      kitchen_order_id: createdOrder.id
    }))
  )

  if (itemsErr) {
    throw createError({ statusCode: 500, statusMessage: itemsErr.message })
  }

  return {
    status: 'verified',
    orderId: createdOrder.id,
    orderNumber: createdOrder.order_number,
    deliveryPin: createdOrder.delivery_pin
  }
})
