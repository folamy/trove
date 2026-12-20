<script setup lang="ts">
const { item } = defineProps<{
  item: CartItemWithSellers
}>()

const { itemQty, increaseQty, decreaseQty, deleteItem } = useUserCart()
const itemPriceByQty = computed(() => usePriceFormatter(item.price * item.qty))
const formatPrice = (price: number) => usePriceFormatter(price)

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
</script>

<template>
  <div class="flex w-full items-start gap-3">
    <!-- Thumbnail -->
    <NuxtLink :to="itemLink" class="shrink-0">
      <img
        :src="item.images?.[0] || '/store/bg-1.jpg'"
        :alt="item.name"
        class="size-19 rounded-xl border border-default object-cover"
      />
    </NuxtLink>

    <!-- Details, Variants & Quantity Controls -->
    <div class="min-w-0 flex-1 space-y-1.5">
      <div class="flex items-start justify-between gap-2">
        <NuxtLink
          :to="itemLink"
          class="truncate text-sm font-bold text-highlighted hover:text-primary"
        >
          {{ item.name }}
        </NuxtLink>
        <span class="shrink-0 text-sm font-bold text-primary">
          {{ itemPriceByQty }}
        </span>
      </div>

      <!-- Unit Price & Variant Badges -->
      <div class="flex flex-wrap items-center gap-1.5 text-xs">
        <span class="font-medium text-default">{{ formatPrice(item.price) }} each</span>
        <del v-if="(item.discount_percent ?? 0) > 0 && item.original_price" class="text-muted">
          {{ formatPrice(item.original_price) }}
        </del>

        <UBadge v-if="item.selected_color" color="success" variant="subtle" size="xs">
          Color: {{ item.selected_color }}
        </UBadge>
        <UBadge v-if="item.selected_size" color="primary" variant="subtle" size="xs">
          Size: {{ item.selected_size }}
        </UBadge>
      </div>

      <!-- Quantity Stepper & Delete Action -->
      <div class="flex items-center justify-between pt-1">
        <div class="flex items-center gap-2">
          <span class="text-xs text-muted">Qty:</span>
          <div class="inline-flex items-center rounded-full border border-default bg-elevated/40">
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-mdi-minus"
              class="rounded-l-full"
              @click="decreaseQty(item.cart_key || item.item_id)"
            />
            <span class="min-w-7 text-center text-xs font-bold text-highlighted">
              {{ itemQty(item.cart_key || item.item_id) }}
            </span>
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-mdi-plus"
              class="rounded-r-full"
              @click="increaseQty(item.cart_key || item.item_id, item.qty_in_store)"
            />
          </div>
        </div>

        <UButton
          round
          size="xs"
          color="error"
          variant="ghost"
          icon="i-mdi-delete-outline"
          aria-label="Remove item"
          @click="deleteItem(item.cart_key || item.item_id)"
        />
      </div>
    </div>
  </div>
</template>
