<script setup lang="ts">
definePageMeta({
  layout: 'account',
  middleware: ['auth', 'reset-page-title']
})

const { pageTitle, setPageTitle } = usePageTitle()
const { data: items, status } = await useWishlistItems()

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'My Wishlist',
    caption: `Products you've saved to buy later (${items.value.length} ${items.value.length === 1 ? 'saved item' : 'saved items'})`
  })
})
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
    <div>
      <h1 class="text-xl font-bold text-highlighted sm:text-2xl">My Wishlist</h1>
      <p class="mt-0.5 text-xs text-muted">
        {{ items.length }} {{ items.length === 1 ? 'saved item' : 'saved items' }}
      </p>
    </div>

    <div
      v-if="status === 'pending'"
      class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4"
    >
      <USkeleton v-for="n in 4" :key="n" class="h-72 rounded-2xl" />
    </div>

    <div
      v-else-if="items.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-default bg-default px-4 py-16 text-center"
    >
      <UIcon name="i-mdi-heart-outline" class="size-12 text-dimmed" />
      <h3 class="text-base font-bold text-highlighted">Your wishlist is empty</h3>
      <p class="text-xs text-muted">
        Tap the heart icon on any product to save it here for later.
      </p>
      <UButton
        color="primary"
        variant="solid"
        label="Explore Products"
        to="/retail"
        class="mt-2 rounded-full px-5 font-semibold"
      />
    </div>

    <div v-else class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      <ViewsItemCard v-for="item in items" :key="item.item_id" :item="item" />
    </div>
  </div>
</template>
