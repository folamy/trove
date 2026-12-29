<script setup lang="ts">
type AdminRole = 'support_admin' | 'ops_admin' | 'super_admin'

interface AdminNavItem {
  label: string
  to: string
  icon: string
  badge?: number
}

interface AdminStatsPayload {
  currentAdminRole: AdminRole
  kpis: {
    grossPaidVolume: number
    pendingPayouts: number
    openDisputes: number
    unverifiedSellers: number
    pendingVerifications: number
  }
}

const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const route = useRoute()
const config = useRuntimeConfig()
const requestHeaders = useRequestHeaders(['cookie'])

const buyerUrl = computed(() => String(config.public.buyerUrl || '').replace(/\/$/, ''))
const mobileNavOpen = ref(false)
const signingOut = ref(false)

const { data: statsData, refresh: refreshStats } = await useAsyncData<AdminStatsPayload>(
  'admin-layout-stats',
  () => $fetch<AdminStatsPayload>('/api/admin/stats', { headers: requestHeaders }),
  {
    default: () => ({
      currentAdminRole: 'support_admin' as AdminRole,
      kpis: {
        grossPaidVolume: 0,
        pendingPayouts: 0,
        openDisputes: 0,
        unverifiedSellers: 0,
        pendingVerifications: 0
      }
    })
  }
)

provide('adminStats', statsData)
provide('refreshAdminStats', refreshStats)

const isSuperAdmin = computed(() => statsData.value.currentAdminRole === 'super_admin')

const totalActionAlerts = computed(
  () =>
    Number(statsData.value.kpis.pendingPayouts ?? 0) +
    Number(statsData.value.kpis.openDisputes ?? 0) +
    (isSuperAdmin.value ? Number(statsData.value.kpis.pendingVerifications ?? 0) : 0)
)

const navSections = computed(() => {
  const operations: AdminNavItem[] = [
    { label: 'Overview', to: '/admin', icon: 'i-mdi-view-dashboard-outline' },
    {
      label: 'Payouts',
      to: '/admin/payouts',
      icon: 'i-mdi-bank-transfer-out',
      badge: statsData.value.kpis.pendingPayouts
    },
    ...(isSuperAdmin.value
      ? [
          {
            label: 'KYC Verifications',
            to: '/admin/verifications',
            icon: 'i-mdi-check-decagram-outline',
            badge: statsData.value.kpis.pendingVerifications
          }
        ]
      : []),
    {
      label: 'Concierge Inbox',
      to: '/admin/concierge',
      icon: 'i-mdi-headset'
    },
    {
      label: 'Disputes',
      to: '/admin/disputes',
      icon: 'i-mdi-alert-circle-outline',
      badge: statsData.value.kpis.openDisputes
    }
  ]

  const marketplace: AdminNavItem[] = [
    { label: 'Retail Orders', to: '/admin/orders', icon: 'i-mdi-package-variant-closed' },
    { label: 'Rental Bookings', to: '/admin/rentals', icon: 'i-mdi-car-key' },
    { label: 'Merchants', to: '/admin/merchants', icon: 'i-mdi-storefront-outline' },
    { label: 'Riders & Fleet', to: '/admin/riders', icon: 'i-mdi-moped-outline' }
  ]

  const governance: AdminNavItem[] = [
    ...(isSuperAdmin.value
      ? [{ label: 'Admin Team', to: '/admin/team', icon: 'i-mdi-shield-account-outline' }]
      : []),
    { label: 'Settings & Audit', to: '/admin/settings', icon: 'i-mdi-cog-outline' }
  ]

  return [
    { title: 'Operations', items: operations },
    { title: 'Marketplace', items: marketplace },
    { title: 'Governance', items: governance }
  ]
})

const mobileDockTabs = computed<AdminNavItem[]>(() => [
  { label: 'Overview', to: '/admin', icon: 'i-mdi-view-dashboard-outline' },
  {
    label: 'Payouts',
    to: '/admin/payouts',
    icon: 'i-mdi-bank-transfer-out',
    badge: statsData.value.kpis.pendingPayouts
  },
  {
    label: 'Disputes',
    to: '/admin/disputes',
    icon: 'i-mdi-alert-circle-outline',
    badge: statsData.value.kpis.openDisputes
  },
  { label: 'Merchants', to: '/admin/merchants', icon: 'i-mdi-storefront-outline' }
])

function isActiveRoute(to: string) {
  return to === '/admin' ? route.path === '/admin' : route.path.startsWith(to)
}

async function handleSignOut() {
  signingOut.value = true
  try {
    await supabase.auth.signOut()
    await navigateTo('/admin/login', { replace: true })
    useCookie('trove_admin_pwd_ok').value = null
    useCookie('trove_admin_sid_client').value = null
  } finally {
    signingOut.value = false
  }
}
</script>
<template>
  <UApp>
    <div class="min-h-dvh bg-elevated/35 pb-20 text-default lg:pb-0">
      <div class="mx-auto flex min-h-dvh w-full max-w-[1440px]">
        <!-- Desktop Floating Operations Rail (>= 1024px) -->
        <aside class="sticky top-0 hidden h-dvh w-76 shrink-0 p-4 lg:flex lg:flex-col">
          <div
            class="flex h-full flex-col justify-between overflow-hidden rounded-3xl border border-default bg-default p-4 shadow-sm"
          >
            <div class="flex min-h-0 flex-1 flex-col gap-4">
              <div class="rounded-2xl bg-slate-950 p-4 text-white shadow-xs">
                <div class="flex items-center justify-between gap-2">
                  <NuxtLink to="/admin" class="flex items-center gap-2">
                    <img src="/icons/dark-logo.png" alt="Trove" class="h-8 w-auto" />
                    <UBadge
                      color="primary"
                      variant="solid"
                      size="xs"
                      label="OPS"
                      class="font-extrabold tracking-wider"
                    />
                  </NuxtLink>

                  <UBadge
                    v-if="totalActionAlerts > 0"
                    color="warning"
                    variant="solid"
                    size="xs"
                    :label="`${totalActionAlerts} pending`"
                    class="font-extrabold"
                  />
                </div>

                <div class="mt-3 flex items-center justify-between gap-2">
                  <UBadge
                    color="primary"
                    variant="subtle"
                    size="xs"
                    class="font-extrabold uppercase"
                  >
                    {{ statsData.currentAdminRole.replace('_', ' ') }}
                  </UBadge>
                </div>
                <div v-if="user?.email" class="mt-1.5 truncate text-[11px] text-slate-300">
                  {{ user.email }}
                </div>
              </div>

              <!-- Scrollable Categorized Nav -->
              <nav
                class="no-scrollbar flex-1 space-y-5 overflow-y-auto pr-0.5 [scrollbar-width:none]"
              >
                <div v-for="section in navSections" :key="section.title" class="space-y-1">
                  <div
                    class="px-3 pb-1 text-[11px] font-extrabold tracking-wider text-dimmed uppercase"
                  >
                    {{ section.title }}
                  </div>

                  <NuxtLink
                    v-for="item in section.items"
                    :key="item.to"
                    :to="item.to"
                    class="flex min-h-11 items-center justify-between rounded-2xl px-3.5 py-2 text-xs font-bold transition"
                    :class="
                      isActiveRoute(item.to)
                        ? 'bg-primary text-white shadow-xs'
                        : 'text-default hover:bg-muted/80 hover:text-highlighted'
                    "
                  >
                    <span class="flex items-center gap-3">
                      <UIcon
                        :name="item.icon"
                        class="size-5 shrink-0"
                        :class="isActiveRoute(item.to) ? 'text-white' : 'text-primary'"
                      />
                      <span>{{ item.label }}</span>
                    </span>

                    <UBadge
                      v-if="item.badge && item.badge > 0"
                      :color="isActiveRoute(item.to) ? 'neutral' : 'warning'"
                      variant="solid"
                      size="xs"
                      :label="String(item.badge)"
                      class="font-extrabold"
                    />
                  </NuxtLink>
                </div>
              </nav>
            </div>

            <!-- Bottom Sign Out -->
            <div class="border-t border-default pt-3">
              <UButton
                block
                size="md"
                color="error"
                variant="soft"
                icon="i-mdi-logout"
                label="Sign Out"
                class="min-h-11 rounded-2xl font-bold"
                :loading="signingOut"
                @click="handleSignOut"
              />
            </div>
          </div>
        </aside>
        <!-- Main Workspace Column -->
        <div class="flex min-w-0 flex-1 flex-col">
          <!-- Frosted Top Bar -->
          <header class="sticky top-0 z-30 border-b border-default bg-default/90 backdrop-blur-md">
            <div class="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
              <div class="flex min-w-0 items-center gap-3">
                <UButton
                  size="md"
                  color="neutral"
                  variant="outline"
                  icon="i-mdi-menu"
                  aria-label="Open admin navigation"
                  class="min-h-10 min-w-10 justify-center rounded-xl lg:hidden"
                  @click="mobileNavOpen = true"
                />
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <span class="truncate text-sm font-extrabold text-highlighted sm:text-base">
                      Trove Operations Portal
                    </span>
                    <UBadge
                      color="primary"
                      variant="subtle"
                      size="xs"
                      class="hidden font-bold uppercase sm:inline-flex"
                    >
                      {{ statsData.currentAdminRole.replace('_', ' ') }}
                    </UBadge>
                  </div>
                </div>
              </div>

              <div class="flex shrink-0 items-center gap-2">
                <NotificationsBell portal="seller" />
                <UButton
                  v-if="buyerUrl"
                  size="md"
                  color="neutral"
                  variant="outline"
                  icon="i-mdi-open-in-new"
                  label="Storefront"
                  :to="buyerUrl"
                  target="_blank"
                  class="hidden min-h-10 rounded-full px-4 font-bold sm:inline-flex"
                />
                <DarkModeSwitch size="md" />
              </div>
            </div>
          </header>

          <main class="flex-1">
            <slot />
          </main>
        </div>
        <!-- Mobile Full Menu Slideover (< 1024px) -->
        <USlideover v-model:open="mobileNavOpen" side="left" title="Trove Operations">
          <template #body>
            <div class="flex h-full flex-col justify-between gap-6">
              <div class="space-y-5">
                <!-- Staff Role Card -->
                <div class="rounded-2xl bg-slate-950 p-4 text-white">
                  <div class="flex items-center justify-between">
                    <UBadge
                      color="primary"
                      variant="subtle"
                      size="xs"
                      class="font-extrabold uppercase"
                    >
                      {{ statsData.currentAdminRole.replace('_', ' ') }}
                    </UBadge>
                    <UBadge
                      v-if="totalActionAlerts > 0"
                      color="warning"
                      variant="solid"
                      size="xs"
                      :label="`${totalActionAlerts} pending`"
                    />
                  </div>
                  <div v-if="user?.email" class="mt-2 truncate text-xs text-slate-300">
                    {{ user.email }}
                  </div>
                </div>

                <!-- Categorized Nav -->
                <nav class="space-y-5">
                  <div v-for="section in navSections" :key="section.title" class="space-y-1.5">
                    <div
                      class="px-2 pb-1 text-[11px] font-extrabold tracking-wider text-dimmed uppercase"
                    >
                      {{ section.title }}
                    </div>
                    <NuxtLink
                      v-for="item in section.items"
                      :key="item.to"
                      :to="item.to"
                      class="flex min-h-12 items-center justify-between rounded-2xl px-3.5 py-2.5 text-sm font-bold transition"
                      :class="
                        isActiveRoute(item.to)
                          ? 'bg-primary text-white shadow-xs'
                          : 'border border-default bg-default text-default hover:bg-muted/60'
                      "
                      @click="mobileNavOpen = false"
                    >
                      <span class="flex items-center gap-3">
                        <UIcon
                          :name="item.icon"
                          class="size-5"
                          :class="isActiveRoute(item.to) ? 'text-white' : 'text-primary'"
                        />
                        <span>{{ item.label }}</span>
                      </span>
                      <UBadge
                        v-if="item.badge && item.badge > 0"
                        :color="isActiveRoute(item.to) ? 'neutral' : 'warning'"
                        variant="solid"
                        size="xs"
                        :label="String(item.badge)"
                      />
                    </NuxtLink>
                  </div>
                </nav>
              </div>

              <div class="space-y-2.5 border-t border-default pt-4">
                <UButton
                  v-if="buyerUrl"
                  block
                  size="lg"
                  color="neutral"
                  variant="outline"
                  icon="i-mdi-open-in-new"
                  label="View Buyer Storefront"
                  :to="buyerUrl"
                  target="_blank"
                  class="min-h-12 rounded-2xl font-bold"
                />
                <UButton
                  block
                  size="lg"
                  color="error"
                  variant="soft"
                  icon="i-mdi-logout"
                  label="Sign Out"
                  class="min-h-12 rounded-2xl font-bold"
                  :loading="signingOut"
                  @click="handleSignOut"
                />
              </div>
            </div>
          </template>
        </USlideover>

        <!-- Global Seller Inspector Slideover available across all Admin pages -->
        <AdminSellerInspectorSlideover @updated="refreshStats()" />
      </div>

      <!-- Fixed Thumb-Friendly Mobile Bottom Dock (< 1024px) -->
      <nav
        aria-label="Mobile admin quick navigation"
        class="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-default bg-default/95 backdrop-blur-md lg:hidden"
      >
        <NuxtLink
          v-for="tab in mobileDockTabs"
          :key="tab.to"
          :to="tab.to"
          class="relative flex flex-col items-center justify-center gap-0.5 text-[11px] transition"
          :class="
            isActiveRoute(tab.to) ? 'font-extrabold text-primary' : 'font-semibold text-muted'
          "
        >
          <span class="relative">
            <UIcon :name="tab.icon" class="size-5" />
            <span
              v-if="tab.badge && tab.badge > 0"
              class="absolute -top-1 -right-2 grid min-w-4 place-items-center rounded-full bg-warning px-1 text-[9px] font-extrabold text-white"
            >
              {{ tab.badge }}
            </span>
          </span>
          <span class="truncate">{{ tab.label }}</span>
        </NuxtLink>

        <button
          type="button"
          class="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-muted hover:text-primary"
          @click="mobileNavOpen = true"
        >
          <UIcon name="i-mdi-dots-grid" class="size-5" />
          <span>More</span>
        </button>
      </nav>
    </div>
  </UApp>
</template>
