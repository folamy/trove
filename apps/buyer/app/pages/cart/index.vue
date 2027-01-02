<script setup lang="ts">
const cartStore = useUserCart()
const { cartLength } = storeToRefs(cartStore)

const breadcrumbs = [
  { label: 'Retail', to: '/retail' },
  { label: 'Shopping Bag', to: '/cart' }
]

const { status } = await useCartItems()
definePageMeta({
  middleware: ['reset-page-title']
})
useSeoMeta({
  title: () => `Shopping Bag (${cartLength.value}) | Trove`,
  ogTitle: () => 'My Shopping Bag | Trove'
})

const { sellerGroups } = useGroupedCart()
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-6 px-4 py-5 pb-32 sm:px-6 lg:pb-12">
    <!-- Top Header & Continue Shopping Strip -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="space-y-1">
        <UBreadcrumb :items="breadcrumbs" />
        <h1
          class="font-display text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl"
        >
          Your Shopping Bag
          <span v-if="cartLength > 0" class="text-primary">({{ cartLength }})</span>
        </h1>
      </div>

      <UButton
        to="/shop"
        size="md"
        color="neutral"
        variant="outline"
        icon="i-mdi-arrow-left"
        label="Continue Shopping"
        class="min-h-10 rounded-full px-4 font-bold"
      />
    </div>

    <!-- Loading Skeletons -->
    <div v-if="status === 'pending'" class="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div class="space-y-4 lg:col-span-8">
        <USkeleton class="h-56 rounded-3xl" />
        <USkeleton class="h-56 rounded-3xl" />
      </div>
      <div class="lg:col-span-4">
        <USkeleton class="h-80 rounded-3xl" />
      </div>
    </div>

    <!-- Active Cart -->
    <div v-else-if="cartLength > 0" class="space-y-8">
      <CartsCart :seller-groups="sellerGroups" />

      <USeparator />

      <div class="space-y-6">
        <ViewsSponsoredStrip
          title="Complete Your Order"
          :exclude-item-ids="cartStore.cartItems.map(i => i.item_id)"
        />

        <LazyViewsViewedItem />
      </div>
    </div>

    <!-- Empty Cart -->
    <LazyCartsEmptyCart v-else />
  </div>
</template>
