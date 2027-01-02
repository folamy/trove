<script setup lang="ts">
definePageMeta({
  middleware: ['auth', 'reset-page-title'],
  layout: 'account'
})

const { pageTitle, setPageTitle } = usePageTitle()
const { status } = await useCartItems()
const { cartLength } = storeToRefs(useUserCart())
const { sellerGroups } = useGroupedCart()

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: `My Shopping Bag (${cartLength.value})`,
    caption: 'Adjust item quantities, save for later, or proceed to checkout'
  })
})
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-5 p-4 pb-28 sm:p-6 lg:pb-10">
    <div v-if="status === 'pending'" class="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div class="space-y-4 lg:col-span-8">
        <USkeleton class="h-56 rounded-3xl" />
      </div>
      <div class="lg:col-span-4">
        <USkeleton class="h-80 rounded-3xl" />
      </div>
    </div>

    <LazyCartsCart v-else-if="cartLength > 0" :seller-groups="sellerGroups" />

    <LazyCartsEmptyCart v-else />
  </div>
</template>
