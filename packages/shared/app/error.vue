<script setup lang="ts">
import type { NuxtError } from '#app'

const { error } = defineProps<{
  error: NuxtError
}>()

const router = useRouter()

const isNotFound = computed(() => Number(error?.statusCode) === 404)

const heading = computed(() =>
  isNotFound.value ? 'Page or Product Not Found' : 'Something Went Wrong'
)

const description = computed(() =>
  isNotFound.value
    ? 'The link you followed may be broken, expired, or the listing may have been removed.'
    : error?.statusMessage ||
      error?.message ||
      'An unexpected error occurred while loading this page.'
)

function handleGoHome() {
  clearError({ redirect: '/' })
}

function handleGoBack() {
  if (import.meta.client) {
    const hasInAppBack = typeof router.options.history.state.back === 'string'
    const hasSameOriginReferrer =
      Boolean(document.referrer) &&
      new URL(document.referrer).origin === globalThis.window.location.origin

    if (hasInAppBack || (globalThis.window.history.length > 1 && hasSameOriginReferrer)) {
      globalThis.window.history.back()
      return
    }
  }

  clearError({ redirect: '/' })
}

function handleRetry() {
  reloadNuxtApp({ force: true })
}

useSeoMeta({
  title: () => `${error?.statusCode || 500} — ${heading.value}`
})
</script>

<template>
  <UApp>
    <main class="flex min-h-dvh items-center justify-center bg-default p-4">
      <div
        class="w-full max-w-md space-y-5 rounded-3xl border border-default bg-default p-6 text-center shadow-lg sm:p-8"
      >
        <div
          class="mx-auto grid size-16 place-items-center rounded-2xl"
          :class="isNotFound ? 'bg-warning/15 text-warning' : 'bg-error/15 text-error'"
        >
          <UIcon
            :name="isNotFound ? 'i-mdi-compass-off-outline' : 'i-mdi-alert-circle-outline'"
            class="size-8"
          />
        </div>

        <div class="space-y-1.5">
          <UBadge
            :color="isNotFound ? 'warning' : 'error'"
            variant="subtle"
            size="xs"
            class="font-mono font-bold"
          >
            ERROR {{ error?.statusCode || 500 }}
          </UBadge>
          <h1 class="text-2xl font-extrabold tracking-tight text-highlighted">
            {{ heading }}
          </h1>
          <p class="text-xs leading-relaxed text-muted sm:text-sm">
            {{ description }}
          </p>
        </div>

        <div class="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <UButton
            size="md"
            color="primary"
            variant="solid"
            icon="i-mdi-home-outline"
            label="Back to Home"
            class="rounded-full px-5 font-bold"
            @click="handleGoHome"
          />

          <UButton
            v-if="isNotFound"
            size="md"
            color="neutral"
            variant="outline"
            icon="i-mdi-arrow-left"
            label="Go Back"
            class="rounded-full px-5 font-semibold"
            @click="handleGoBack"
          />

          <UButton
            v-else
            size="md"
            color="neutral"
            variant="outline"
            icon="i-mdi-refresh"
            label="Try Again"
            class="rounded-full px-5 font-semibold"
            @click="handleRetry"
          />
        </div>
      </div>
    </main>
  </UApp>
</template>
