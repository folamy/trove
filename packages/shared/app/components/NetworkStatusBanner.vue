<!-- packages/shared/app/components/NetworkStatusBanner.vue -->
<script setup lang="ts">
const { isOnline, lastErrorMessage, retrying, showBanner, retryConnection } = useNetworkStatus()
</script>

<template>
  <ClientOnly>
    <div
      v-if="showBanner"
      class="fixed inset-x-0 top-0 z-50 bg-error px-4 py-2 text-white shadow-lg"
    >
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 text-xs font-semibold">
          <UIcon
            :name="isOnline ? 'i-mdi-cloud-off-outline' : 'i-mdi-wifi-off'"
            class="size-5 shrink-0"
          />
          <span>
            {{
              !isOnline
                ? 'You are offline — showing cached view. Reconnect to sync live data.'
                : lastErrorMessage || 'Connection interrupted.'
            }}
          </span>
        </div>

        <UButton
          size="xs"
          color="neutral"
          variant="solid"
          icon="i-mdi-refresh"
          label="Retry"
          :loading="retrying"
          @click="retryConnection"
        />
      </div>
    </div>
  </ClientOnly>
</template>
