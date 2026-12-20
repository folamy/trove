<script setup lang="ts">
definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

const { pageTitle, setPageTitle } = usePageTitle()

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'Add New Product',
    caption: 'Add product details, photos, variants, and inventory'
  })
})
</script>

<template>
  <div class="mx-auto max-w-5xl p-4 sm:p-6">
    <ProductsProductForm />
  </div>
</template>
