<script setup lang="ts">
const route = useRoute()
const { pageTitle } = usePageTitle()
const userStore = useUserStore()
const { isLoading, userEmail } = storeToRefs(userStore)
const { logOut } = userStore

const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)

const { sellerProfile } = useSellerProfile()
const { profile } = useUserProfile()

const mobileDrawerOpen = ref(false)

const navLinks = computed(() => {
  const s = sellerProfile.value
  const hasRetail = s?.has_retail ?? true
  const hasRentals = s?.has_rentals ?? true
  const hasKitchen = Boolean(s?.has_kitchen)

  const filtered = sellerAuthenticatedNavs.filter(item => {
    if (
      !hasRetail &&
      (item.to.startsWith('/store/products') || item.to.startsWith('/store/orders'))
    ) {
      return false
    }
    if (!hasRentals && item.to.startsWith('/store/rentals')) {
      return false
    }
    return true
  })

  if (hasKitchen) {
    const kitchenLinks = [
      {
        label: 'Kitchen Menu',
        caption: 'Dishes, modifiers & packaging',
        icon: 'i-mdi-silverware-fork-knife',
        to: '/store/kitchen'
      },
      {
        label: 'Kitchen Orders',
        caption: 'Live prep & dispatch tracker',
        icon: 'i-mdi-pot-steam-outline',
        to: '/store/kitchen/orders'
      }
    ]
    // Insert right after Dashboard (/store)
    filtered.splice(1, 0, ...kitchenLinks)
  }

  return filtered
})

function isLinkActive(linkPath: string): boolean {
  const current = route.path.replace(/\/+$/, '') || '/'
  const target = linkPath.replace(/\/+$/, '') || '/'
  if (target === '/store') {
    return current === '/store'
  }
  return current === target || current.startsWith(`${target}/`)
}
const avatarUrl = computed(() => sellerProfile.value?.logo_url)
const avatarFailed = ref(false)

const businessName = computed(() => sellerProfile.value?.business_name)
const sellerEmail = computed(() => profile.value?.email)

const initials = computed(() => {
  const source = businessName.value || sellerEmail.value || 'U'
  return source
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part: string) => part.charAt(0).toUpperCase())
    .join('')
})

watch(avatarUrl, () => {
  avatarFailed.value = false
})
</script>

<template>
  <UApp>
    <div class="mx-auto flex min-h-dvh w-full max-w-7xl bg-muted/20 text-default">
      <!-- Desktop Fixed Sidebar (>= 1024px) -->
      <aside
        class="no-scrollbar sticky top-0 hidden [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden h-dvh w-72 shrink-0 overflow-y-auto border-r border-default bg-default lg:flex lg:flex-col"
      >
        <div class="sticky top-0 flex h-dvh flex-col justify-between overflow-y-auto p-4">
          <div class="space-y-4">
            <!-- Brand & Store Header -->
            <div class="flex items-center gap-3 border-b border-default pb-4">
              <UAvatar :src="avatarUrl || undefined" :alt="businessName" size="lg" />
              <div class="min-w-0 flex-1">
                <div class="truncate text-sm font-bold text-highlighted">{{ businessName }}</div>
                <div class="truncate text-xs text-muted">{{ sellerEmail }}</div>
              </div>
            </div>

            <!-- Navigation Links -->
            <nav class="space-y-1">
              <NuxtLink
                v-for="item in navLinks"
                :key="item.to"
                :to="item.to"
                class="flex items-center gap-3 rounded-xl px-3 py-1.5 transition"
                :class="
                  isLinkActive(item.to)
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-default hover:bg-muted/70'
                "
              >
                <UIcon
                  :name="item.icon"
                  class="size-5 shrink-0"
                  :class="isLinkActive(item.to) ? 'text-white' : 'text-primary'"
                />
                <div class="min-w-0 flex-1">
                  <div class="truncate text-sm font-semibold">{{ item.label }}</div>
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
            color="error"
            variant="soft"
            icon="i-mdi-logout"
            label="Sign Out"
            class="rounded-xl font-semibold"
            :loading="isLoading"
            @click="logOut('/login')"
          />
        </div>
      </aside>

      <!-- Mobile Navigation Slideover (< 1024px) -->
      <USlideover v-model:open="mobileDrawerOpen" title="Seller Center" side="left">
        <template #body>
          <div class="flex h-full flex-col justify-between gap-6">
            <div class="space-y-4">
              <div class="flex items-center gap-3 border-b border-default pb-4">
                <UAvatar
                  v-if="avatarUrl"
                  :src="avatarUrl || undefined"
                  :alt="businessName"
                  size="md"
                />
                <span v-else class="text-subtitle1 text-weight-bold">{{ initials }}</span>
                <div class="min-w-0 flex-1">
                  <div class="truncate text-sm font-bold text-highlighted">{{ businessName }}</div>
                  <div class="truncate text-xs text-muted">{{ userEmail }}</div>
                </div>
              </div>

              <nav class="space-y-1">
                <NuxtLink
                  v-for="item in navLinks"
                  :key="item.to"
                  :to="item.to"
                  class="flex items-center gap-3 rounded-xl px-3 py-2.5 transition"
                  :class="
                    isLinkActive(item.to)
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-default hover:bg-muted/70'
                  "
                  @click="mobileDrawerOpen = false"
                >
                  <UIcon
                    :name="item.icon"
                    class="size-5 shrink-0"
                    :class="isLinkActive(item.to) ? 'text-white' : 'text-primary'"
                  />
                  <div class="min-w-0 flex-1">
                    <div class="truncate text-sm font-semibold">{{ item.label }}</div>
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
              color="error"
              variant="soft"
              icon="i-mdi-logout"
              label="Sign Out"
              class="rounded-xl font-semibold"
              :loading="isLoading"
              @click="logOut('/login')"
            />
          </div>
        </template>
      </USlideover>

      <!-- Main Column -->
      <div class="flex min-w-0 flex-1 flex-col">
        <header class="sticky top-0 z-30 border-b border-default bg-default/85 backdrop-blur-md">
          <div class="flex h-15 items-center justify-between gap-3 px-4">
            <div class="flex min-w-0 items-center gap-2.5">
              <UButton
                color="neutral"
                variant="ghost"
                icon="i-mdi-menu"
                aria-label="Open seller menu"
                class="lg:hidden"
                @click="mobileDrawerOpen = true"
              />

              <ClientOnly>
                <div class="min-w-0">
                  <h1 class="truncate text-base font-bold text-highlighted">
                    {{ pageTitle.title }}
                  </h1>
                  <p v-if="pageTitle.caption" class="truncate text-xs text-muted">
                    {{ pageTitle.caption }}
                  </p>
                </div>
              </ClientOnly>
            </div>

            <div class="flex shrink-0 items-center gap-1.5">
              <NotificationsBell portal="seller" />
              <DarkModeSwitch />
              <!-- <UColorModeSelect
                variant="ghost"
                color="neutral"
                :ui="{
                  content: 'min-w-fit ring-0',
                  item: 'cursor-pointer',
                  base: 'size-9 p-0 flex items-center justify-center rounded-full cursor-pointer',
                  leading: 'static inset-auto p-0 flex items-center justify-center',
                  trailing: 'hidden',
                  value: 'hidden'
                }"
              /> -->
            </div>
          </div>
        </header>

        <main class="flex-1">
          <slot />
        </main>
      </div>
    </div>
  </UApp>
</template>
