<script setup lang="ts">
const { item } = defineProps<{
  item: CartItemWithSellers
}>()

const { itemQty, increaseQty, decreaseQty, deleteItem } = useUserCart()
const { isWishlisted, toggleWishlist } = useUserWishlist()

const itemPriceByQty = computed(() => usePriceFormatter(item.price * item.qty))
const formatPrice = (price: number) => usePriceFormatter(price)
const inWishlist = computed(() => isWishlisted(item.item_id))

const itemLink = computed(() => {
  const query: Record<string, string> = {}
  if (item.selected_color) {
    query.color = item.selected_color
  }
  if (item.selected_size) {
    query.size = item.selected_size
  }

  return {
    path: `/${item.slug || item.item_id}`,
    query
  }
})

function handleMoveToWishlist() {
  if (!inWishlist.value) {
    toggleWishlist(item.item_id)
  }
  deleteItem(item.cart_key || item.item_id)
}
</script>

<template>
  <div class="flex w-full items-start gap-3.5 sm:gap-5">
    <!-- Studio Thumbnail -->
    <NuxtLink
      :to="itemLink"
      class="size-20 shrink-0 overflow-hidden rounded-2xl border border-default bg-white p-1.5 sm:size-24"
    >
      <img
        :src="item.images?.[0] || '/store/bg-1.jpg'"
        :alt="item.name"
        class="size-full object-contain transition duration-300 hover:scale-105"
      />
    </NuxtLink>

    <!-- Product Info, Variants & 44px Touch Controls -->
    <div class="flex min-w-0 flex-1 flex-col justify-between gap-3">
      <div class="flex flex-col justify-between gap-1 sm:flex-row sm:items-start sm:gap-4">
        <div class="min-w-0 space-y-1.5">
          <NuxtLink
            :to="itemLink"
            class="line-clamp-2 text-sm font-extrabold text-highlighted transition hover:text-primary sm:text-base"
          >
            {{ item.name }}
          </NuxtLink>

          <!-- Unit Price & Variant Pills -->
          <div class="flex flex-wrap items-center gap-1.5 text-xs">
            <span class="font-semibold text-muted">{{ formatPrice(item.price) }} each</span>
            <del v-if="(item.discount_percent ?? 0) > 0 && item.original_price" class="text-dimmed">
              {{ formatPrice(item.original_price) }}
            </del>

            <UBadge
              v-if="item.selected_color"
              color="neutral"
              variant="subtle"
              size="xs"
              class="rounded-full font-bold"
            >
              Color: {{ item.selected_color }}
            </UBadge>
            <UBadge
              v-if="item.selected_size"
              color="primary"
              variant="subtle"
              size="xs"
              class="rounded-full font-bold"
            >
              Size: {{ item.selected_size }}
            </UBadge>
          </div>
        </div>

        <!-- Line Total -->
        <div class="shrink-0 text-base font-extrabold text-primary sm:text-right sm:text-lg">
          {{ itemPriceByQty }}
        </div>
      </div>

      <!-- Thumb-Friendly Quantity Stepper + Save / Remove Row -->
      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div
          class="inline-flex items-center rounded-full border border-default bg-elevated/50 p-0.5"
        >
          <UButton
            size="sm"
            color="neutral"
            variant="ghost"
            icon="i-mdi-minus"
            aria-label="Decrease quantity"
            class="min-h-9 min-w-9 justify-center rounded-full"
            @click="decreaseQty(item.cart_key || item.item_id)"
          />
          <span class="min-w-8 text-center text-sm font-extrabold text-highlighted">
            {{ itemQty(item.cart_key || item.item_id) }}
          </span>
          <UButton
            size="sm"
            color="neutral"
            variant="ghost"
            icon="i-mdi-plus"
            aria-label="Increase quantity"
            class="min-h-9 min-w-9 justify-center rounded-full"
            @click="increaseQty(item.cart_key || item.item_id, item.qty_in_store)"
          />
        </div>

        <div class="flex items-center gap-1">
          <UButton
            size="sm"
            color="neutral"
            variant="ghost"
            icon="i-mdi-heart-outline"
            label="Save for later"
            class="min-h-9 rounded-full px-3 text-xs font-bold"
            @click="handleMoveToWishlist"
          />
          <UButton
            round
            size="sm"
            color="error"
            variant="ghost"
            icon="i-mdi-delete-outline"
            aria-label="Remove item"
            class="min-h-9 min-w-9 justify-center"
            @click="deleteItem(item.cart_key || item.item_id)"
          />
        </div>
      </div>
    </div>
  </div>
</template>
