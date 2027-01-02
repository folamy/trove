<script setup lang="ts">
const { sellerGroups } = useGroupedCart()

const cartStore = useUserCart()
const { cartLength, cartTotal } = storeToRefs(cartStore)
const { clearCart } = cartStore

const confirmClear = ref(false)
const formatPrice = (price: number) => usePriceFormatter(price)

function handleClearAll() {
  clearCart()
  confirmClear.value = false
}
</script>

<template>
  <div>
    <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
      <!-- LEFT COLUMN (8 cols): Full Open Store Shipment Cards -->
      <div class="space-y-4 lg:col-span-8">
        <!-- Multi-Store Status & Two-Step Clear Bar -->
        <div
          class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-default bg-elevated/40 px-4 py-3 text-xs"
        >
          <div class="flex items-center gap-2 font-bold text-highlighted">
            <UIcon name="i-mdi-storefront-outline" class="size-4 text-primary" />
            <span>
              {{ sellerGroups.length }} {{ sellerGroups.length === 1 ? 'Store' : 'Stores' }} •
              {{ cartLength }} {{ cartLength === 1 ? 'Item' : 'Items' }}
            </span>
          </div>

          <div class="flex items-center gap-2">
            <template v-if="confirmClear">
              <span class="font-bold text-error">Empty entire bag?</span>
              <UButton
                size="xs"
                color="error"
                variant="solid"
                label="Yes, Clear"
                class="min-h-8 rounded-full px-3 font-extrabold"
                @click="handleClearAll"
              />
              <UButton
                size="xs"
                color="neutral"
                variant="ghost"
                label="Cancel"
                class="min-h-8 rounded-full px-3 font-bold"
                @click="confirmClear = false"
              />
            </template>
            <UButton
              v-else
              size="xs"
              color="error"
              variant="ghost"
              icon="i-mdi-delete-sweep-outline"
              label="Clear Bag"
              class="min-h-8 rounded-full px-3 font-bold"
              @click="confirmClear = true"
            />
          </div>
        </div>

        <!-- Unbounded Store Cards (Zero trapped inner scrollbars) -->
        <div class="space-y-4">
          <CartsCartSellerGroup v-for="group in sellerGroups" :key="group.sellerId" :group="group">
            <template #default="{ item }">
              <CartsCartItem :item="item" />
            </template>
          </CartsCartSellerGroup>
        </div>
      </div>

      <!-- RIGHT COLUMN (4 cols): Sticky Order Summary & Escrow Card -->
      <aside class="lg:sticky lg:top-22 lg:col-span-4">
        <div class="space-y-5 rounded-3xl border border-default bg-default p-6 shadow-md sm:p-7">
          <div class="flex items-center justify-between border-b border-default pb-4">
            <h2 class="text-lg font-extrabold text-highlighted">Order Summary</h2>
            <UBadge color="primary" variant="subtle" size="sm" class="rounded-full font-extrabold">
              {{ cartLength }} {{ cartLength === 1 ? 'item' : 'items' }}
            </UBadge>
          </div>

          <div class="space-y-3 text-sm">
            <div class="flex items-center justify-between">
              <span class="text-muted">Items Subtotal</span>
              <span class="font-bold text-highlighted">{{ formatPrice(cartTotal) }}</span>
            </div>

            <div class="flex items-center justify-between">
              <span class="text-muted">Delivery & Trove Discount</span>
              <span class="text-xs font-bold text-primary">Calculated at checkout</span>
            </div>
          </div>

          <USeparator />

          <div class="flex items-baseline justify-between">
            <span class="text-base font-extrabold text-highlighted">Estimated Total</span>
            <span class="text-2xl font-extrabold text-primary">
              {{ formatPrice(cartTotal) }}
            </span>
          </div>

          <UButton
            block
            size="xl"
            color="primary"
            variant="solid"
            trailing-icon="i-mdi-arrow-right"
            label="Proceed to Checkout"
            to="/cart/checkout"
            class="min-h-13 rounded-full font-extrabold shadow-sm"
          />

          <!-- Escrow & Buyer Guarantee Strip -->
          <div class="space-y-2 rounded-2xl bg-elevated/40 p-3.5 text-xs text-muted">
            <div class="flex items-center gap-2">
              <UIcon name="i-mdi-shield-lock-outline" class="size-4 shrink-0 text-primary" />
              <span>6-digit PIN delivery escrow protection</span>
            </div>
            <div class="flex items-center gap-2">
              <UIcon name="i-mdi-tag-multiple-outline" class="size-4 shrink-0 text-success" />
              <span>Promo codes & discounts apply on next step</span>
            </div>
          </div>
        </div>
      </aside>
    </div>

    <!-- Fixed Mobile Bottom Checkout Dock (Positioned cleanly above the h-17 mobile nav dock) -->
    <div
      class="fixed left-2 right-2 bottom-[calc(4.95rem+env(safe-area-inset-bottom))] z-30 rounded-full border border-default bg-default/95 px-4 py-3 shadow-lg backdrop-blur-sm md:bottom-0 lg:hidden"
    >
      <div class="mx-auto flex max-w-2xl items-center justify-between gap-3">
        <div>
          <div class="text-[11px] font-semibold text-muted">
            Subtotal ({{ cartLength }} {{ cartLength === 1 ? 'item' : 'items' }})
          </div>
          <div class="text-lg font-extrabold text-primary">{{ formatPrice(cartTotal) }}</div>
        </div>

        <UButton
          size="lg"
          color="primary"
          variant="solid"
          trailing-icon="i-mdi-arrow-right"
          label="Checkout"
          to="/cart/checkout"
          class="min-h-12 rounded-full px-7 font-extrabold shadow-xs"
        />
      </div>
    </div>
  </div>
</template>
