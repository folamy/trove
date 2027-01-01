<script setup lang="ts">
const route = useRoute()
const router = useRouter()
const { pageTitle } = usePageTitle()
const { isNative, triggerHaptic } = useNativeBridge()

const mobileDrawerOpen = ref(false)

function normalizeIcon(icon?: string): string {
  if (!icon) {
    return 'i-mdi-circle-small'
  }
  return icon.startsWith('i-') ? icon : `i-${icon}`
}

const isLinkActive = (linkPath?: string) => {
  if (!linkPath) {
    return false
  }
  const current = route.path.replace(/\/$/, '') || '/'
  const target = linkPath.replace(/\/$/, '') || '/'

  if (
    target === '/store' ||
    target === '/' ||
    target === '/account' ||
    target === '/users/orders'
  ) {
    return current === target
  }
  return current === target || current.startsWith(`${target}/`)
}

const mobileDockItems = computed(() =>
  (buyerAuthenticatedNavs ?? []).slice(0, 4).map(item => ({
    label: item.label,
    to: item.to,
    icon: normalizeIcon(item.icon)
  }))
)

async function handleNativeBack() {
  await triggerHaptic('light')
  if (import.meta.client && globalThis.window.history.length > 1) {
    router.back()
  } else {
    await navigateTo('/')
  }
}
</script>

<template>
  <UApp>
    <NetworkStatusBanner />
    <PwaInstallBanner v-if="!isNative" app-name="Trove e-Market" />

    <div
      class="min-h-dvh bg-elevated/35 pb-20 text-default lg:pb-0"
      :class="isNative ? 'pb-[calc(4.5rem+env(safe-area-inset-bottom))]' : ''"
    >
      <div class="mx-auto flex min-h-dvh w-full max-w-[1440px]">
        <aside class="sticky top-0 hidden h-dvh w-76 shrink-0 p-4 lg:flex lg:flex-col">
          <div
            class="flex h-full flex-col overflow-hidden rounded-3xl border border-default bg-default shadow-sm"
          >
            <div class="flex-1 overflow-y-auto">
              <HeadersUsersLeftDrawer />
            </div>
          </div>
        </aside>

        <USlideover v-model:open="mobileDrawerOpen" title="My Trove Account" side="left">
          <template #body>
            <HeadersUsersLeftDrawer @navigate="mobileDrawerOpen = false" />
          </template>
        </USlideover>

        <div class="flex min-w-0 flex-1 flex-col">
          <header
            class="sticky top-0 z-30 border-b border-default bg-default/95 pt-[env(safe-area-inset-top)] backdrop-blur-md"
          >
            <div class="flex h-15 items-center justify-between gap-2 px-3.5 sm:px-6">
              <div class="flex min-w-0 items-center gap-2">
                <UButton
                  v-if="isNative"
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
                <UButton
                  v-else
                  size="md"
                  color="neutral"
                  variant="outline"
                  icon="i-mdi-menu"
                  aria-label="Open account menu"
                  class="min-h-10 min-w-10 justify-center rounded-xl lg:hidden"
                  @click="mobileDrawerOpen = true"
                />

                <ClientOnly>
                  <div class="min-w-0">
                    <h1 class="truncate text-base font-extrabold text-highlighted sm:text-lg">
                      {{ pageTitle.title }}
                    </h1>
                    <p v-if="!isNative && pageTitle.caption" class="truncate text-xs text-muted">
                      {{ pageTitle.caption }}
                    </p>
                  </div>
                </ClientOnly>
              </div>

              <div class="flex shrink-0 items-center gap-1.5">
                <UButton
                  to="/retail"
                  size="md"
                  color="primary"
                  variant="soft"
                  icon="i-mdi-storefront-outline"
                  aria-label="Explore Marketplace"
                  class="min-h-10 rounded-full px-3 font-bold"
                >
                  <span class="hidden sm:inline">Marketplace</span>
                </UButton>

                <NotificationsBell portal="buyer" />
                <DarkModeSwitch v-if="!isNative" />
              </div>
            </div>
          </header>

          <main class="flex-1">
            <slot />
          </main>
          <AppFooter v-if="!isNative" />
        </div>
      </div>

      <nav
        aria-label="Account sections"
        class="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-default bg-default/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <NuxtLink
          v-for="item in mobileDockItems"
          :key="item.to"
          :to="item.to"
          class="flex flex-col items-center justify-center gap-0.5 px-1 text-[11px] transition"
          :class="
            isLinkActive(item.to) ? 'font-extrabold text-primary' : 'font-semibold text-muted'
          "
        >
          <UIcon :name="item.icon" class="size-5" />
          <span class="max-w-full truncate">{{ item.label }}</span>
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
