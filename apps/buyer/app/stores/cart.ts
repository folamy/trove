// oxlint-disable typescript/no-floating-promises
export const useUserCart = defineStore('user-cart', () => {
  const nuxtApp = useNuxtApp()
  const toast = useToast()

  const cartItems = shallowRef<CartItemWithSellers[]>([])

  const qtyByKey = ref<Record<string, number>>({})
  const savedItemsIds = useCookie<string[]>('saved_items_ids', {
    default: () => [],
    maxAge: 60 * 60 * 24 * 30, // 30 days
    path: '/',
    sameSite: 'lax'
  })

  const isLoading = ref(false)

  const cartLength = computed(() => savedItemsIds.value.length)

  // Hydrate initial quantities synchronously on SSR & client from cookies
  for (const key of savedItemsIds.value) {
    const cookie = useCookie<number>(`qty_${key}`, {
      default: () => 1,
      maxAge: 60 * 60 * 24 * 30,
      path: '/',
      sameSite: 'lax'
    })
    qtyByKey.value[key] = cookie.value ?? 1
  }

  const cartTotal = computed(() =>
    cartItems.value.reduce((acc, item) => acc + item.price * (item.qty ?? 1), 0)
  )

  watch(
    savedItemsIds,
    ids => {
      nuxtApp.runWithContext(() => {
        for (const key of ids) {
          if (qtyByKey.value[key] === undefined) {
            const cookie = useCookie<number>(`qty_${key}`, { default: () => 1 })
            qtyByKey.value[key] = cookie.value ?? 1
          }
        }
      })
    },
    { immediate: true, deep: true }
  )

  function isVariantInCart(itemId: string, color?: string | null, size?: string | null): boolean {
    if (!itemId) {
      return false
    }
    const entryKey = makeCartEntryKey(itemId, color, size)
    return (
      savedItemsIds.value.includes(entryKey) ||
      cartItems.value.some(entry => (entry.cart_key ?? entry.item_id) === entryKey)
    )
  }

  function inCart(id: string): boolean {
    return savedItemsIds.value.includes(id)
  }

  function itemQty(id: string): number {
    const item = cartItems.value.find(i => (i.cart_key ?? i.item_id) === id)
    if (item?.qty !== undefined) {
      return item.qty
    }
    return qtyByKey.value[id] ?? 1
  }

  function addItemToCart(item: CartItemWithSellers, qty = 1) {
    if (inCart(item.cart_key ?? item.item_id)) {
      toast.add({
        title: 'Item is already in your cart',
        description: 'You can change the quantity for each item on the cart page',
        color: 'info',
        icon: 'i-mdi-information-outline'
      })
      return
    }

    if (item.qty_in_store <= 0) {
      toast.add({
        title: 'This item is currently out of stock',
        color: 'error',
        icon: 'i-mdi-alert-circle-outline'
      })
      return
    }

    const safeQty = Math.min(Math.max(1, qty), item.qty_in_store)

    nuxtApp.runWithContext(() => {
      const qtyCookie = useCookie<number>(`qty_${item.item_id}`, { default: () => 1 })
      qtyCookie.value = safeQty
    })

    const newItem = { ...item, qty: safeQty }
    cartItems.value = [newItem as unknown as CartItemWithSellers, ...cartItems.value]
    savedItemsIds.value = [item.cart_key ?? item.item_id, ...savedItemsIds.value]

    toast.add({
      title: 'Item added to your cart',
      color: 'success',
      icon: 'i-mdi-cart-check'
    })
  }

  function syncItemQtyState(id: string, nextQty: number) {
    qtyByKey.value[id] = nextQty
    cartItems.value = cartItems.value.map(entry =>
      (entry.cart_key ?? entry.item_id) === id ? { ...entry, qty: nextQty } : entry
    )
  }

  function increaseQty(id: string, inStoreQty?: number, activeQty?: number) {
    const item = cartItems.value.find(i => (i.cart_key ?? i.item_id) === id)
    const currentQty = activeQty ?? item?.qty ?? qtyByKey.value[id] ?? 1
    const maxQty = inStoreQty ?? item?.qty_in_store ?? Infinity
    const isInStoreCart = Boolean(item || savedItemsIds.value.includes(id))

    if (currentQty >= maxQty) {
      const parsed = parseCartEntryKey(id)
      const color =
        item?.selected_color || parsed.color ? `Color: ${item?.selected_color || parsed.color}` : ''
      const size =
        item?.selected_size || parsed.size ? `Size: ${item?.selected_size || parsed.size}` : ''
      const variantLabel = [color, size].filter(Boolean).join(' / ')

      const verb = maxQty === 1 ? 'is' : 'are'
      const message = variantLabel
        ? `Only (${maxQty}) ${verb} available for ${variantLabel}`
        : `Only (${maxQty}) of this item ${verb} available in store`

      toast.add({
        title: message,
        color: 'warning',
        icon: 'i-mdi-alert-outline'
      })

      if (isInStoreCart && currentQty > maxQty) {
        syncItemQtyState(id, maxQty)
        nuxtApp.runWithContext(() => {
          useCookie<number>(`qty_${id}`, { default: () => 1 }).value = maxQty
        })
      }
      return
    }

    if (isInStoreCart) {
      const nextQty = currentQty + 1
      syncItemQtyState(id, nextQty)
      nuxtApp.runWithContext(() => {
        useCookie<number>(`qty_${id}`, { default: () => 1 }).value = nextQty
      })
    }
  }

  function decreaseQty(id: string, activeQty?: number) {
    const item = cartItems.value.find(i => (i.cart_key ?? i.item_id) === id)
    const currentQty = activeQty ?? item?.qty ?? qtyByKey.value[id] ?? 1

    if (currentQty <= 1) {
      const parsed = parseCartEntryKey(id)
      const color = item?.selected_color || parsed.color
      const size = item?.selected_size || parsed.size
      const variantLabel = [color, size].filter(Boolean).join(' / ')

      const message = variantLabel
        ? `You can't buy less than one item for ${variantLabel}`
        : "You can't buy less than one item"

      toast.add({
        title: message,
        color: 'error',
        icon: 'i-mdi-alert-circle-outline'
      })
      return
    }

    if (item || savedItemsIds.value.includes(id)) {
      const nextQty = currentQty - 1
      syncItemQtyState(id, nextQty)
      nuxtApp.runWithContext(() => {
        useCookie<number>(`qty_${id}`, { default: () => 1 }).value = nextQty
      })
    }
  }

  // Inside useUserCart:
  const { confirm } = useConfirmDialog()

  async function deleteItem(entryKey: string) {
    const targetItem = cartItems.value.find(item => (item.cart_key ?? item.item_id) === entryKey)
    const itemLabel = targetItem?.name || 'this item'

    const ok = await confirm({
      title: 'Remove Item',
      message: `Are you sure you want to remove ${itemLabel} from your cart?`,
      confirmLabel: 'Remove',
      confirmColor: 'error',
      icon: 'i-mdi-trash-can-outline'
    })

    if (!ok) {
      return
    }

    savedItemsIds.value = savedItemsIds.value.filter(id => id !== entryKey)
    cartItems.value = cartItems.value.filter(item => (item.cart_key ?? item.item_id) !== entryKey)
    delete qtyByKey.value[entryKey]

    nuxtApp.runWithContext(() => {
      useCookie<number | null>(`qty_${entryKey}`, { path: '/' }).value = null
    })

    toast.add({
      title: `${itemLabel} removed from cart`,
      color: 'neutral',
      icon: 'i-mdi-trash-can-outline'
    })
  }

  async function clearCart() {
    const ok = await confirm({
      title: 'Clear Cart',
      message: 'Are you sure you want to remove all items from your cart?',
      confirmLabel: 'Clear Cart',
      confirmColor: 'error',
      icon: 'i-mdi-delete-empty-outline'
    })

    if (!ok) {
      return
    }

    const keysToClear = [...savedItemsIds.value]
    nuxtApp.runWithContext(() => {
      for (const key of keysToClear) {
        useCookie<number | null>(`qty_${key}`, { path: '/' }).value = null
      }
    })

    savedItemsIds.value = []
    cartItems.value = []
    qtyByKey.value = {}

    toast.add({
      title: 'Cart cleared',
      color: 'neutral',
      icon: 'i-mdi-cart-remove'
    })
  }

  function addItemByKey(entryKey: string, qty = 1) {
    if (!entryKey) {
      return
    }

    const safeAdd = Math.max(1, Math.floor(qty))
    const { color, size } = parseCartEntryKey(entryKey)

    nuxtApp.runWithContext(() => {
      const qtyCookie = useCookie<number>(`qty_${entryKey}`, {
        default: () => 0,
        watch: true
      })

      if (!savedItemsIds.value.includes(entryKey)) {
        savedItemsIds.value = [...savedItemsIds.value, entryKey]
        qtyCookie.value = safeAdd
        qtyByKey.value[entryKey] = safeAdd

        toast.add({
          title: 'Item added to your cart',
          color: 'success',
          icon: 'i-mdi-cart-check'
        })
      } else {
        const nextQty = (qtyCookie.value ?? qtyByKey.value[entryKey] ?? 1) + safeAdd
        qtyCookie.value = nextQty
        qtyByKey.value[entryKey] = nextQty

        cartItems.value = cartItems.value.map(item =>
          (item.cart_key ?? item.item_id) === entryKey
            ? {
                ...item,
                qty: nextQty,
                selected_color: color || item.selected_color || null,
                selected_size: size || item.selected_size || null
              }
            : item
        )

        toast.add({
          title: 'Cart quantity updated',
          color: 'info',
          icon: 'i-mdi-cart-plus'
        })
      }
    })
  }

  return {
    savedItemsIds,
    cartItems,
    cartTotal,
    cartLength,
    isLoading,
    qtyByKey,
    inCart,
    itemQty,
    addItemToCart,
    increaseQty,
    decreaseQty,
    deleteItem,
    clearCart,
    addItemByKey,
    isVariantInCart
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useUserCart, import.meta.hot))
}
