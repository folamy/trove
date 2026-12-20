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
    title: 'Trove Support Desk',
    caption: 'Direct communication with Trove Concierge & Operations'
  })
})
</script>

<template>
  <ChatConciergePanel portal="seller" />
</template>
