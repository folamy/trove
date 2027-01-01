<script setup lang="ts">
const route = useRoute()
const router = useRouter()
const config = useRuntimeConfig()
const sellerUrl = computed(() => String(config.public.sellerUrl || '').replace(/\/$/, ''))

const { isNative, triggerHaptic } = useNativeBridge()
const { pageTitle } = usePageTitle()
const { isLoggedIn } = storeToRefs(useUserStore())
const { wishlistCount } = storeToRefs(useUserWishlist())
const { cartLength } = storeToRefs(useUserCart())
const { bagItemCount } = useKitchenBag()

const mobileMenuOpen = ref(false)
const isCheckoutRoute = computed(() =>
  ['/cart/checkout', '/kitchen/checkout'].includes(route.path.replace(/\/$/, ''))
)

const verticals = [
  {
    label: 'Retail',
    to: '/retail',
    icon: 'i-mdi-shopping-outline',
    activeClass: 'bg-primary text-white',
    textClass: 'text-primary'
  },
  {
    label: 'Kitchen',
    to: '/kitchen',
    icon: 'i-mdi-silverware-fork-knife',
    activeClass: 'bg-warning text-white',
    textClass: 'text-warning'
  },
  {
    label: 'Rentals',
    to: '/rentals',
    icon: 'i-mdi-car-key',
    activeClass: 'bg-accent text-white',
    textClass: 'text-accent'
  },
  {
    label: 'Jobs',
    to: '/jobs',
    icon: 'i-mdi-briefcase-outline',
    activeClass: 'bg-secondary text-white',
    textClass: 'text-secondary'
  }
]

const rootPaths = new Set(['/', '/retail', '/kitchen', '/rentals', '/jobs'])
const showNativeBackBtn = computed(() => {
  const clean = route.path.replace(/\/$/, '') || '/'
  return !rootPaths.has(clean)
})

function isVerticalActive(to: string) {
  return route.path === to || route.path.startsWith(`${to}/`)
}

async function handleNativeBack() {
  await triggerHaptic('light')
  if (import.meta.client && globalThis.window.history.length > 1) {
    router.back()
  } else {
    await navigateTo('/')
  }
}

const showTrustStrip = ref(true)
let trustStripTimer: ReturnType<typeof setTimeout> | null = null

onMounted(() => {
  trustStripTimer = setTimeout(() => {
    showTrustStrip.value = false
  }, 5000)
})

onBeforeUnmount(() => {
  if (trustStripTimer) {
    clearTimeout(trustStripTimer)
  }
})
</script>
<template>
  <UApp>
    <NetworkStatusBanner />
    <PwaInstallBanner v-if="!isNative" app-name="Trove e-Market" />

    <div
      class="flex min-h-dvh flex-col bg-default pb-20 text-default md:pb-0"
      :class="isNative ? 'pb-[calc(4.5rem+env(safe-area-inset-bottom))]' : ''"
    >
      <!-- Slim Brand Trust Strip (Web Only) -->
      <div
        v-if="!isNative"
        class="overflow-hidden bg-elevated/60 px-3 text-center text-xs font-semibold text-muted transition-all duration-500 ease-in-out"
        :class="
          showTrustStrip
            ? 'max-h-12 border-b border-default opacity-100'
            : 'max-h-0 border-b-0 opacity-0'
        "
      >
        <div class="flex min-h-9 items-center justify-center gap-2">
          <UIcon name="i-mdi-shield-check-outline" class="size-4 shrink-0 text-primary" />
          <span>Verified Merchants & Kitchens</span>
          <span class="text-dimmed">•</span>
          <span>6-Digit PIN Delivery Escrow</span>
        </div>
      </div>

      <!-- COMPACT NATIVE MOBILE APP TOOLBAR (Capacitor Android & iOS) -->
      <header
        v-if="isNative"
        class="sticky top-0 z-40 border-b border-default bg-default/95 pt-[env(safe-area-inset-top)] backdrop-blur-xl"
      >
        <div class="flex h-14 items-center justify-between gap-2 px-3.5">
          <div class="flex min-w-0 items-center gap-2">
            <UButton
              v-if="showNativeBackBtn"
              type="button"
              round
              size="md"
              color="neutral"
              variant="ghost"
              icon="i-mdi-arrow-left"
              aria-label="Go back"
              class="min-h-10 min-w-10 justify-center"
              @click="handleNativeBack"
            />
            <NuxtLink v-else to="/" class="inline-flex shrink-0 items-center pl-1">
              <img src="/icons/light-logo.png" alt="Trove" class="h-8 w-auto dark:hidden" />
              <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-8 w-auto dark:block" />
            </NuxtLink>

            <span
              v-if="showNativeBackBtn && pageTitle.title"
              class="truncate text-base font-extrabold text-highlighted"
            >
              {{ pageTitle.title }}
            </span>
          </div>

          <div class="flex shrink-0 items-center gap-1.5">
            <UButton
              v-if="bagItemCount > 0"
              round
              size="md"
              color="warning"
              variant="soft"
              icon="i-mdi-pot-steam-outline"
              to="/kitchen/checkout"
              aria-label="Meal Bag"
              class="relative min-h-10 min-w-10 justify-center"
            >
              <span
                class="absolute -top-1 -right-1 grid min-w-4 place-items-center rounded-full bg-warning px-1 text-[10px] font-extrabold text-white"
              >
                {{ bagItemCount }}
              </span>
            </UButton>

            <NotificationsBell portal="buyer" />

            <UButton
              round
              size="md"
              :color="isLoggedIn ? 'neutral' : 'primary'"
              :variant="isLoggedIn ? 'ghost' : 'soft'"
              icon="i-mdi-account-circle-outline"
              :to="isLoggedIn ? '/users/profile' : '/users'"
              aria-label="Account"
              class="min-h-10 min-w-10 justify-center"
            />
          </div>
        </div>
      </header>

      <!-- UNIFIED FLAGSHIP WEB HEADER (Desktop & Mobile Browser) -->
      <header
        v-else
        class="sticky top-0 z-40 border-b border-default bg-default/90 backdrop-blur-xl"
      >
        <div class="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div class="flex items-center gap-6">
            <NuxtLink to="/" class="inline-flex shrink-0 items-center">
              <img src="/icons/light-logo.png" alt="Trove" class="h-10 w-auto dark:hidden" />
              <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-10 w-auto dark:block" />
            </NuxtLink>

            <nav
              aria-label="Vertical switcher"
              class="hidden items-center gap-1.5 rounded-full border border-default bg-elevated/60 p-1.5 lg:flex"
            >
              <NuxtLink
                v-for="v in verticals"
                :key="v.to"
                :to="v.to"
                class="inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2 text-sm font-extrabold transition"
                :class="
                  isVerticalActive(v.to)
                    ? `${v.activeClass} shadow-xs`
                    : 'font-bold text-muted hover:bg-default/70 hover:text-highlighted'
                "
              >
                <UIcon :name="v.icon" class="size-4.5" />
                <span>{{ v.label }}</span>
              </NuxtLink>
            </nav>
          </div>

          <div class="flex items-center gap-2">
            <div class="hidden items-center gap-1.5 md:flex">
              <UButton
                v-if="bagItemCount > 0"
                size="lg"
                color="warning"
                variant="soft"
                icon="i-mdi-pot-steam-outline"
                to="/kitchen/checkout"
                class="min-h-11 rounded-full px-4 font-extrabold"
              >
                <span class="hidden xl:inline">Meal Bag</span>
                <template #trailing>
                  <UBadge color="warning" variant="solid" size="sm" class="font-extrabold">
                    {{ bagItemCount }}
                  </UBadge>
                </template>
              </UButton>

              <UButton
                size="lg"
                color="neutral"
                variant="ghost"
                icon="i-mdi-heart-outline"
                :to="isLoggedIn ? '/users/wishlist' : '/wishlist'"
                aria-label="Wishlist"
                class="min-h-11 rounded-full px-4 font-bold"
              >
                <span class="hidden xl:inline">Wishlist</span>
                <template v-if="wishlistCount" #trailing>
                  <UBadge color="primary" size="sm" class="font-extrabold">
                    {{ wishlistCount }}
                  </UBadge>
                </template>
              </UButton>

              <UButton
                size="lg"
                color="neutral"
                variant="ghost"
                icon="i-mdi-shopping-outline"
                to="/cart"
                aria-label="Bag"
                class="min-h-11 rounded-full px-4 font-bold"
              >
                <span class="hidden xl:inline">Bag</span>
                <template v-if="cartLength" #trailing>
                  <UBadge color="primary" size="sm" class="font-extrabold">
                    {{ cartLength }}
                  </UBadge>
                </template>
              </UButton>
            </div>

            <NotificationsBell portal="buyer" />
            <DarkModeSwitch />

            <BuyerAccountMenu v-if="isLoggedIn" />

            <UButton
              v-else
              size="lg"
              color="primary"
              variant="solid"
              to="/users"
              label="Sign in"
              class="ml-1 hidden min-h-11 rounded-full px-6 font-extrabold md:inline-flex"
            />

            <UButton
              size="lg"
              color="neutral"
              variant="outline"
              icon="i-mdi-menu"
              aria-label="Open menu"
              class="min-h-11 min-w-11 justify-center rounded-full md:hidden"
              @click="mobileMenuOpen = true"
            />
          </div>
        </div>
      </header>
      <!-- Mobile Slide-Over Menu Drawer (Web Only) -->
      <USlideover v-if="!isNative" v-model:open="mobileMenuOpen" title="Explore Trove" side="right">
        <template #body>
          <div class="flex h-full flex-col justify-between gap-6">
            <div class="space-y-5">
              <div class="grid grid-cols-2 gap-2.5">
                <NuxtLink
                  v-for="v in verticals"
                  :key="v.to"
                  :to="v.to"
                  class="flex min-h-13 items-center justify-center gap-2 rounded-2xl text-sm font-extrabold transition"
                  :class="
                    isVerticalActive(v.to)
                      ? `${v.activeClass} shadow-xs`
                      : 'border border-default bg-elevated/40 font-bold text-default'
                  "
                  @click="mobileMenuOpen = false"
                >
                  <UIcon :name="v.icon" class="size-5" />
                  <span>{{ v.label }}</span>
                </NuxtLink>
              </div>

              <nav class="flex flex-col gap-2.5 text-sm font-bold">
                <NuxtLink
                  to="/stores"
                  class="flex min-h-12 items-center rounded-2xl border border-default px-4 text-default"
                  @click="mobileMenuOpen = false"
                >
                  Verified Stores
                </NuxtLink>
                <NuxtLink
                  to="/users/orders/kitchen-orders"
                  class="flex min-h-12 items-center rounded-2xl border border-default px-4 text-default"
                  @click="mobileMenuOpen = false"
                >
                  My Kitchen Orders
                </NuxtLink>
                <NuxtLink
                  :to="isLoggedIn ? '/users/wishlist' : '/wishlist'"
                  class="flex min-h-12 items-center justify-between rounded-2xl border border-default px-4 text-default"
                  @click="mobileMenuOpen = false"
                >
                  <span>Saved Wishlist</span>
                  <UBadge v-if="wishlistCount" color="primary" size="sm">{{
                    wishlistCount
                  }}</UBadge>
                </NuxtLink>
              </nav>
            </div>

            <div class="space-y-3 border-t border-default pt-4">
              <UButton
                block
                size="lg"
                color="neutral"
                variant="outline"
                icon="i-mdi-storefront-outline"
                label="Sell or List Kitchen on Trove"
                :to="sellerUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="min-h-12 rounded-2xl font-bold"
                @click="mobileMenuOpen = false"
              />

              <UButton
                v-if="isLoggedIn"
                block
                size="lg"
                color="primary"
                variant="solid"
                icon="i-mdi-account-circle-outline"
                label="My Account Dashboard"
                to="/users"
                class="min-h-12 rounded-2xl font-extrabold"
                @click="mobileMenuOpen = false"
              />

              <UButton
                v-else
                block
                size="lg"
                color="primary"
                variant="solid"
                to="/users"
                label="Sign In / Register"
                class="min-h-12 rounded-2xl font-extrabold"
                @click="mobileMenuOpen = false"
              />
            </div>
          </div>
        </template>
      </USlideover>

      <main class="flex-1">
        <slot />
      </main>

      <AppFooter v-if="!isNative" />

      <!-- Fixed Thumb-Friendly Mobile Bottom Dock (< 768px) -->
      <nav
        v-if="!isCheckoutRoute"
        aria-label="Mobile vertical navigation"
        class="fixed inset-x-0 bottom-0 z-40 grid min-h-17 grid-cols-5 border-t border-default bg-default/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <NuxtLink
          v-for="v in verticals"
          :key="v.to"
          :to="v.to"
          class="flex flex-col items-center justify-center gap-1 text-xs transition"
          :class="
            isVerticalActive(v.to) ? `font-extrabold ${v.textClass}` : 'font-semibold text-muted'
          "
        >
          <UIcon :name="v.icon" class="size-5.5" />
          <span>{{ v.label }}</span>
        </NuxtLink>

        <NuxtLink
          to="/cart"
          class="relative flex flex-col items-center justify-center gap-1 text-xs font-semibold text-muted"
        >
          <span class="relative">
            <UIcon name="i-mdi-shopping-outline" class="size-5.5" />
            <span
              v-if="cartLength + bagItemCount > 0"
              class="absolute -top-1.5 -right-2.5 grid min-w-4.5 place-items-center rounded-full bg-primary px-1 text-[10px] font-extrabold text-white"
            >
              {{ cartLength + bagItemCount }}
            </span>
          </span>
          <span>Bag</span>
        </NuxtLink>
      </nav>
    </div>
  </UApp>
</template>
