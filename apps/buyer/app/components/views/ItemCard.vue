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
    class="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-default bg-default transition duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md sm:rounded-2xl"
    @click="navigateTo(`/${item.slug}`)"
  >
    <!-- Compact Product Image -->
    <div class="relative aspect-4/3 w-full overflow-hidden bg-white sm:aspect-square">
      <img
        :src="item.images?.[0] || '/store/bg-1.jpg'"
        :alt="item.name"
        loading="lazy"
        class="size-full object-contain p-1.5 transition duration-300 group-hover:scale-105 sm:p-2"
      />

      <!-- Top-Left Badges -->
      <div class="absolute top-2 left-2 flex flex-col gap-1 sm:top-2.5 sm:left-2.5 sm:flex-row">
        <UBadge
          :color="conditionBadge.color"
          variant="solid"
          size="xs"
          :label="conditionBadge.label"
          class="px-1.5 py-0.5 text-[10px] font-bold"
        />
        <UBadge
          v-if="pricing.hasDiscount"
          color="error"
          variant="solid"
          size="xs"
          class="px-1.5 py-0.5 text-[10px] font-bold"
        >
          -{{ pricing.discountPercent }}%
        </UBadge>
      </div>

      <!-- Top-Right Wishlist Button (Touch-Friendly) -->
      <ClientOnly>
        <UButton
          round
          size="sm"
          color="neutral"
          variant="solid"
          :icon="isFavorite ? 'i-mdi-heart' : 'i-mdi-heart-outline'"
          :aria-label="isFavorite ? 'Remove from wishlist' : 'Add to wishlist'"
          class="absolute top-2 right-2 z-10 bg-white/95 shadow-xs hover:scale-105 sm:top-2.5 sm:right-2.5 dark:bg-slate-900/90"
          :class="isFavorite ? 'text-error' : 'text-highlighted'"
          @click.stop="toggleWishlist(item.item_id)"
        />
      </ClientOnly>

      <!-- Desktop Hover Quick View Button -->
      <UButton
        round
        size="sm"
        color="neutral"
        variant="soft"
        icon="i-mdi-eye-outline"
        aria-label="Quick view"
        class="absolute right-2.5 bottom-2.5 hidden bg-default/85 backdrop-blur-xs transition sm:inline-flex sm:translate-y-2 sm:opacity-0 sm:group-hover:translate-y-0 sm:group-hover:opacity-100"
        @click.stop="quickViewOpen = true"
      />
    </div>

    <!-- Compact Card Body -->
    <div class="flex flex-1 flex-col justify-between p-2.5 sm:p-3.5">
      <div>
        <div class="flex items-center justify-between gap-1.5">
          <span
            class="truncate text-[10px] font-semibold tracking-wider text-muted uppercase sm:text-[11px]"
          >
            {{ item.categories?.name || 'General' }}
          </span>

          <div
            v-if="(item.review_count ?? 0) > 0"
            class="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold sm:text-xs"
          >
            <UIcon
              name="i-mdi-star"
              class="size-3 sm:size-3.5"
              :class="item.rating ? 'text-amber-500' : 'text-dimmed'"
            />
            <span class="text-highlighted">{{ Number(item.rating ?? 0).toFixed(1) }}</span>
          </div>
        </div>

        <h3
          class="mt-1 line-clamp-2 text-xs leading-snug font-semibold text-highlighted sm:text-sm"
        >
          {{ item.name }}
        </h3>

        <div
          class="mt-1.5 flex flex-col gap-0.5 sm:mt-2 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-1.5"
        >
          <span class="max-w-full truncate text-xs font-extrabold text-primary sm:text-base">
            {{ pricing.finalFormatted }}
          </span>
          <del
            v-if="pricing.hasDiscount"
            class="max-w-full truncate text-[10px] text-muted sm:text-xs"
          >
            {{ pricing.originalFormatted }}
          </del>
        </div>
      </div>

      <!-- Compact Footer: Stock Status + Touch-Friendly Cart Button -->
      <div
        class="mt-2 flex items-center justify-between border-t border-default pt-2 sm:mt-3 sm:pt-2.5"
      >
        <span
          class="inline-flex items-center gap-1 text-[10px] font-semibold sm:text-[11px]"
          :class="isOutOfStock ? 'text-error' : 'text-success'"
        >
          <UIcon
            :name="isOutOfStock ? 'i-mdi-close-circle' : 'i-mdi-check-circle'"
            class="size-3 sm:size-3.5"
          />
          <span class="truncate">{{ isOutOfStock ? 'Sold out' : 'In stock' }}</span>
        </span>

        <UTooltip :text="added ? 'Added to cart' : hasVariants ? 'Select options' : 'Add to cart'">
          <UButton
            round
            size="sm"
            color="primary"
            variant="solid"
            :icon="added ? 'i-mdi-check' : 'i-mdi-shopping-outline'"
            :aria-label="hasVariants ? 'Select options' : 'Add to cart'"
            :disabled="isOutOfStock"
            class="transition hover:scale-105 sm:size-9 justify-center"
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
