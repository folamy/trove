<script setup lang="ts">
const route = useRoute()
const { pageTitle } = usePageTitle()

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

  if (target === '/store' || target === '/') {
    return current === target
  }
  return current === target || current.startsWith(`${target}/`)
}
</script>

<template>
  <UApp>
    <PwaInstallBanner app-name="Trove e-Market" />
    <div class="mx-auto flex min-h-dvh w-full max-w-7xl bg-muted/20 text-default">
      <!-- Desktop Fixed Sidebar (>= 1024px) -->
      <aside class="hidden w-72 shrink-0 border-r border-default bg-default lg:flex lg:flex-col">
        <div class="sticky top-0 h-dvh overflow-y-auto">
          <HeadersUsersLeftDrawer />
        </div>
      </aside>

      <!-- Mobile Navigation Slideover (< 1024px) -->
      <USlideover v-model:open="mobileDrawerOpen" title="My Account" side="left">
        <template #body>
          <HeadersUsersLeftDrawer @navigate="mobileDrawerOpen = false" />
        </template>
      </USlideover>

      <!-- Main Column: Sticky Header + Page Slot -->
      <div class="flex min-w-0 flex-1 flex-col">
        <header class="sticky top-0 z-30 border-b border-default bg-default/85 backdrop-blur-md">
          <div class="flex h-15 items-center justify-between gap-3 px-4">
            <div class="flex min-w-0 items-center gap-2.5">
              <UButton
                color="neutral"
                variant="ghost"
                icon="i-mdi-menu"
                aria-label="Open account menu"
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

            <!-- Right Quick Actions -->
            <div class="flex shrink-0 items-center gap-1.5">
              <UButton
                to="/retail"
                color="neutral"
                variant="ghost"
                icon="i-mdi-storefront-outline"
                aria-label="Back to Store"
              >
                <span class="hidden sm:inline">Back to Store</span>
              </UButton>
              <!-- Notification Bell -->
              <NotificationsBell portal="buyer" />

              <DarkModeSwitch color="neutral" variant="ghost" />
            </div>
          </div>

          <!-- Mobile Horizontal Account Nav Strip (< 1024px) -->
          <nav
            aria-label="Account sections"
            class="flex items-center overflow-x-auto border-t border-default bg-default px-2 h-[50px]! lg:hidden"
          >
            <NuxtLink
              v-for="item in buyerAuthenticatedNavs"
              :key="item.to"
              :to="item.to"
              class="flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-.5 text-xs font-semibold transition h-full!"
              :class="
                isLinkActive(item.to)
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted hover:text-highlighted'
              "
              @click="mobileDrawerOpen = false"
            >
              <UIcon :name="normalizeIcon(item.icon)" class="size-4" />
              <span>{{ item.label }}</span>
            </NuxtLink>
          </nav>
        </header>

        <!-- Main Page Content -->
        <main class="flex-1">
          <slot />
        </main>
      </div>
    </div>
  </UApp>
</template>
