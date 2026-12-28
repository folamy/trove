<script setup lang="ts">
const route = useRoute()
const { pageTitle } = usePageTitle()
const userStore = useUserStore()
const { isLoading, userEmail } = storeToRefs(userStore)
const { logOut } = userStore

const { sellerProfile } = useSellerProfile()
const { profile } = useUserProfile()
const buyerUrl = computed(() => String(useRuntimeConfig().public.buyerUrl || '').replace(/\/$/, ''))

const mobileDrawerOpen = ref(false)

const hasRetail = computed(() => sellerProfile.value?.has_retail ?? true)
const hasRentals = computed(() => sellerProfile.value?.has_rentals ?? true)
const hasKitchen = computed(() => Boolean(sellerProfile.value?.has_kitchen))

const navLinks = computed(() => {
  const filtered = sellerAuthenticatedNavs.filter(item => {
    if (
      !hasRetail.value &&
      (item.to.startsWith('/store/products') || item.to.startsWith('/store/orders'))
    ) {
      return false
    }
    if (!hasRentals.value && item.to.startsWith('/store/rentals')) {
      return false
    }
    return true
  })

  if (hasKitchen.value) {
    filtered.splice(1, 0, {
      label: 'Kitchen Menu',
      caption: 'Dishes, modifiers & packs',
      icon: 'i-mdi-silverware-fork-knife',
      to: '/store/kitchen'
    })
    filtered.splice(2, 0, {
      label: 'Kitchen KDS',
      caption: 'Live meal prep & PINs',
      icon: 'i-mdi-pot-steam-outline',
      to: '/store/kitchen/orders'
    })
  }

  return filtered
})

const mobileQuickTabs = computed(() => {
  const tabs: { label: string; icon: string; to: string }[] = [
    { label: 'Home', icon: 'i-mdi-view-dashboard-outline', to: '/store' }
  ]

  if (hasKitchen.value) {
    tabs.push({ label: 'Live KDS', icon: 'i-mdi-pot-steam-outline', to: '/store/kitchen/orders' })
    tabs.push({ label: 'Menu', icon: 'i-mdi-silverware-fork-knife', to: '/store/kitchen' })
  } else if (hasRetail.value) {
    tabs.push({ label: 'Orders', icon: 'i-mdi-package-variant-closed', to: '/store/orders' })
    tabs.push({ label: 'Products', icon: 'i-mdi-shopping-outline', to: '/store/products' })
  } else if (hasRentals.value) {
    tabs.push({
      label: 'Bookings',
      icon: 'i-mdi-calendar-check-outline',
      to: '/store/rentals/bookings'
    })
    tabs.push({ label: 'Fleet', icon: 'i-mdi-car-key', to: '/store/rentals' })
  }

  tabs.push({ label: 'Payouts', icon: 'i-mdi-wallet-outline', to: '/store/payouts' })
  return tabs.slice(0, 4)
})

function isLinkActive(linkPath: string): boolean {
  const current = route.path.replace(/\/+$/, '') || '/'
  const target = linkPath.replace(/\/+$/, '') || '/'
  if (target === '/store') {
    return current === '/store'
  }
  if (target === '/store/kitchen') {
    return (
      current === '/store/kitchen' ||
      (current.startsWith('/store/kitchen/') && !current.startsWith('/store/kitchen/orders'))
    )
  }
  return current === target || current.startsWith(`${target}/`)
}

const avatarUrl = computed(() => sellerProfile.value?.logo_url)
const businessName = computed(() => sellerProfile.value?.business_name || 'Merchant Workspace')
const sellerEmail = computed(() => profile.value?.email || userEmail.value || '')
const storefrontLink = computed(() =>
  sellerProfile.value?.slug && buyerUrl.value
    ? `${buyerUrl.value}/stores/${sellerProfile.value.slug}`
    : null
)
</script>
<template>
  <UApp>
    <div class="min-h-dvh bg-elevated/35 pb-20 text-default lg:pb-0">
      <div class="mx-auto flex min-h-dvh w-full max-w-[1440px]">
        <!-- Desktop Floating Workspace Rail (>= 1024px) -->
        <aside class="sticky top-0 hidden h-dvh w-76 shrink-0 p-4 lg:flex lg:flex-col">
          <div
            class="flex h-full flex-col justify-between overflow-hidden rounded-3xl border border-default bg-default p-4 shadow-sm"
          >
            <div class="flex min-h-0 flex-1 flex-col gap-4">
              <!-- Store Profile Card -->
              <div class="rounded-2xl border border-default bg-elevated/50 p-3.5">
                <div class="flex items-center gap-3">
                  <UAvatar
                    :src="avatarUrl || undefined"
                    :alt="businessName"
                    size="lg"
                    class="shrink-0 ring-2 ring-primary/20"
                  />
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1">
                      <span class="truncate text-sm font-extrabold text-highlighted">
                        {{ businessName }}
                      </span>
                      <UIcon
                        v-if="sellerProfile?.is_verified"
                        name="i-mdi-check-decagram"
                        class="size-4 shrink-0 text-primary"
                      />
                    </div>
                    <div class="truncate text-[11px] text-muted">{{ sellerEmail }}</div>
                  </div>
                </div>

                <!-- Active Vertical Badges -->
                <div class="mt-3 flex flex-wrap gap-1.5">
                  <UBadge
                    v-if="hasRetail"
                    color="primary"
                    variant="subtle"
                    size="xs"
                    label="Retail"
                  />
                  <UBadge
                    v-if="hasKitchen"
                    color="warning"
                    variant="subtle"
                    size="xs"
                    label="Kitchen"
                  />
                  <UBadge
                    v-if="hasRentals"
                    color="accent"
                    variant="subtle"
                    size="xs"
                    label="Rentals"
                  />
                </div>

                <a
                  v-if="storefrontLink"
                  :href="storefrontLink"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="mt-3 flex items-center justify-between rounded-xl bg-default px-3 py-1.5 text-[11px] font-bold text-primary transition hover:bg-primary/10"
                >
                  <span>View Public Storefront</span>
                  <UIcon name="i-mdi-open-in-new" class="size-3.5" />
                </a>
              </div>

              <!-- Scrollable Nav List -->
              <nav
                class="no-scrollbar flex-1 space-y-1 overflow-y-auto pr-0.5 [scrollbar-width:none]"
              >
                <NuxtLink
                  v-for="item in navLinks"
                  :key="item.to"
                  :to="item.to"
                  active-class=""
                  exact-active-class=""
                  class="group flex min-h-11 items-center gap-3 rounded-2xl px-3.5 py-2 transition"
                  :class="
                    isLinkActive(item.to)
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-default hover:bg-muted/80'
                  "
                >
                  <UIcon
                    :name="item.icon"
                    class="size-5 shrink-0 transition"
                    :class="isLinkActive(item.to) ? 'text-white' : 'text-primary'"
                  />
                  <div class="min-w-0 flex-1">
                    <div class="truncate text-sm font-bold">{{ item.label }}</div>
                    <div
                      class="truncate text-[11px]"
                      :class="isLinkActive(item.to) ? 'text-white/85' : 'text-muted'"
                    >
                      {{ item.caption }}
                    </div>
                  </div>
                </NuxtLink>
              </nav>
            </div>

            <!-- Sign Out Button -->
            <div class="border-t border-default pt-3">
              <UButton
                block
                size="md"
                color="error"
                variant="soft"
                icon="i-mdi-logout"
                label="Sign Out"
                class="min-h-11 rounded-2xl font-bold"
                :loading="isLoading"
                @click="logOut('/login')"
              />
            </div>
          </div>
        </aside>
        <!-- Mobile Full Menu Slideover (< 1024px) -->
        <USlideover v-model:open="mobileDrawerOpen" title="Merchant Menu" side="left">
          <template #body>
            <div class="flex h-full flex-col justify-between gap-6">
              <div class="space-y-4">
                <div class="rounded-2xl border border-default bg-elevated/50 p-3.5">
                  <div class="flex items-center gap-3">
                    <UAvatar :src="avatarUrl || undefined" :alt="businessName" size="lg" />
                    <div class="min-w-0 flex-1">
                      <div class="truncate text-sm font-extrabold text-highlighted">
                        {{ businessName }}
                      </div>
                      <div class="truncate text-xs text-muted">{{ sellerEmail }}</div>
                    </div>
                  </div>
                  <div class="mt-2.5 flex flex-wrap gap-1.5">
                    <UBadge
                      v-if="hasRetail"
                      color="primary"
                      variant="subtle"
                      size="xs"
                      label="Retail"
                    />
                    <UBadge
                      v-if="hasKitchen"
                      color="warning"
                      variant="subtle"
                      size="xs"
                      label="Kitchen"
                    />
                    <UBadge
                      v-if="hasRentals"
                      color="accent"
                      variant="subtle"
                      size="xs"
                      label="Rentals"
                    />
                  </div>
                </div>

                <nav class="space-y-1.5">
                  <NuxtLink
                    v-for="item in navLinks"
                    :key="item.to"
                    :to="item.to"
                    class="flex min-h-12 items-center gap-3 rounded-2xl px-3.5 py-2.5 transition"
                    :class="
                      isLinkActive(item.to)
                        ? 'bg-primary text-white shadow-xs'
                        : 'border border-default bg-default text-default hover:bg-muted/70'
                    "
                    @click="mobileDrawerOpen = false"
                  >
                    <UIcon
                      :name="item.icon"
                      class="size-5 shrink-0"
                      :class="isLinkActive(item.to) ? 'text-white' : 'text-primary'"
                    />
                    <div class="min-w-0 flex-1">
                      <div class="truncate text-sm font-bold">{{ item.label }}</div>
                      <div
                        class="truncate text-[11px]"
                        :class="isLinkActive(item.to) ? 'text-white/85' : 'text-muted'"
                      >
                        {{ item.caption }}
                      </div>
                    </div>
                  </NuxtLink>
                </nav>
              </div>

              <UButton
                block
                size="lg"
                color="error"
                variant="soft"
                icon="i-mdi-logout"
                label="Sign Out"
                class="min-h-12 rounded-2xl font-bold"
                :loading="isLoading"
                @click="logOut('/login')"
              />
            </div>
          </template>
        </USlideover>
        <!-- Main Workspace Column -->
        <div class="flex min-w-0 flex-1 flex-col">
          <!-- Frosted Top Command Bar -->
          <header class="sticky top-0 z-30 border-b border-default bg-default/90 backdrop-blur-md">
            <div class="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
              <div class="flex min-w-0 items-center gap-3">
                <UButton
                  size="md"
                  color="neutral"
                  variant="outline"
                  icon="i-mdi-menu"
                  aria-label="Open seller menu"
                  class="min-h-10 min-w-10 justify-center rounded-xl lg:hidden"
                  @click="mobileDrawerOpen = true"
                />

                <ClientOnly>
                  <div class="min-w-0">
                    <h1 class="truncate text-base font-extrabold text-highlighted sm:text-lg">
                      {{ pageTitle.title }}
                    </h1>
                    <p v-if="pageTitle.caption" class="truncate text-xs text-muted">
                      {{ pageTitle.caption }}
                    </p>
                  </div>
                </ClientOnly>
              </div>

              <div class="flex shrink-0 items-center gap-2">
                <UButton
                  v-if="storefrontLink"
                  :href="storefrontLink"
                  target="_blank"
                  rel="noopener noreferrer"
                  size="md"
                  color="neutral"
                  variant="ghost"
                  icon="i-mdi-storefront-outline"
                  label="Storefront"
                  class="hidden min-h-10 rounded-full px-3.5 font-semibold sm:inline-flex"
                />
                <NotificationsBell portal="seller" />
                <DarkModeSwitch size="md" />
              </div>
            </div>
          </header>

          <main class="flex-1">
            <slot />
          </main>
        </div>
      </div>

      <!-- Fixed Thumb-Friendly Mobile Bottom Dock (< 1024px) -->
      <nav
        aria-label="Mobile seller quick navigation"
        class="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-default bg-default/95 backdrop-blur-md lg:hidden"
      >
        <NuxtLink
          v-for="tab in mobileQuickTabs"
          :key="tab.to"
          :to="tab.to"
          class="flex flex-col items-center justify-center gap-0.5 text-[11px] transition"
          :class="isLinkActive(tab.to) ? 'font-extrabold text-primary' : 'font-semibold text-muted'"
        >
          <UIcon :name="tab.icon" class="size-5" />
          <span>{{ tab.label }}</span>
        </NuxtLink>

        <button
          type="button"
          class="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-muted hover:text-primary"
          @click="mobileDrawerOpen = true"
        >
          <UIcon name="i-mdi-dots-grid" class="size-5" />
          <span>More</span>
        </button>
      </nav>
    </div>
  </UApp>
</template>
