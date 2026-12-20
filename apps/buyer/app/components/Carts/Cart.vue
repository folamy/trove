<script setup lang="ts">
const { sellerGroups } = useGroupedCart()

const cartStore = useUserCart()
const { cartLength, cartTotal } = storeToRefs(cartStore)
const { clearCart } = cartStore

const longCartOpen = ref(false)
const formatPrice = (price: number) => usePriceFormatter(price)
const discount = computed(() => (20 / 100) * cartTotal.value)
</script>

<template>
  <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
    <!-- Left: Cart Seller Groups (8 cols) -->
    <div class="rounded-2xl border border-default bg-default p-4 lg:col-span-8">
      <div class="flex items-center justify-between border-b border-default pb-3">
        <h2 class="text-base font-bold text-highlighted">Cart ({{ cartLength }})</h2>

        <div class="flex items-center gap-1.5">
          <UButton
            v-if="cartLength > 2"
            size="sm"
            color="secondary"
            variant="solid"
            icon="i-mdi-arrow-expand"
            label="View all"
            class="rounded-full"
            @click="longCartOpen = true"
          />
          <UButton
            round
            size="sm"
            color="error"
            variant="ghost"
            icon="i-mdi-delete-empty-outline"
            aria-label="Clear cart"
            @click="clearCart()"
          />
        </div>
      </div>

      <div class="mt-3 max-h-96 space-y-3 overflow-y-auto pr-1">
        <CartsCartSellerGroup v-for="group in sellerGroups" :key="group.sellerId" :group="group">
          <template #default="{ item }">
            <CartsCartItem :item="item" />
          </template>
        </CartsCartSellerGroup>
      </div>
    </div>

    <!-- Right: Cart Summary (4 cols) -->
    <div
      class="flex flex-col justify-between gap-5 rounded-2xl border border-default bg-default p-4 lg:sticky lg:top-20 lg:col-span-4"
    >
      <div class="space-y-4">
        <h2 class="border-b border-default pb-3 text-base font-bold text-highlighted">
          Cart Summary
        </h2>

        <div class="space-y-2.5 border-b border-default pb-4 text-sm">
          <div class="flex items-center justify-between">
            <span class="text-muted">Items Total ({{ cartLength }})</span>
            <span class="font-semibold text-highlighted">{{ formatPrice(cartTotal) }}</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-muted">20% OFF</span>
            <span class="font-semibold text-success">-{{ formatPrice(discount) }}</span>
          </div>
        </div>

        <div class="flex items-center justify-between">
          <span class="text-base font-bold text-highlighted">Subtotal</span>
          <span class="text-lg font-extrabold text-success">
            {{ formatPrice(cartTotal - discount) }}
          </span>
        </div>
      </div>

      <UButton
        block
        size="lg"
        color="primary"
        variant="solid"
        :label="`Checkout - ${formatPrice(cartTotal - discount)}`"
        to="/cart/checkout"
        class="rounded-full font-bold"
      />
    </div>

    <!-- Full Cart Modal -->
    <UModal v-model:open="longCartOpen" :title="`Cart (${cartLength})`">
      <template #body>
        <LazyCartsViewLongCart @close="longCartOpen = false" />
      </template>
    </UModal>
  </div>
</template>
