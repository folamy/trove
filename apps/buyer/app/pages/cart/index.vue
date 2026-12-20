<script setup lang="ts">
const cartStore = useUserCart()
const { cartLength } = storeToRefs(cartStore)

const breadcrumbs = [
  { label: 'Home', to: '/' },
  { label: 'Cart', to: '/cart' }
]

const { status } = await useCartItems()

useSeoMeta({
  title: () => `My Cart (${cartLength.value})`,
  ogTitle: () => 'My Cart'
})

console.log(cartLength.value)
const { sellerGroups } = useGroupedCart()
</script>

<template>
  <div class="mx-auto max-w-7xl p-4 sm:p-6">
    <!-- Loading State -->
    <div v-if="status === 'pending'" class="flex min-h-[50dvh] items-center justify-center">
      <UIcon name="i-mdi-loading" class="size-12 animate-spin text-accent" />
    </div>

    <!-- Active Cart -->
    <div v-else-if="cartLength > 0" class="space-y-4">
      <div class="hidden rounded-2xl border border-default bg-default px-4 py-3 sm:block">
        <UBreadcrumb :items="breadcrumbs" />
      </div>

      <CartsCart :seller-groups="sellerGroups" />

      <ViewsSponsoredStrip
        title="Sponsored Add-Ons"
        :exclude-item-ids="cartStore.cartItems.map(i => i.item_id)"
      />

      <LazyViewsViewedItem />
    </div>

    <!-- Empty Cart -->
    <LazyCartsEmptyCart v-else />
  </div>
</template>
