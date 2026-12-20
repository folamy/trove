// packages/shared/app/composables/useItemReviews.ts
export interface ItemReviewWithProfile {
  id: string
  item_id: string
  user_id: string
  rating: number
  title: string | null
  comment: string | null
  created_at: string
  profiles?: {
    full_name: string | null
    avatar_url?: string | null
  } | null
}

export function useItemReviews(itemId: MaybeRefOrGetter<string>) {
  const client = useSupabaseClient<Database>()
  const userStore = useUserStore()
  const { userId, isLoggedIn } = storeToRefs(userStore)

  const resolvedItemId = computed(() => toValue(itemId))

  const {
    data: reviews,
    status,
    refresh
  } = useAsyncData(
    () => `item-reviews-${resolvedItemId.value}`,
    async () => {
      if (!resolvedItemId.value) {
        return [] as ItemReviewWithProfile[]
      }

      const { data, error } = await client
        .from('item_reviews')
        .select(
          `
          id,
          item_id,
          user_id,
          rating,
          title,
          comment,
          created_at,
          profiles (
            full_name
          )
        `
        )
        .eq('item_id', resolvedItemId.value)
        .order('created_at', { ascending: false })

      if (error) {
        throw error
      }
      return (data as unknown as ItemReviewWithProfile[]) ?? []
    },
    {
      default: () => [] as ItemReviewWithProfile[],
      watch: [resolvedItemId]
    }
  )

  const { data: canReview, refresh: refreshEligibility } = useAsyncData(
    () => `can-review-${resolvedItemId.value}-${userId.value ?? 'guest'}`,
    async () => {
      if (!resolvedItemId.value || !userId.value) {
        return false
      }
      const { data, error } = await client.rpc('has_purchased_item', {
        p_item_id: resolvedItemId.value,
        p_user_id: userId.value
      })
      if (error) {
        return false
      }
      return Boolean(data)
    },
    {
      default: () => false,
      watch: [resolvedItemId, userId]
    }
  )

  const totalReviews = computed(() => reviews.value.length)

  const averageRating = computed(() => {
    if (!reviews.value.length) {
      return 0
    }
    const sum = reviews.value.reduce((acc, r) => acc + r.rating, 0)
    return Number((sum / reviews.value.length).toFixed(1))
  })

  const ratingBreakdown = computed(() =>
    [5, 4, 3, 2, 1].map(star => {
      const count = reviews.value.filter(r => r.rating === star).length
      const percentage = totalReviews.value ? count / totalReviews.value : 0
      return { star, count, percentage }
    })
  )

  const existingUserReview = computed(() =>
    userId.value ? (reviews.value.find(r => r.user_id === userId.value) ?? undefined) : undefined
  )

  async function submitReview(payload: { rating: number; title?: string; comment?: string }) {
    if (!isLoggedIn.value || !userId.value) {
      notify({ message: 'Please sign in to leave a review', type: 'warning' })
      return false
    }

    const { error } = await client.from('item_reviews').upsert(
      {
        item_id: resolvedItemId.value,
        user_id: userId.value,
        rating: payload.rating,
        title: payload.title?.trim() || null,
        comment: payload.comment?.trim() || null,
        updated_at: new Date().toISOString()
      },
      { onConflict: 'item_id,user_id' }
    )

    if (error) {
      notify({ message: error.message, type: 'negative' })
      return false
    }

    notify({
      message: existingUserReview.value ? 'Review updated!' : 'Thank you for your review!',
      type: 'positive'
    })
    await refresh()
    return true
  }

  return {
    reviews,
    status,
    canReview,
    totalReviews,
    averageRating,
    ratingBreakdown,
    existingUserReview,
    submitReview,
    refresh,
    refreshEligibility
  }
}
