<script setup lang="ts">
import type { NuxtError } from '#app'

// oxlint-disable-next-line vue/define-props-destructuring
const props = defineProps<{ error: NuxtError }>()
const retrying = ref(false)

async function handleRetry() {
  retrying.value = true
  await clearError({ redirect: useRoute().fullPath })
  retrying.value = false
}
</script>

<template>
  <UApp>
    <div class="flex min-h-dvh items-center justify-center bg-default p-4 text-default">
      <div
        class="flex w-full max-w-md flex-col items-center gap-4 rounded-2xl border border-default bg-default p-8 text-center shadow-sm"
      >
        <UIcon name="i-mdi-wifi-alert" class="size-14 text-error" />

        <h1 class="text-xl font-bold text-highlighted">
          {{ props.error?.status === 404 ? 'Page Not Found' : 'Connection Interrupted' }}
        </h1>

        <p class="text-sm leading-relaxed text-muted">
          {{
            props.error?.status === 404
              ? 'The page you are looking for does not exist.'
              : 'We could not load live data from Trove. Please check your internet connection and try again.'
          }}
        </p>

        <div class="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <UButton
            color="primary"
            variant="solid"
            icon="i-mdi-refresh"
            label="Try Again"
            class="rounded-full px-5 font-semibold"
            :loading="retrying"
            @click="handleRetry"
          />

          <UButton
            color="primary"
            variant="outline"
            label="Go Home"
            class="rounded-full px-5 font-semibold"
            @click="clearError({ redirect: '/' })"
          />
        </div>
      </div>
    </div>
  </UApp>
</template>
