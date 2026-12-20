<script setup lang="ts">
const { itemId } = defineProps<{
  itemId: string
}>()

const toast = useToast()

const {
  reviews,
  status,
  canReview,
  totalReviews,
  averageRating,
  ratingBreakdown,
  existingUserReview,
  submitReview
} = useItemReviews(() => itemId)

const isSubmitting = ref(false)
const showForm = ref(false)

const reviewForm = reactive({
  rating: 0,
  title: '',
  comment: ''
})

watch(
  existingUserReview,
  rev => {
    if (!rev) {
      return
    }
    reviewForm.rating = rev.rating
    reviewForm.title = rev.title ?? ''
    reviewForm.comment = rev.comment ?? ''
  },
  { immediate: true }
)

async function handleReviewSubmit() {
  if (reviewForm.rating < 1 || reviewForm.rating > 5) {
    toast.add({
      title: 'Please select a star rating',
      color: 'warning',
      icon: 'i-mdi-star-outline'
    })
    return
  }

  isSubmitting.value = true
  const ok = await submitReview({
    rating: reviewForm.rating,
    title: reviewForm.title,
    comment: reviewForm.comment
  })
  isSubmitting.value = false

  if (ok) {
    showForm.value = false
  }
}

function formatReviewDate(dateStr: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(new Date(dateStr))
}
</script>

<template>
  <section class="space-y-4 rounded-2xl border border-default bg-default p-4 sm:p-6">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-base font-bold text-highlighted sm:text-lg">Customer Reviews</h2>
        <p class="text-xs text-muted">Reviews from verified Trove purchasers</p>
      </div>

      <ClientOnly>
        <UButton
          v-if="canReview"
          color="primary"
          variant="solid"
          :icon="existingUserReview ? 'i-mdi-pencil-outline' : 'i-mdi-star-plus-outline'"
          :label="existingUserReview ? 'Edit Your Review' : 'Write a Review'"
          class="rounded-full font-semibold"
          @click="showForm = !showForm"
        />
      </ClientOnly>
    </div>

    <!-- Rating Summary & Star Distribution Bars -->
    <div
      class="grid grid-cols-1 items-center gap-4 rounded-xl border border-default bg-muted/30 p-4 sm:grid-cols-12"
    >
      <div class="flex flex-col items-center justify-center text-center sm:col-span-4">
        <div class="text-4xl font-extrabold text-highlighted">{{ averageRating.toFixed(1) }}</div>
        <div class="mt-1 flex items-center gap-0.5">
          <UIcon
            v-for="star in 5"
            :key="star"
            :name="
              star <= Math.floor(averageRating)
                ? 'i-mdi-star'
                : star - 0.5 <= averageRating
                  ? 'i-mdi-star-half-full'
                  : 'i-mdi-star-outline'
            "
            class="size-5 text-amber-500"
          />
        </div>
        <p class="mt-1 text-xs text-muted">
          Based on {{ totalReviews }} {{ totalReviews === 1 ? 'review' : 'reviews' }}
        </p>
      </div>

      <div class="space-y-2 sm:col-span-8">
        <div v-for="row in ratingBreakdown" :key="row.star" class="flex items-center gap-3">
          <span class="w-10 shrink-0 text-xs font-semibold text-highlighted">
            {{ row.star }} ★
          </span>
          <UProgress
            :model-value="Math.round(row.percentage * 100)"
            color="warning"
            size="sm"
            class="flex-1"
          />
          <span class="w-7 shrink-0 text-right text-xs text-muted">
            {{ row.count }}
          </span>
        </div>
      </div>
    </div>

    <!-- Verified Purchaser Review Form -->
    <form
      v-if="showForm"
      class="space-y-3 rounded-xl border border-default bg-elevated/40 p-4"
      @submit.prevent="handleReviewSubmit"
    >
      <h3 class="text-sm font-bold text-highlighted">
        {{ existingUserReview ? 'Update Your Review' : 'Rate This Product' }}
      </h3>

      <div class="flex items-center gap-2">
        <span class="text-sm text-default">Your Rating:</span>
        <div class="flex items-center gap-1">
          <button
            v-for="star in 5"
            :key="star"
            type="button"
            class="transition hover:scale-110"
            :aria-label="`Rate ${star} stars`"
            @click="reviewForm.rating = star"
          >
            <UIcon
              :name="star <= reviewForm.rating ? 'i-mdi-star' : 'i-mdi-star-outline'"
              class="size-7"
              :class="star <= reviewForm.rating ? 'text-amber-500' : 'text-dimmed'"
            />
          </button>
        </div>
      </div>

      <UFormField label="Review Headline (optional)">
        <UInput
          v-model="reviewForm.title"
          placeholder="e.g., Great quality and fast delivery!"
          class="w-full"
        />
      </UFormField>

      <UFormField label="Your Review">
        <UTextarea
          v-model="reviewForm.comment"
          :rows="3"
          placeholder="Share your experience with this product..."
          class="w-full"
        />
      </UFormField>

      <div class="flex justify-end gap-2 pt-1">
        <UButton color="neutral" variant="ghost" label="Cancel" @click="showForm = false" />
        <UButton
          type="submit"
          color="primary"
          variant="solid"
          label="Submit Review"
          class="rounded-full px-5 font-semibold"
          :loading="isSubmitting"
        />
      </div>
    </form>

    <!-- Reviews List -->
    <div v-if="status === 'pending'" class="space-y-3">
      <USkeleton v-for="n in 2" :key="n" class="h-24 rounded-xl" />
    </div>

    <div
      v-else-if="reviews.length === 0"
      class="flex flex-col items-center justify-center gap-1.5 py-8 text-center text-muted"
    >
      <UIcon name="i-mdi-message-draw" class="size-9 text-dimmed" />
      <p class="text-sm">No reviews yet. Be the first verified buyer to share feedback!</p>
    </div>

    <div v-else class="space-y-3">
      <article
        v-for="review in reviews"
        :key="review.id"
        class="space-y-1.5 rounded-xl border border-default p-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="text-sm font-bold text-highlighted">
              {{ review.profiles?.full_name || 'Trove Customer' }}
            </span>
            <UBadge
              color="success"
              variant="subtle"
              size="xs"
              icon="i-mdi-check-decagram"
              label="Verified Purchase"
            />
          </div>
          <span class="text-xs text-muted">{{ formatReviewDate(review.created_at) }}</span>
        </div>

        <div class="flex items-center gap-0.5">
          <UIcon
            v-for="star in 5"
            :key="star"
            :name="star <= review.rating ? 'i-mdi-star' : 'i-mdi-star-outline'"
            class="size-4"
            :class="star <= review.rating ? 'text-amber-500' : 'text-dimmed'"
          />
        </div>

        <h4 v-if="review.title" class="pt-1 text-sm font-bold text-highlighted">
          {{ review.title }}
        </h4>
        <p v-if="review.comment" class="text-sm leading-relaxed text-default">
          {{ review.comment }}
        </p>
      </article>
    </div>
  </section>
</template>
