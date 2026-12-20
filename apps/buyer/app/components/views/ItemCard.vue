<script setup lang="ts">
const { item } = defineProps<{
  item: ItemDetailWithSeller
}>()

const { addItemByKey } = useUserCart()
const { isWishlisted, toggleWishlist } = useUserWishlist()

const added = ref(false)
const quickViewOpen = ref(false)

const pricing = computed(() => getItemPricingDisplay(item))
const hasVariants = computed(() => parseItemVariants(item.variants).length > 0)
const isFavorite = computed(() => isWishlisted(item.item_id))
const isOutOfStock = computed(() => (item.qty_in_store ?? 0) <= 0)

const conditionBadge = computed(() =>
  getItemConditionBadge((item as { condition?: string | null }).condition)
)

function handleCardCartClick() {
  if (isOutOfStock.value) {
    return
  }

  // If product requires color/size selection, open Quick View instead of adding blind
  if (hasVariants.value) {
    quickViewOpen.value = true
    return
  }

  addItemByKey(item.item_id, 1)
  added.value = true
  setTimeout(() => {
    added.value = false
  }, 1500)
}
</script>

<template>
  <article
    v-bind="$attrs"
    class="group bg-elevated/30 flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-default transition duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg"
    @click="navigateTo(`/${item.slug}`)"
  >
    <!-- Product Image -->
    <div class="relative aspect-square w-full overflow-hidden bg-white">
      <img
        :src="item.images?.[0] || '/store/bg-1.jpg'"
        :alt="item.name"
        loading="lazy"
        class="size-full object-contain transition duration-300 group-hover:scale-105"
      />
      <!-- Top-Left Discount / New Badge -->
      <div class="absolute top-3 left-3 flex flex-wrap gap-1.5">
        <UBadge
          :color="conditionBadge.color"
          variant="solid"
          size="xs"
          :icon="conditionBadge.icon"
          :label="conditionBadge.label"
        />
        <UBadge
          v-if="pricing.hasDiscount"
          color="error"
          variant="solid"
          size="xs"
          class="font-bold"
        >
          -{{ pricing.discountPercent }}%
        </UBadge>
      </div>

      <!-- Top-Right Wishlist Button -->
      <UButton
        round
        size="sm"
        color="neutral"
        variant="solid"
        :icon="isFavorite ? 'i-mdi-heart' : 'i-mdi-heart-outline'"
        :aria-label="isFavorite ? 'Remove from wishlist' : 'Add to wishlist'"
        class="absolute top-3 right-3 z-10 bg-white/95 shadow-sm hover:scale-105 dark:bg-slate-900/90"
        :class="isFavorite ? 'text-error' : 'text-highlighted'"
        @click.stop="toggleWishlist(item.item_id)"
      />

      <!-- Bottom-Right Quick View Button -->
      <UButton
        round
        size="sm"
        color="neutral"
        variant="soft"
        icon="i-mdi-eye-outline"
        aria-label="Quick view"
        class="absolute right-3 bottom-3 bg-default/80 backdrop-blur-xs transition sm:translate-y-2 sm:opacity-0 sm:group-hover:translate-y-0 sm:group-hover:opacity-100"
        @click.stop="quickViewOpen = true"
      />
    </div>

    <!-- Details -->
    <div class="flex flex-1 flex-col justify-between p-3 sm:p-3.5">
      <div>
        <div class="flex items-center justify-between gap-2">
          <span class="truncate text-[11px] font-semibold tracking-wider text-muted uppercase">
            {{ item.categories?.name || 'General' }}
          </span>

          <div
            v-if="(item.review_count ?? 0) > 0"
            class="inline-flex shrink-0 items-center gap-1 text-xs font-semibold"
          >
            <UIcon
              name="i-mdi-star"
              class="size-3.5"
              :class="item.rating ? 'text-amber-500' : 'text-dimmed'"
            />
            <span class="text-highlighted">{{ Number(item.rating ?? 0).toFixed(1) }}</span>
            <span class="font-normal text-dimmed">({{ item.review_count || 0 }})</span>
          </div>
          <!-- <UBadge v-else variant="solid" class="font-bold bg-transparent text-muted"> NEW </UBadge> -->
        </div>

        <h3
          class="mt-1 line-clamp-2 text-sm font-semibold leading-snug text-highlighted sm:text-[15px]"
        >
          {{ item.name }}
        </h3>

        <div class="mt-2 flex flex-wrap items-baseline gap-1.5">
          <span class="text-base font-extrabold text-primary sm:text-lg">
            {{ pricing.finalFormatted }}
          </span>
          <del v-if="pricing.hasDiscount" class="truncate text-xs text-muted">
            {{ pricing.originalFormatted }}
          </del>
        </div>
      </div>

      <!-- Footer: Stock Status + Add to Cart -->
      <div class="mt-3 flex items-center justify-between border-t border-default pt-2.5">
        <span
          class="inline-flex items-center gap-1 text-[11px] font-semibold"
          :class="isOutOfStock ? 'text-error' : 'text-success'"
        >
          <UIcon
            :name="isOutOfStock ? 'i-mdi-close-circle' : 'i-mdi-check-circle'"
            class="size-3.5"
          />
          {{ isOutOfStock ? 'Out of stock' : 'In stock' }}
        </span>

        <UTooltip :text="added ? 'Added to cart' : hasVariants ? 'Select options' : 'Add to cart'">
          <UButton
            round
            size="md"
            color="primary"
            variant="solid"
            :icon="added ? 'i-mdi-check' : 'i-mdi-shopping-outline'"
            :disabled="isOutOfStock"
            class="transition hover:scale-105"
            @click.stop="handleCardCartClick"
          />
        </UTooltip>
      </div>
    </div>
  </article>

  <!-- Quick View Modal -->
  <UModal
    v-model:open="quickViewOpen"
    :title="item.name"
    :ui="{
      content: 'bg-default'
    }"
  >
    <template #body>
      <LazyViewsItemQuickView :item="item" @close="quickViewOpen = false" />
    </template>
  </UModal>
</template>
