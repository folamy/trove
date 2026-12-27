<script setup lang="ts">
const route = useRoute()
const leftDrawer = ref(false)

const openDrawer = (val: boolean) => {
  leftDrawer.value = val
}

const isRouteActive = (path: string) => {
  if (path === '/') {
    return route.path === '/'
  }
  return route.path === path || route.path.startsWith(`${path}/`)
}

const mobileExploreTabs = [
  { label: 'Home', to: '/', icon: 'i-mdi-home-variant-outline' },
  { label: 'Shop', to: '/retail', icon: 'i-mdi-shopping-outline' },
  { label: 'Kitchen', to: '/kitchen', icon: 'i-mdi-silverware-fork-knife' },
  { label: 'Rentals', to: '/rentals', icon: 'i-mdi-car-key' },
  { label: 'Jobs', to: '/jobs', icon: 'i-mdi-briefcase-outline' }
]
</script>

<template>
  <UApp>
    <NetworkStatusBanner />
    <PwaInstallBanner app-name="Trove e-Market" />

    <div class="flex min-h-dvh flex-col bg-default pb-16 text-default md:pb-0">
      <HeadersMainHeader :drawer="leftDrawer" @drawer-open="openDrawer" />

      <main class="flex-1">
        <slot />
      </main>

      <!-- Dark Super-App Ecosystem Footer -->
      <footer class="border-t border-white/10 bg-slate-950 text-slate-300">
        <div class="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div class="grid grid-cols-2 gap-8 md:grid-cols-12">
            <!-- Brand & Trust Column -->
            <div class="col-span-2 space-y-3.5 md:col-span-5">
              <NuxtLink to="/" class="inline-flex items-center gap-2.5">
                <img src="/icons/dark-logo.png" alt="Trove" class="h-9 w-auto" />
                <UBadge
                  color="primary"
                  variant="subtle"
                  size="xs"
                  label="SUPER APP"
                  class="font-extrabold tracking-wider"
                />
              </NuxtLink>

              <p class="max-w-sm text-xs leading-relaxed text-slate-400 sm:text-sm">
                Shop verified stores, order hot meals & catering, rent vehicles & stays, and
                discover local careers—protected by 6-digit PIN escrow.
              </p>

              <div class="flex flex-wrap gap-2 pt-1">
                <span
                  class="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-bold text-emerald-400"
                >
                  <UIcon name="i-mdi-shield-check-outline" class="size-3.5" />
                  <span>PIN-Protected Escrow</span>
                </span>
                <span
                  class="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-bold text-sky-400"
                >
                  <UIcon name="i-mdi-moped-outline" class="size-3.5" />
                  <span>Trove Rider Dispatch</span>
                </span>
              </div>
            </div>

            <!-- Verticals -->
            <div class="space-y-3 text-xs sm:text-sm md:col-span-2">
              <div class="font-extrabold tracking-wider text-white uppercase">Marketplace</div>
              <nav aria-label="Marketplace verticals" class="flex flex-col gap-2.5 text-slate-400">
                <NuxtLink to="/retail" class="transition hover:text-white">Retail Shop</NuxtLink>
                <NuxtLink to="/kitchen" class="transition hover:text-white">Trove Kitchen</NuxtLink>
                <NuxtLink to="/rentals" class="transition hover:text-white"
                  >Rentals & Fleet</NuxtLink
                >
                <NuxtLink to="/jobs" class="transition hover:text-white">Jobs & Careers</NuxtLink>
              </nav>
            </div>

            <!-- Discover -->
            <div class="space-y-3 text-xs sm:text-sm md:col-span-2">
              <div class="font-extrabold tracking-wider text-white uppercase">Discover</div>
              <nav aria-label="Discover links" class="flex flex-col gap-2.5 text-slate-400">
                <NuxtLink to="/stores" class="transition hover:text-white">
                  Verified Stores
                </NuxtLink>
                <NuxtLink to="/shop" class="transition hover:text-white">Featured Deals</NuxtLink>
                <NuxtLink to="/concierge" class="transition hover:text-white">
                  Trove Concierge
                </NuxtLink>
              </nav>
            </div>

            <!-- Account & Support -->
            <div class="space-y-3 text-xs sm:text-sm md:col-span-3">
              <div class="font-extrabold tracking-wider text-white uppercase">Account</div>
              <nav aria-label="Account links" class="flex flex-col gap-2.5 text-slate-400">
                <NuxtLink to="/orders" class="transition hover:text-white">Track Orders</NuxtLink>
                <NuxtLink to="/login" class="transition hover:text-white">
                  Sign In / Register
                </NuxtLink>
                <a href="mailto:support@trove.cv" class="transition hover:text-white">
                  support@trove.cv
                </a>
              </nav>
            </div>
          </div>

          <div
            class="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-400"
          >
            <span>© {{ new Date().getFullYear() }} Trove Ecosystem. All rights reserved.</span>
            <span class="font-medium text-slate-500">Built for fast, trusted local commerce</span>
          </div>
        </div>
      </footer>

      <!-- Fixed Thumb-Friendly Mobile Vertical Switcher (< 768px) -->
      <nav
        aria-label="Mobile vertical navigation"
        class="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-default bg-default/95 backdrop-blur-md md:hidden"
      >
        <NuxtLink
          v-for="tab in mobileExploreTabs"
          :key="tab.to"
          :to="tab.to"
          class="flex flex-col items-center justify-center gap-0.5 text-[11px] transition"
          :class="
            isRouteActive(tab.to) ? 'font-extrabold text-primary' : 'font-semibold text-muted'
          "
        >
          <UIcon :name="tab.icon" class="size-5" />
          <span>{{ tab.label }}</span>
        </NuxtLink>
      </nav>
    </div>
  </UApp>
</template>
