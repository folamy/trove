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
      class="flex min-h-dvh flex-col items-center justify-center bg-slate-950 p-4 text-center text-white"
    >
      <NetworkStatusBanner />

      <div
        class="w-full max-w-sm space-y-5 rounded-3xl border border-white/15 bg-white/5 p-7 shadow-2xl backdrop-blur-md"
      >
        <div class="mx-auto flex justify-center">
          <img src="/icons/dark-logo.png" alt="Trove" class="h-10 w-auto" />
        </div>

        <div class="relative mx-auto grid size-16 place-items-center rounded-2xl bg-primary/15">
          <UIcon name="i-mdi-loading" class="size-9 animate-spin text-primary" />
        </div>

        <div class="space-y-1">
          <h1 class="text-lg font-extrabold tracking-tight text-white">Completing Sign In</h1>
          <p class="text-xs leading-relaxed text-slate-300">
            Verifying your credentials and preparing your Trove workspace...
          </p>
        </div>
      </div>
    </div>
  </UApp>
</template>
