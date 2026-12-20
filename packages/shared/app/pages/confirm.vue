<script setup lang="ts">
definePageMeta({ layout: false })

const route = useRoute()
const session = useSupabaseSession()

watch(
  // @ts-ignore
  () => session.value?.user,
  async currentUser => {
    if (currentUser) {
      const target = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
      await navigateTo(target, { replace: true })
    }
  },
  { immediate: true }
)

useSeoMeta({
  title: () => 'Confirming login',
  ogTitle: () => 'Confirming login'
})
</script>

<template>
  <UApp>
    <div
      class="flex min-h-dvh flex-col items-center justify-center gap-4 bg-default p-6 text-center"
    >
      <NetworkStatusBanner />
      <UIcon name="i-mdi-loading" class="size-14 animate-spin text-primary" />
      <p class="text-base font-medium text-muted">Completing sign in...</p>
    </div>
  </UApp>
</template>
