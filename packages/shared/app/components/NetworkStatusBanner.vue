<script setup lang="ts">
const { isOnline, lastErrorMessage, retrying, showBanner, retryConnection } = useNetworkStatus()
</script>

<template>
  <ClientOnly>
    <div
      v-if="showBanner"
      class="fixed z-1000 inset-x-3 top-3 mx-auto max-w-2xl rounded-2xl border border-error/40 bg-slate-950/95 px-4 py-2.5 text-white shadow-xl backdrop-blur-md"
    >
      <div class="flex items-center justify-between gap-3">
        <div class="flex min-w-0 items-center gap-2.5 text-xs font-semibold">
          <span class="grid size-8 shrink-0 place-items-center rounded-xl bg-error/20 text-error">
            <svg class="size-4.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path
                d="M19.35 10.04A7.49 7.49 0 0 0 12 4c-1.48 0-2.85.43-4.01 1.17l1.46 1.46A5.5 5.5 0 0 1 17.5 11v.5h1.5a3 3 0 0 1 2.75 1.82l1.48 1.48A4.99 4.99 0 0 0 19.35 10.04M3 5.27l2.75 2.74A6 6 0 0 0 6 20h11.73l2 2 1.27-1.27L4.27 4L3 5.27M7.73 10l8 8H6a4 4 0 0 1-.36-7.98l2.09-.02Z"
              />
            </svg>
          </span>
          <span class="leading-snug text-slate-100">
            {{
              !isOnline
                ? 'You are offline — showing cached view. Reconnect to sync live data.'
                : lastErrorMessage || 'Connection interrupted.'
            }}
          </span>
        </div>

        <button
          type="button"
          :disabled="retrying"
          class="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-error px-4 text-xs font-extrabold text-white transition hover:opacity-90 disabled:opacity-60"
          @click="retryConnection"
        >
          <svg
            class="size-4"
            :class="{ 'animate-spin': retrying }"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              d="M17.65 6.35A7.96 7.96 0 0 0 12 4a8 8 0 0 0-8 8a8 8 0 0 0 8 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18a6 6 0 0 1-6-6a6 6 0 0 1 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35Z"
            />
          </svg>
          <span>{{ retrying ? 'Retrying...' : 'Retry' }}</span>
        </button>
      </div>
    </div>
  </ClientOnly>
</template>
