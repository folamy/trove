<script setup lang="ts">
const route = useRoute()
const {
  riderProfile,
  isVerified,
  isOnline,
  isTogglingShift,
  toggleOnlineShift,
  pushGpsCoordinates
} = useRiderProfile()

const navTabs = [
  { label: 'Radar', to: '/', icon: 'i-mdi-radar' },
  { label: 'Active Trip', to: '/trip', icon: 'i-mdi-navigation-variant-outline' },
  { label: 'Earnings', to: '/earnings', icon: 'i-mdi-wallet-outline' },
  { label: 'Profile', to: '/profile', icon: 'i-mdi-account-badge-outline' }
]

function isTabActive(to: string) {
  if (to === '/') {
    return route.path === '/'
  }
  return route.path === to || route.path.startsWith(`${to}/`)
}

// Lightweight background GPS telemetry while Online
let geoWatchId: number | null = null
let lastPushTs = 0

watch(
  isOnline,
  online => {
    if (!import.meta.client || !('geolocation' in navigator)) {
      return
    }
    if (online && geoWatchId === null) {
      geoWatchId = navigator.geolocation.watchPosition(
        pos => {
          const now = Date.now()
          if (now - lastPushTs >= 12_000) {
            lastPushTs = now
            pushGpsCoordinates(pos.coords.latitude, pos.coords.longitude, pos.coords.heading)
          }
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 10_000 }
      )
    } else if (!online && geoWatchId !== null) {
      navigator.geolocation.clearWatch(geoWatchId)
      geoWatchId = null
    }
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  if (geoWatchId !== null && import.meta.client && 'geolocation' in navigator) {
    navigator.geolocation.clearWatch(geoWatchId)
  }
})
</script>

<template>
  <UApp>
    <NetworkStatusBanner />

    <div class="flex min-h-dvh flex-col bg-default pb-22 text-default">
      <!-- Top Shift & Status Header -->
      <header class="sticky top-0 z-40 border-b border-default bg-default/95 backdrop-blur-xl">
        <div class="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4">
          <NuxtLink to="/" class="flex items-center gap-2.5">
            <span
              class="grid size-10 place-items-center rounded-2xl bg-primary text-white shadow-xs"
            >
              <UIcon name="i-mdi-moped-outline" class="size-5.5" />
            </span>
            <div>
              <div class="text-sm font-extrabold tracking-tight text-highlighted">Trove Riders</div>
              <div class="text-[11px] font-semibold text-muted">
                {{ riderProfile?.city || 'Nigeria' }}
                <template v-if="riderProfile?.plate_number">
                  • {{ riderProfile.plate_number }}
                </template>
              </div>
            </div>
          </NuxtLink>

          <div class="flex items-center gap-2">
            <!-- Live Online / Offline Shift Switch -->
            <div
              v-if="riderProfile"
              class="flex min-h-10 items-center gap-2 rounded-full border px-3.5 transition"
              :class="
                isOnline
                  ? 'border-success/40 bg-success/10 text-success'
                  : 'border-default bg-elevated/50 text-muted'
              "
            >
              <span
                class="size-2 rounded-full"
                :class="isOnline ? 'animate-pulse bg-success' : 'bg-dimmed'"
              />
              <span class="text-xs font-extrabold">
                {{ isOnline ? 'Online' : isVerified ? 'Offline' : 'KYC Pending' }}
              </span>
              <USwitch
                v-if="isVerified"
                :model-value="isOnline"
                color="success"
                size="sm"
                :disabled="isTogglingShift"
                @update:model-value="toggleOnlineShift"
              />
            </div>

            <DarkModeSwitch />
          </div>
        </div>
      </header>

      <!-- Main Mobile Workspace -->
      <main class="mx-auto w-full max-w-3xl flex-1 px-4 py-4 sm:py-6">
        <slot />
      </main>

      <!-- Fixed 4-Tab Rider Bottom Navigation Dock -->
      <nav
        aria-label="Rider navigation"
        class="fixed inset-x-0 bottom-0 z-40 grid h-18 grid-cols-4 border-t border-default bg-default/95 backdrop-blur-md"
      >
        <NuxtLink
          v-for="tab in navTabs"
          :key="tab.to"
          :to="tab.to"
          active-class=""
          exact-active-class=""
          class="flex flex-col items-center justify-center gap-1 text-xs transition"
          :class="isTabActive(tab.to) ? 'font-extrabold text-primary' : 'font-semibold text-muted'"
        >
          <UIcon :name="tab.icon" class="size-6" />
          <span>{{ tab.label }}</span>
        </NuxtLink>
      </nav>
    </div>
  </UApp>
</template>
