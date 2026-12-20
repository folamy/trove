<script setup lang="ts">
type AdminRole = 'support_admin' | 'ops_admin' | 'super_admin'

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

definePageMeta({
  middleware: ['admin-auth', 'reset-page-title'],
  layout: 'auth'
})

const { pageTitle, setPageTitle } = usePageTitle()
const formatPrice = (price: number) => usePriceFormatter(price)
const requestHeaders = useRequestHeaders(['cookie'])

const tab = ref<
  | 'payouts'
  | 'verifications'
  | 'disputes'
  | 'orders'
  | 'rentals'
  | 'sellers'
  | 'team'
  | 'settings'
  | 'concierge'
>('payouts')

const inspectingSellerId = ref<string | null>(null)
const inspectorOpen = ref(false)

function openSellerInspector(sellerId: string) {
  inspectingSellerId.value = sellerId
  inspectorOpen.value = true
}

const { data: statsData, refresh: refreshStats } = await useAsyncData<AdminStatsPayload>(
  'admin-stats',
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

const isSuperAdmin = computed(() => statsData.value.currentAdminRole === 'super_admin')
const canManagePayouts = computed(
  () =>
    statsData.value.currentAdminRole === 'super_admin' ||
    statsData.value.currentAdminRole === 'ops_admin'
)

const navTabs = computed(() => {
  const base: { key: typeof tab.value; label: string; icon?: string; badge?: number }[] = [
    { key: 'payouts', label: 'Payouts', badge: statsData.value.kpis.pendingPayouts },
    { key: 'disputes', label: 'Disputes', badge: statsData.value.kpis.openDisputes },
    { key: 'orders', label: 'Orders' },
    { key: 'rentals', label: 'Rentals' },
    { key: 'concierge', label: 'Concierge', icon: 'i-mdi-headset' },
    { key: 'sellers', label: 'Merchants' }
  ]

  if (isSuperAdmin.value) {
    base.splice(1, 0, {
      key: 'verifications',
      label: 'Verifications',
      badge: statsData.value.kpis.pendingVerifications
    })
    base.push({ key: 'team', label: 'Admin Team', icon: 'i-mdi-shield-account-outline' })
  }

  base.push({ key: 'settings', label: 'Settings & Audit', icon: 'i-mdi-cog-outline' })
  return base
})

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'Admin Operations Portal',
    caption: `Signed in as ${statsData.value.currentAdminRole.replace('_', ' ').toUpperCase()}`
  })
})
</script>

<template>
  <ClientOnly>
    <div class="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <!-- Top KPI Strip -->
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div class="rounded-2xl border border-default bg-default p-4">
          <div class="text-xs text-muted">Paid GMV</div>
          <div class="mt-1 text-lg font-extrabold text-success">
            {{ formatPrice(statsData.kpis.grossPaidVolume) }}
          </div>
        </div>

        <div class="rounded-2xl border border-default bg-default p-4">
          <div class="text-xs text-muted">Pending Payouts</div>
          <div class="mt-1 text-lg font-extrabold text-warning">
            {{ statsData.kpis.pendingPayouts }}
          </div>
        </div>

        <div class="rounded-2xl border border-default bg-default p-4">
          <div class="text-xs text-muted">KYC Reviews</div>
          <div class="mt-1 text-lg font-extrabold text-info">
            {{ statsData.kpis.pendingVerifications }}
          </div>
        </div>

        <div class="rounded-2xl border border-default bg-default p-4">
          <div class="text-xs text-muted">Active Disputes</div>
          <div class="mt-1 text-lg font-extrabold text-error">
            {{ statsData.kpis.openDisputes }}
          </div>
        </div>

        <div class="col-span-2 rounded-2xl border border-default bg-default p-4 lg:col-span-1">
          <div class="text-xs text-muted">Unverified Stores</div>
          <div class="mt-1 text-lg font-extrabold text-primary">
            {{ statsData.kpis.unverifiedSellers }}
          </div>
        </div>
      </div>

      <!-- Tab Switcher -->
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default pb-3">
        <div class="flex flex-wrap gap-1.5">
          <UButton
            v-for="item in navTabs"
            :key="item.key"
            size="sm"
            :color="tab === item.key ? 'primary' : 'neutral'"
            :variant="tab === item.key ? 'solid' : 'ghost'"
            :icon="item.icon"
            class="rounded-full"
            @click="tab = item.key"
          >
            <span>{{ item.label }}</span>
            <UBadge
              v-if="item.badge && item.badge > 0"
              :color="tab === item.key ? 'neutral' : 'warning'"
              variant="solid"
              size="xs"
              :label="String(item.badge)"
            />
          </UButton>
        </div>

        <UBadge color="primary" variant="subtle" size="xs" class="uppercase">
          {{ statsData.currentAdminRole.replace('_', ' ') }}
        </UBadge>
      </div>

      <!-- Active Self-Contained Tab -->
      <AdminPayoutsTab
        v-if="tab === 'payouts'"
        :can-manage-payouts="canManagePayouts"
        @inspect-seller="openSellerInspector"
        @mutated="refreshStats()"
      />

      <AdminVerificationsTab
        v-else-if="tab === 'verifications' && isSuperAdmin"
        @inspect-seller="openSellerInspector"
        @mutated="refreshStats()"
      />

      <AdminDisputesTab
        v-else-if="tab === 'disputes'"
        @inspect-seller="openSellerInspector"
        @mutated="refreshStats()"
      />

      <AdminOrdersTab
        v-else-if="tab === 'orders'"
        @inspect-seller="openSellerInspector"
        @mutated="refreshStats()"
      />

      <AdminRentalsTab
        v-else-if="tab === 'rentals'"
        @inspect-seller="openSellerInspector"
        @mutated="refreshStats()"
      />

      <AdminMerchantsTab
        v-else-if="tab === 'sellers'"
        :is-super-admin="isSuperAdmin"
        @inspect-seller="openSellerInspector"
        @mutated="refreshStats()"
      />

      <AdminTeamManager v-else-if="tab === 'team' && isSuperAdmin" @mutated="refreshStats()" />

      <AdminPlatformSettingsPanel v-else-if="tab === 'settings'" :is-super-admin="isSuperAdmin" />

      <AdminConciergeTab v-else-if="tab === 'concierge'" @mutated="refreshStats()" />
      <!-- Deep Seller Inspector Slideover -->
      <AdminSellerInspectorSlideover @updated="refreshStats()" />
    </div>
  </ClientOnly>
</template>
