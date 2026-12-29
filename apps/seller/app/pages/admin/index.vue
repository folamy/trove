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

const totalUrgentTasks = computed(
  () =>
    Number(statsData.value.kpis.pendingPayouts ?? 0) +
    Number(statsData.value.kpis.openDisputes ?? 0) +
    (isSuperAdmin.value ? Number(statsData.value.kpis.pendingVerifications ?? 0) : 0)
)

const quickModules = computed(() => [
  {
    title: 'Payout Requests',
    description: 'Review and settle seller bank withdrawal requests',
    to: '/admin/payouts',
    icon: 'i-mdi-bank-transfer-out',
    accent: 'bg-warning/15 text-warning',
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
          accent: 'bg-info/15 text-info',
          count: statsData.value.kpis.pendingVerifications,
          badgeLabel: 'Awaiting Review'
        },
        {
          title: 'Riders & Fleet',
          description: 'Approve Rider KYC, monitor live dispatches, and settle rider payouts',
          to: '/admin/riders',
          icon: 'i-mdi-moped-outline',
          accent: 'bg-primary/15 text-primary',
          count: 0,
          badgeLabel: ''
        }
      ]
    : []),
  {
    title: 'Concierge Inbox',
    description: 'Reply to buyer inquiries and ping merchants safely',
    to: '/admin/concierge',
    icon: 'i-mdi-headset',
    accent: 'bg-primary/15 text-primary',
    count: 0,
    badgeLabel: ''
  },
  {
    title: 'Order Disputes',
    description: 'Investigate and resolve buyer-seller order escalations',
    to: '/admin/disputes',
    icon: 'i-mdi-alert-circle-outline',
    accent: 'bg-error/15 text-error',
    count: statsData.value.kpis.openDisputes,
    badgeLabel: 'Open'
  },
  {
    title: 'Retail Orders & Escrow',
    description: 'Search orders and override stuck escrow deliveries',
    to: '/admin/orders',
    icon: 'i-mdi-package-variant-closed',
    accent: 'bg-success/15 text-success',
    count: 0,
    badgeLabel: ''
  },
  {
    title: 'Merchants Directory',
    description: 'Inspect balances, verify stores, or suspend accounts',
    to: '/admin/merchants',
    icon: 'i-mdi-storefront-outline',
    accent: 'bg-accent/15 text-accent',
    count: statsData.value.kpis.unverifiedSellers,
    badgeLabel: 'Unverified'
  }
])

useSeoMeta({ title: 'Overview — Trove Admin' })
</script>
<template>
  <div class="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
    <!-- Dark Executive GMV & Queue Command Banner -->
    <section
      class="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7"
    >
      <div class="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        <div class="space-y-1.5">
          <div class="flex flex-wrap items-center gap-2">
            <UBadge
              color="success"
              variant="subtle"
              size="sm"
              icon="i-mdi-chart-timeline-variant"
              label="LIVE PLATFORM GMV"
              class="font-extrabold"
            />
            <UBadge
              v-if="totalUrgentTasks > 0"
              color="warning"
              variant="solid"
              size="sm"
              :label="`${totalUrgentTasks} action item(s) awaiting review`"
              class="font-extrabold"
            />
          </div>

          <div class="font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            {{ formatPrice(statsData.kpis.grossPaidVolume) }}
          </div>

          <p class="text-xs text-slate-300 sm:text-sm">
            Real-time marketplace volume, escrow queues, and merchant operations
          </p>
        </div>

        <div class="flex items-center gap-2.5">
          <UButton
            size="lg"
            color="neutral"
            variant="ghost"
            icon="i-mdi-refresh"
            label="Sync Stats"
            class="min-h-11 rounded-2xl border border-white/25 bg-white/10 px-5 font-bold text-white hover:bg-white/20"
            :loading="status === 'pending'"
            @click="refresh()"
          />
        </div>
      </div>

      <!-- 4 Interactive Queue KPI Cards -->
      <div class="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
        <NuxtLink
          to="/admin/payouts"
          class="rounded-2xl border border-white/15 bg-white/5 p-3.5 transition hover:border-amber-400/60 hover:bg-white/10 sm:p-4"
        >
          <div class="flex items-center justify-between text-xs font-semibold text-amber-300">
            <span>Pending Payouts</span>
            <UIcon name="i-mdi-bank-transfer-out" class="size-4" />
          </div>
          <div class="mt-1 text-2xl font-extrabold text-amber-400">
            {{ statsData.kpis.pendingPayouts }}
          </div>
        </NuxtLink>

        <NuxtLink
          to="/admin/verifications"
          class="rounded-2xl border border-white/15 bg-white/5 p-3.5 transition hover:border-sky-400/60 hover:bg-white/10 sm:p-4"
        >
          <div class="flex items-center justify-between text-xs font-semibold text-sky-300">
            <span>KYC Reviews</span>
            <UIcon name="i-mdi-check-decagram-outline" class="size-4" />
          </div>
          <div class="mt-1 text-2xl font-extrabold text-sky-400">
            {{ statsData.kpis.pendingVerifications }}
          </div>
        </NuxtLink>

        <NuxtLink
          to="/admin/disputes"
          class="rounded-2xl border border-white/15 bg-white/5 p-3.5 transition hover:border-rose-400/60 hover:bg-white/10 sm:p-4"
        >
          <div class="flex items-center justify-between text-xs font-semibold text-rose-300">
            <span>Active Disputes</span>
            <UIcon name="i-mdi-alert-circle-outline" class="size-4" />
          </div>
          <div class="mt-1 text-2xl font-extrabold text-rose-400">
            {{ statsData.kpis.openDisputes }}
          </div>
        </NuxtLink>

        <NuxtLink
          to="/admin/merchants"
          class="rounded-2xl border border-white/15 bg-white/5 p-3.5 transition hover:border-primary/60 hover:bg-white/10 sm:p-4"
        >
          <div class="flex items-center justify-between text-xs font-semibold text-slate-300">
            <span>Unverified Stores</span>
            <UIcon name="i-mdi-storefront-outline" class="size-4" />
          </div>
          <div class="mt-1 text-2xl font-extrabold text-white">
            {{ statsData.kpis.unverifiedSellers }}
          </div>
        </NuxtLink>
      </div>
    </section>

    <!-- Operations Modules Grid -->
    <section class="space-y-3">
      <div class="flex items-center justify-between px-1">
        <h2 class="text-base font-extrabold text-highlighted sm:text-lg">Operations Workspaces</h2>
        <span class="text-xs text-muted">Tap a module to manage</span>
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <NuxtLink
          v-for="mod in quickModules"
          :key="mod.to"
          :to="mod.to"
          class="group flex flex-col justify-between gap-4 rounded-3xl border border-default bg-default p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md active:scale-[0.99]"
        >
          <div class="flex items-start justify-between gap-2">
            <div
              class="grid size-12 shrink-0 place-items-center rounded-2xl transition"
              :class="mod.accent"
            >
              <UIcon :name="mod.icon" class="size-6" />
            </div>

            <UBadge
              v-if="mod.count > 0"
              color="warning"
              variant="solid"
              size="sm"
              :label="`${mod.count} ${mod.badgeLabel}`"
              class="font-extrabold"
            />
          </div>

          <div class="space-y-1">
            <div class="flex items-center justify-between">
              <h3 class="text-base font-extrabold text-highlighted group-hover:text-primary">
                {{ mod.title }}
              </h3>
              <UIcon
                name="i-mdi-arrow-right"
                class="size-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-primary"
              />
            </div>
            <p class="text-xs leading-relaxed text-muted">{{ mod.description }}</p>
          </div>
        </NuxtLink>
      </div>
    </section>
  </div>
</template>
