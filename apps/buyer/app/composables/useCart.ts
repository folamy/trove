export interface CartSellerGroup {
  sellerId: string
  seller: CartItemWithSellers['sellers']
  entries: CartItemWithSellers[]
  subtotal: number
  itemCount: number
}

export function useCartItems() {
  const cartStore = useUserCart()
  const { savedItemsIds, cartItems: storeCartItems } = storeToRefs(cartStore)
  const client = useSupabaseClient<Database>()

  return useAsyncData(
    'get-cart-items',
    async () => {
      const entryKeys = [...new Set(savedItemsIds.value)]
      if (entryKeys.length === 0) {
        storeCartItems.value = []
        return []
      }

      // 1. Read qty cookies & parse composite keys synchronously BEFORE first await
      const nextQtyMap: Record<string, number> = {}
      const parsedEntries = entryKeys.map(key => {
        const parsed = parseCartEntryKey(key)
        const qtyCookie = useCookie<number>(`qty_${key}`, { default: () => 1, watch: true })
        const qty = qtyCookie.value ?? 1
        nextQtyMap[key] = qty
        return { entryKey: key, ...parsed, qty }
      })
      cartStore.qtyByKey = nextQtyMap

      const uniqueItemIds = [...new Set(parsedEntries.map(e => e.itemId))]

      // 2. Fetch unique items + seller info
      const { data, error } = await client
        .from('items')
        .select(`
          *,
          sellers!fk_items_seller_profile (
            id,
            business_name,
            slug,
            logo_url,
            is_verified,
            state
          )
        `)
        .in('item_id', uniqueItemIds)

      if (error) {
        console.error('Error fetching cart items:', error)
        throw createError({ statusCode: 500, statusMessage: error.message })
      }
      const itemMap = new Map((data ?? []).map(row => [row.item_id, row]))

      // 3. Expand each cart entry with its exact variant price, stock, color & size
      const expanded = parsedEntries
        .map(entry => {
          const base = itemMap.get(entry.itemId)
          if (!base) {
            return null
          }

          const variants = parseItemVariants(base.variants)
          const matchedVariant = variants.find(
            v => v.color === entry.color && v.size === entry.size
          )

          const rawPrice = matchedVariant ? matchedVariant.price : Number(base.price ?? 0)
          const finalPrice = applyItemDiscount(rawPrice, base.discount_percent)

          return {
            ...base,
            cart_key: entry.entryKey,
            selected_color: entry.color || null,
            selected_size: entry.size || null,
            original_price: rawPrice,
            price: finalPrice,
            qty_in_store: matchedVariant ? matchedVariant.qty : base.qty_in_store,
            qty: entry.qty
          }
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)

      storeCartItems.value = expanded as unknown as CartItemWithSellers[]
      return storeCartItems.value
    },
    {
      watch: [savedItemsIds],
      deep: true,
      default: () => [] as CartItemWithSellers[]
    }
  )
}

export function useGroupedCart() {
  const cartStore = useUserCart()
  const { cartItems } = storeToRefs(cartStore)
  const sellerGroups = computed(() => {
    const groups = new Map<
      string,
      {
        sellerId: string
        seller: CartItemWithSellers['sellers']
        entries: CartItemWithSellers[]
        subtotal: number
        itemCount: number
      }
    >()

    for (const item of cartItems.value) {
      const sid = item.seller_id || 'unknown'
      const qty = Number(item.qty ?? 1)
      const price = Number(item.price ?? 0)

      if (!groups.has(sid)) {
        groups.set(sid, {
          sellerId: sid,
          seller: item.sellers ?? null,
          entries: [],
          subtotal: 0,
          itemCount: 0
        })
      }

      const group = groups.get(sid)!
      group.entries.push(item)
      group.subtotal += price * qty
      group.itemCount += qty
    }

    return [...groups.values()]
  })
  return { sellerGroups }
}
