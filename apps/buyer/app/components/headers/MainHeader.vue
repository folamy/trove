<script setup lang="ts">
const route = useRoute()
const userStore = useUserStore()
const { user, profile, isLoggedIn, userEmail } = storeToRefs(userStore)
const { logOut } = userStore

const { wishlistCount } = storeToRefs(useUserWishlist())
const { cartLength } = storeToRefs(useUserCart())

const searchQuery = ref(typeof route.query.q === 'string' ? route.query.q : '')
const mobileMenuOpen = ref(false)
const mobileSearchOpen = ref(false)
const sellerUrl = computed(() => useRuntimeConfig().public.sellerUrl.replace(/\/$/, ''))

const navLinks = [
  { label: 'Retail', to: '/retail', icon: 'i-mdi-shopping-outline' },
  { label: 'Rentals', to: '/rentals', icon: 'i-mdi-car-key' },
  { label: 'Kitchen', to: '/kitchen', icon: 'i-mdi-silverware-fork-knife' },
  { label: 'Jobs', to: '/jobs', icon: 'i-mdi-briefcase-outline' },
  { label: 'Stores', to: '/stores', icon: 'i-mdi-storefront-outline' }
]

const fullName = computed(
  () =>
    profile.value?.full_name ||
    user.value?.user_metadata?.full_name ||
    user.value?.user_metadata?.name ||
    'Trove User'
)

const avatarUrl = computed(
  () =>
    (profile.value as { avatar_url?: string } | null)?.avatar_url ||
    user.value?.user_metadata?.avatar_url ||
    user.value?.user_metadata?.picture ||
    ''
)

const accountMenuItems = computed(() => [
  [
    {
      label: fullName.value,
      description: userEmail.value,
      type: 'label' as const
    }
  ],
  [
    { label: 'My Profile', icon: 'i-mdi-account-outline', to: '/users' },
    { label: 'My Orders', icon: 'i-mdi-package-variant-closed', to: '/users/orders' },
    { label: 'My Rentals', icon: 'i-mdi-car-key', to: '/rentals/bookings' },
    { label: 'Wishlist', icon: 'i-mdi-heart-outline', to: '/users/wishlist' }
  ],
  [
    {
      label: 'Sign Out',
      icon: 'i-mdi-logout',
      color: 'error' as const,
      onSelect: () => logOut('/')
    }
  ]
])

function isNavActive(path: string): boolean {
  if (path === '/retail') {
    return route.path.startsWith('/retail') || route.path.startsWith('/shop')
  }
  return route.path === path || route.path.startsWith(`${path}/`)
}

function handleSearch() {
  const q = searchQuery.value.trim()
  mobileSearchOpen.value = false
  navigateTo(q ? { path: '/shop', query: { q } } : '/shop')
}
</script>

<template>
  <header class="sticky top-0 z-40 border-b border-default bg-default/85 backdrop-blur-md">
    <div class="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4">
      <!-- Left: Brand Logo + Vertical Navigation -->
      <div class="flex items-center gap-4">
        <NuxtLink to="/" class="inline-flex shrink-0 items-center">
          <img src="/icons/light-logo.png" alt="Trove" class="h-10 w-auto dark:hidden" />
          <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-10 w-auto dark:block" />
        </NuxtLink>

        <nav aria-label="Marketplace verticals" class="hidden items-center gap-1 lg:flex">
          <UButton
            v-for="item in navLinks"
            :key="item.to"
            :to="item.to"
            :icon="item.icon"
            :label="item.label"
            :color="isNavActive(item.to) ? 'primary' : 'neutral'"
            :variant="isNavActive(item.to) ? 'soft' : 'ghost'"
            size="md"
            class="rounded-full font-semibold"
          />
        </nav>
      </div>

      <!-- Center: Desktop Search Bar -->
      <form class="hidden max-w-md flex-1 md:flex" @submit.prevent="handleSearch">
        <UInput
          v-model="searchQuery"
          icon="i-mdi-magnify"
          placeholder="Search products, brands, or categories..."
          class="w-full"
        />
      </form>

      <!-- Right: Utility Actions & Account -->
      <div class="flex items-center gap-1.5">
        <UButton
          round
          color="neutral"
          variant="ghost"
          icon="i-mdi-magnify"
          aria-label="Toggle search"
          class="md:hidden"
          @click="mobileSearchOpen = !mobileSearchOpen"
        />

        <DarkModeSwitch color="neutral" variant="ghost" class="hidden sm:inline-flex" />

        <!-- Notification Bell -->
        <NotificationsBell portal="buyer" />

        <!-- Wishlist Button with Live Badge -->
        <UChip :text="wishlistCount" :show="wishlistCount > 0" color="primary" size="2xl">
          <UButton
            round
            color="neutral"
            variant="ghost"
            icon="i-mdi-heart-outline"
            aria-label="Wishlist"
            :to="isLoggedIn ? '/users/wishlist' : '/wishlist'"
          />
        </UChip>

        <!-- Cart Button with Live Badge -->
        <UChip :text="cartLength" :show="cartLength > 0" color="primary" size="2xl">
          <UButton
            round
            color="neutral"
            variant="ghost"
            icon="i-mdi-shopping-outline"
            aria-label="Shopping cart"
            to="/cart"
          />
        </UChip>

        <!-- Auth-Aware Account Dropdown or Sign In -->
        <ClientOnly>
          <UDropdownMenu v-if="isLoggedIn" :items="accountMenuItems">
            <UButton color="neutral" variant="ghost" class="rounded-full pl-1.5 pr-2.5">
              <UAvatar :src="avatarUrl || undefined" :alt="fullName" size="xs" />
              <span class="hidden max-w-24 truncate text-xs font-semibold sm:inline">
                {{ fullName.split(' ')[0] }}
              </span>
              <UIcon name="i-mdi-chevron-down" class="size-4 text-muted" />
            </UButton>
          </UDropdownMenu>

          <UButton
            v-else
            to="/users"
            color="primary"
            variant="solid"
            label="Sign in"
            size="sm"
            class="ml-1 rounded-full px-4 font-bold"
          />
        </ClientOnly>

        <!-- Mobile Slideover Trigger -->
        <UButton
          round
          color="neutral"
          variant="ghost"
          icon="i-mdi-menu"
          aria-label="Open menu"
          class="lg:hidden"
          @click="mobileMenuOpen = true"
        />
      </div>
    </div>

    <!-- Expandable Mobile Search Bar -->
    <div v-if="mobileSearchOpen" class="border-t border-default bg-default px-4 py-2.5 md:hidden">
      <form class="flex gap-2" @submit.prevent="handleSearch">
        <UInput
          v-model="searchQuery"
          icon="i-mdi-magnify"
          placeholder="Search Trove..."
          autofocus
          class="flex-1"
        />
        <UButton type="submit" color="primary" label="Search" class="rounded-lg font-semibold" />
      </form>
    </div>

    <!-- Mobile Navigation Slideover -->
    <USlideover v-model:open="mobileMenuOpen" title="Explore Trove" side="right">
      <template #body>
        <div class="flex h-full flex-col justify-between gap-6">
          <nav class="space-y-1">
            <NuxtLink
              v-for="item in navLinks"
              :key="item.to"
              :to="item.to"
              class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition"
              :class="
                isNavActive(item.to) ? 'bg-primary text-white' : 'text-highlighted hover:bg-muted'
              "
              @click="mobileMenuOpen = false"
            >
              <UIcon
                :name="item.icon"
                class="size-5"
                :class="isNavActive(item.to) ? 'text-white' : 'text-primary'"
              />
              <span>{{ item.label }}</span>
            </NuxtLink>
            <NuxtLink
              :to="`${sellerUrl}/login?tab=signup`"
              class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition text-highlighted hover:bg-muted"
              @click="mobileMenuOpen = false"
            >
              <UIcon name="mdi-storefront-outline" class="size-5 text-primary" />
              <span>Become a Machant</span>
            </NuxtLink>
          </nav>

          <div class="flex items-center justify-between border-t border-default pt-4">
            <span class="text-xs font-medium text-muted">Appearance</span>
            <DarkModeSwitch />
          </div>
        </div>
      </template>
    </USlideover>
  </header>
</template>
