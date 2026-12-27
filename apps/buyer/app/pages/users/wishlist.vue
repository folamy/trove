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
  <div class="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl">
          My Wishlist
        </h1>
        <p class="mt-0.5 text-xs text-muted sm:text-sm">
          {{ items.length }} {{ items.length === 1 ? 'saved item' : 'saved items' }} ready whenever
          you are
        </p>
      </div>

      <UButton
        to="/shop"
        size="md"
        color="primary"
        variant="soft"
        icon="i-mdi-shopping-outline"
        label="Explore Catalog"
        class="min-h-10 rounded-full px-5 font-bold"
      />
    </div>

    <div
      v-if="status === 'pending'"
      class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4"
    >
      <USkeleton v-for="n in 4" :key="n" class="h-76 rounded-3xl" />
    </div>

    <div
      v-else-if="items.length === 0"
      class="flex flex-col items-center justify-center gap-3 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-2xs"
    >
      <span class="grid size-16 place-items-center rounded-3xl bg-error/10 text-error">
        <UIcon name="i-mdi-heart-outline" class="size-8" />
      </span>
      <h3 class="text-lg font-extrabold text-highlighted">Your wishlist is empty</h3>
      <p class="max-w-sm text-xs text-muted sm:text-sm">
        Tap the heart icon on any product across Trove to save it here for later.
      </p>
      <UButton
        color="primary"
        variant="solid"
        size="lg"
        label="Explore Products"
        to="/retail"
        class="mt-2 min-h-11 rounded-full px-6 font-extrabold"
      />
    </div>

    <div v-else class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
      <ViewsItemCard v-for="item in items" :key="item.item_id" :item="item" />
    </div>
  </div>
</template>
