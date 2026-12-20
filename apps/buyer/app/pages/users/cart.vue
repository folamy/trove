<script setup lang="ts">
definePageMeta({
  middleware: 'auth',
  layout: 'account'
})

const { pageTitle, setPageTitle } = usePageTitle()
const { status } = await useCartItems()
const { cartLength } = storeToRefs(useUserCart())

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: `My Cart (${cartLength.value})`,
    caption: 'Adjust item quantities, remove items, clear your cart, and checkout'
  })
})
</script>

<template>
  <div class="mx-auto max-w-6xl p-4 sm:p-6">
    <div v-if="status === 'pending'" class="flex min-h-[55dvh] items-center justify-center">
      <UIcon name="i-mdi-loading" class="size-12 animate-spin text-accent" />
    </div>

    <LazyCartsCart v-else-if="cartLength > 0" />

    <LazyCartsEmptyCart v-else />
  </div>
</template>
