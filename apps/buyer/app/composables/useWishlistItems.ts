export function useWishlistItems() {
  const wishlistStore = useUserWishlist()
  const { savedWishlistIds, wishlistItems } = storeToRefs(wishlistStore)
  const supabase = useSupabaseClient<Database>()

  return useAsyncData<ItemDetailWithSeller[]>(
    'get-wishlist-items',
    async () => {
      const ids = [...new Set(savedWishlistIds.value)]
      if (ids.length === 0) {
        wishlistItems.value = []
        return []
      }

      const { data, error } = await supabase
        .from('items')
        .select(`
          *,
          categories ( name ),
          sellers!fk_items_seller_profile (
            id,
            business_name,
            slug,
            logo_url,
            is_verified,
            state,
            last_sign_in
          )
        `)
        .in('item_id', ids)
        .eq('published', true)

      if (error) {
        console.error('Error fetching wishlist items:', error.message)
        return []
      }

      const rows = (data as unknown as ItemDetailWithSeller[]) ?? []
      const sorted = rows.sort((a, b) => ids.indexOf(a.item_id) - ids.indexOf(b.item_id))
      wishlistItems.value = sorted
      return sorted
    },
    {
      watch: [savedWishlistIds],
      default: () => []
    }
  )
}
