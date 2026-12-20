<script setup lang="ts">
definePageMeta({
  middleware: ['auth', 'reset-page-title'],
  layout: 'account'
})

const route = useRoute()
const { pageTitle, setPageTitle } = usePageTitle()

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'Trove Concierge',
    caption: 'Get verified answers about products, rentals, and active orders'
  })
})
</script>

<template>
  <ChatConciergePanel
    portal="buyer"
    :initial-subject="typeof route.query.subject === 'string' ? route.query.subject : ''"
    :initial-item-id="typeof route.query.item === 'string' ? route.query.item : ''"
    :initial-rental-id="typeof route.query.rental === 'string' ? route.query.rental : ''"
    :initial-seller-id="typeof route.query.seller === 'string' ? route.query.seller : ''"
    :initial-prompt="typeof route.query.q === 'string' ? route.query.q : ''"
  />
</template>
