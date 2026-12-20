export const useUserWishlist = defineStore('userWishlist', () => {
  const supabase = useSupabaseClient<Database>()
  const user = useSupabaseUser()
  const toast = useToast()

  const savedWishlistIds = useCookie<string[]>('saved_wishlist_ids', {
    default: () => [],
    maxAge: 60 * 60 * 24 * 60, // 60 days
    sameSite: 'lax'
  })

  const wishlistItems = shallowRef<ItemDetailWithSeller[]>([])
  const isSyncing = ref(false)

  const userId = computed(() => user.value?.sub ?? user.value?.id ?? null)
  const wishlistCount = computed(() => savedWishlistIds.value.length)

  function isWishlisted(itemId: string): boolean {
    if (!itemId) {
      return false
    }
    return savedWishlistIds.value.includes(itemId)
  }

  async function syncWithAccount() {
    const uid = userId.value
    if (!uid || isSyncing.value) {
      return
    }

    isSyncing.value = true
    try {
      const localIds = [...new Set(savedWishlistIds.value)]

      if (localIds.length > 0) {
        const rowsToUpsert = localIds.map(item_id => ({
          user_id: uid,
          item_id
        }))
        await supabase
          .from('wishlists')
          .upsert(rowsToUpsert, { onConflict: 'user_id,item_id', ignoreDuplicates: true })
      }

      const { data, error } = await supabase
        .from('wishlists')
        .select('item_id')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })

      if (!error && data) {
        savedWishlistIds.value = data.map(r => r.item_id)
      }
    } finally {
      isSyncing.value = false
    }
  }

  watch(
    userId,
    uid => {
      if (uid) {
        void syncWithAccount()
      }
    },
    { immediate: true }
  )

  async function toggleWishlist(itemId: string) {
    if (!itemId) {
      return
    }
    const exists = isWishlisted(itemId)

    // Optimistic UI & cookie update
    if (exists) {
      savedWishlistIds.value = savedWishlistIds.value.filter(id => id !== itemId)
      wishlistItems.value = wishlistItems.value.filter(i => i.item_id !== itemId)
      toast.add({
        title: 'Removed from wishlist',
        color: 'neutral',
        icon: 'i-mdi-heart-off-outline'
      })
    } else {
      savedWishlistIds.value = [itemId, ...savedWishlistIds.value]
      toast.add({
        title: 'Saved to wishlist',
        color: 'success',
        icon: 'i-mdi-heart'
      })
    }

    // Sync to Supabase if signed in
    const uid = userId.value
    if (!uid) {
      return
    }

    await (exists
      ? supabase.from('wishlists').delete().eq('user_id', uid).eq('item_id', itemId)
      : supabase
          .from('wishlists')
          .upsert({ user_id: uid, item_id: itemId }, { onConflict: 'user_id,item_id' }))
  }

  return {
    savedWishlistIds,
    wishlistItems,
    wishlistCount,
    isWishlisted,
    toggleWishlist,
    syncWithAccount
  }
})
