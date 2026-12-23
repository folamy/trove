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
    { label: 'Merchants', to: '/admin/merchants', icon: 'i-mdi-storefront-outline' }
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
    <div class="min-h-dvh bg-muted/15">
      <div
        class="mx-auto flex min-h-dvh w-full max-w-7xl bg-default lg:border-x lg:border-default text-default"
      >
        <!-- Desktop Left Aside Navigation -->
        <aside
          class="sticky top-0 hidden [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden h-dvh w-72 shrink-0 overflow-y-auto border-r border-default bg-default lg:flex lg:flex-col"
        >
          <div class="flex items-center justify-between border-b border-default px-5 py-4">
            <NuxtLink to="/admin" class="flex items-center gap-2">
              <img src="/icons/light-logo.png" alt="Trove" class="h-8 w-auto dark:hidden" />
              <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-8 w-auto dark:block" />
              <UBadge
                color="primary"
                variant="solid"
                size="xs"
                label="ADMIN"
                class="font-extrabold"
              />
            </NuxtLink>
          </div>

          <nav class="scroll-thin flex-1 space-y-5 overflow-y-auto px-3 py-4">
            <div v-for="section in navSections" :key="section.title" class="space-y-1">
              <div class="px-3 pb-1 text-[11px] font-bold tracking-wider text-dimmed uppercase">
                {{ section.title }}
              </div>

              <NuxtLink
                v-for="item in section.items"
                :key="item.to"
                :to="item.to"
                class="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition"
                :class="
                  isActiveRoute(item.to)
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-default hover:bg-muted/50 hover:text-highlighted'
                "
              >
                <span class="flex items-center gap-2.5">
                  <UIcon :name="item.icon" class="size-6 shrink-0" />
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

          <div class="space-y-2 border-t border-default p-4 text-xs">
            <div class="flex items-center justify-between">
              <UBadge color="primary" variant="subtle" size="xs" class="uppercase">
                {{ statsData.currentAdminRole.replace('_', ' ') }}
              </UBadge>
              <DarkModeSwitch variant="soft" color="neutral" />
            </div>
            <div v-if="user?.email" class="truncate text-[11px] text-muted">{{ user.email }}</div>
            <UButton
              block
              size="xs"
              color="error"
              variant="soft"
              icon="i-mdi-logout"
              label="Sign Out"
              class="rounded-full font-semibold"
              :loading="signingOut"
              @click="handleSignOut"
            />
          </div>
        </aside>

        <!-- Main Column -->
        <div class="flex min-w-0 flex-1 flex-col">
          <!-- Top Bar -->
          <header
            class="sticky top-0 z-30 border-b border-default bg-default/95 backdrop-blur h-[65px] flex flex-col justify-center"
          >
            <div class="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
              <div class="flex items-center gap-2">
                <UButton
                  round
                  size="sm"
                  color="neutral"
                  variant="ghost"
                  icon="i-mdi-menu"
                  class="lg:hidden"
                  @click="mobileNavOpen = true"
                />
                <span class="text-sm font-extrabold text-highlighted">
                  Trove Operations Portal
                </span>
              </div>

              <div class="flex items-center gap-2">
                <NotificationsBell portal="seller" />
                <UButton
                  v-if="buyerUrl"
                  size="xs"
                  color="neutral"
                  variant="outline"
                  icon="i-mdi-open-in-new"
                  label="View Storefront"
                  :to="buyerUrl"
                  target="_blank"
                  class="rounded-full"
                />
              </div>
            </div>
          </header>

          <main class="flex-1">
            <slot />
          </main>
        </div>

        <!-- Mobile Drawer -->
        <USlideover v-model:open="mobileNavOpen" side="left" title="Trove Admin">
          <template #body>
            <nav class="space-y-5">
              <div v-for="section in navSections" :key="section.title" class="space-y-1">
                <div class="px-2 pb-1 text-[11px] font-bold tracking-wider text-dimmed uppercase">
                  {{ section.title }}
                </div>
                <NuxtLink
                  v-for="item in section.items"
                  :key="item.to"
                  :to="item.to"
                  class="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold"
                  :class="
                    isActiveRoute(item.to)
                      ? 'bg-primary text-white'
                      : 'text-default hover:bg-muted/50'
                  "
                  @click="mobileNavOpen = false"
                >
                  <span class="flex items-center gap-2.5">
                    <UIcon :name="item.icon" class="size-4" />
                    <span>{{ item.label }}</span>
                  </span>
                  <UBadge
                    v-if="item.badge && item.badge > 0"
                    color="warning"
                    variant="solid"
                    size="xs"
                    :label="String(item.badge)"
                  />
                </NuxtLink>
              </div>
            </nav>
          </template>
        </USlideover>

        <!-- Global Seller Inspector Slideover available across all Admin pages -->
        <AdminSellerInspectorSlideover @updated="refreshStats()" />
      </div>
    </div>
  </UApp>
</template>
