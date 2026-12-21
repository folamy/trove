<script setup lang="ts">
definePageMeta({
  middleware: ['admin-auth', 'reset-page-title'],
  layout: 'admin'
})

const formatPrice = (price: number) => usePriceFormatter(price)
const requestHeaders = useRequestHeaders(['cookie'])

const {
  data: statsData,
  status,
  refresh
} = await useAsyncData(
  'admin-overview-kpis',
  () =>
    $fetch<{
      currentAdminRole: 'support_admin' | 'ops_admin' | 'super_admin'
      kpis: {
        grossPaidVolume: number
        pendingPayouts: number
        openDisputes: number
        unverifiedSellers: number
        pendingVerifications: number
      }
    }>('/api/admin/stats', { headers: requestHeaders }),
  {
    default: () => ({
      currentAdminRole: 'support_admin' as const,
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

const quickModules = computed(() => [
  {
    title: 'Payout Requests',
    description: 'Review and settle seller bank withdrawal requests',
    to: '/admin/payouts',
    icon: 'i-mdi-bank-transfer-out',
    count: statsData.value.kpis.pendingPayouts,
    badgeLabel: 'Pending'
  },
  ...(isSuperAdmin.value
    ? [
        {
          title: 'KYC Verifications',
          description: 'Screen paid merchant verification badges',
          to: '/admin/verifications',
          icon: 'i-mdi-check-decagram-outline',
          count: statsData.value.kpis.pendingVerifications,
          badgeLabel: 'Awaiting Review'
        }
      ]
    : []),
  {
    title: 'Concierge Inbox',
    description: 'Reply to buyer inquiries and ping merchants safely',
    to: '/admin/concierge',
    icon: 'i-mdi-headset',
    count: 0,
    badgeLabel: ''
  },
  {
    title: 'Order Disputes',
    description: 'Investigate and resolve buyer-seller order escalations',
    to: '/admin/disputes',
    icon: 'i-mdi-alert-circle-outline',
    count: statsData.value.kpis.openDisputes,
    badgeLabel: 'Open'
  },
  {
    title: 'Retail Orders & Escrow',
    description: 'Search orders and override stuck escrow deliveries',
    to: '/admin/orders',
    icon: 'i-mdi-package-variant-closed',
    count: 0,
    badgeLabel: ''
  },
  {
    title: 'Merchants Directory',
    description: 'Inspect balances, verify stores, or suspend accounts',
    to: '/admin/merchants',
    icon: 'i-mdi-storefront-outline',
    count: statsData.value.kpis.unverifiedSellers,
    badgeLabel: 'Unverified'
  }
])

useSeoMeta({ title: 'Overview — Trove Admin' })
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-xl font-extrabold text-highlighted sm:text-2xl">Platform Overview</h1>
        <p class="text-xs text-muted">Real-time GMV, escrow queues, and marketplace operations</p>
      </div>
      <UButton
        round
        size="sm"
        color="neutral"
        variant="outline"
        icon="i-mdi-refresh"
        :loading="status === 'pending'"
        @click="refresh()"
      />
    </div>

    <!-- Top 5 KPI Cards -->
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

    <!-- Quick Module Cards -->
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <NuxtLink
        v-for="mod in quickModules"
        :key="mod.to"
        :to="mod.to"
        class="flex flex-col justify-between gap-3 rounded-2xl border border-default bg-default p-5 transition hover:border-primary/50 hover:shadow-sm"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
            <UIcon :name="mod.icon" class="size-5" />
          </div>
          <UBadge
            v-if="mod.count > 0"
            color="warning"
            variant="subtle"
            size="xs"
            :label="`${mod.count} ${mod.badgeLabel}`"
          />
        </div>

        <div>
          <h2 class="text-sm font-bold text-highlighted">{{ mod.title }}</h2>
          <p class="mt-1 text-xs text-muted">{{ mod.description }}</p>
        </div>
      </NuxtLink>
    </div>
  </div>
</template>
