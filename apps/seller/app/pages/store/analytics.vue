<script setup lang="ts">
definePageMeta({
  middleware: 'seller-auth',
  layout: 'auth'
})

const selectedDays = ref<AnalyticsRangeDays>(30)
const { data: analytics, status, refresh } = await useSellerAnalytics(selectedDays)

const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)

const { data: monetizationStats, refresh: refreshMonetization } = await useAsyncData(
  () => `seller-analytics-ads-fees-${uid.value ?? 'anon'}`,
  async () => {
    if (!uid.value) {
      return {
        retailRate: 5,
        rentalRate: 8,
        totalAdClicks: 0,
        totalAdSpend: 0,
        activeAdsCount: 0
      }
    }

    const [settingsRes, adsRes] = await Promise.all([
      supabase
        .from('platform_settings')
        .select('retail_commission_percent, rental_commission_percent')
        .eq('id', 1)
        .maybeSingle(),
      supabase
        .from('sponsored_ads')
        .select('status, clicks_count, total_paid, ends_at')
        .eq('seller_id', uid.value)
    ])

    const ads = adsRes.data ?? []
    const nowMs = Date.now()

    return {
      retailRate: Number(settingsRes.data?.retail_commission_percent ?? 5),
      rentalRate: Number(settingsRes.data?.rental_commission_percent ?? 8),
      totalAdClicks: ads.reduce((s, a) => s + Number(a.clicks_count ?? 0), 0),
      totalAdSpend: ads.reduce((s, a) => s + Number(a.total_paid ?? 0), 0),
      activeAdsCount: ads.filter(
        a => a.status === 'active' && new Date(a.ends_at).getTime() > nowMs
      ).length
    }
  },
  {
    default: () => ({
      retailRate: 5,
      rentalRate: 8,
      totalAdClicks: 0,
      totalAdSpend: 0,
      activeAdsCount: 0
    }),
    watch: [uid]
  }
)

const estimatedPeriodCommission = computed(() => {
  const retailFee =
    Number(analytics.value.summary.retailRevenue ?? 0) * (monetizationStats.value.retailRate / 100)
  const rentalFee =
    Number(analytics.value.summary.rentalRevenue ?? 0) * (monetizationStats.value.rentalRate / 100)
  return Math.round((retailFee + rentalFee) * 100) / 100
})

const estimatedPeriodNet = computed(() =>
  Math.max(0, Number(analytics.value.summary.totalRevenue ?? 0) - estimatedPeriodCommission.value)
)

const rangeOptions: { label: string; value: AnalyticsRangeDays }[] = [
  { label: '7D', value: 7 },
  { label: '30D', value: 30 },
  { label: '90D', value: 90 }
]

const formatPrice = (amount: number) => usePriceFormatter(amount ?? 0)

function calcDeltaPercent(current: number, previous: number): number | null {
  if (previous <= 0) {
    return current > 0 ? 100 : null
  }
  return Math.round(((current - previous) / previous) * 100)
}

const revenueDelta = computed(() =>
  calcDeltaPercent(analytics.value.summary.totalRevenue, analytics.value.summary.prevRevenue)
)

const ordersDelta = computed(() =>
  calcDeltaPercent(analytics.value.summary.totalOrders, analytics.value.summary.prevOrders)
)

const maxDailyRevenue = computed(() =>
  Math.max(1, ...analytics.value.trend.map(d => Number(d.revenue ?? 0)))
)

function formatAxisDate(dateStr: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short'
  }).format(new Date(`${dateStr}T00:00:00`))
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '')
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function exportAnalyticsCsv() {
  const data = analytics.value
  const lines: string[] = []

  lines.push(`Sales Analytics Report (Last ${selectedDays.value} Days)`)
  lines.push('Metric,Value')
  lines.push(`Total Revenue,${escapeCsvCell(data.summary.totalRevenue)}`)
  lines.push(`Retail Revenue,${escapeCsvCell(data.summary.retailRevenue)}`)
  lines.push(`Rental Revenue,${escapeCsvCell(data.summary.rentalRevenue)}`)
  lines.push(`Estimated Platform Fee,${escapeCsvCell(estimatedPeriodCommission.value)}`)
  lines.push(`Estimated Net Earnings,${escapeCsvCell(estimatedPeriodNet.value)}`)
  lines.push(`Sponsored Ad Clicks,${escapeCsvCell(monetizationStats.value.totalAdClicks)}`)
  lines.push(`Total Ad Spend,${escapeCsvCell(monetizationStats.value.totalAdSpend)}`)
  lines.push(`Retail Orders,${escapeCsvCell(data.summary.retailOrders)}`)
  lines.push(`Rental Bookings,${escapeCsvCell(data.summary.rentalBookings)}`)
  lines.push(`Previous Period Revenue,${escapeCsvCell(data.summary.prevRevenue)}`)
  lines.push(`Total Orders,${escapeCsvCell(data.summary.totalOrders)}`)
  lines.push(`Units Sold,${escapeCsvCell(data.summary.unitsSold)}`)
  lines.push(`Average Order Value,${escapeCsvCell(data.summary.avgOrderValue)}`)
  lines.push('')

  lines.push('Daily Revenue Trend')
  lines.push('Date,Revenue,Orders')
  for (const point of data.trend) {
    lines.push(
      [escapeCsvCell(point.date), escapeCsvCell(point.revenue), escapeCsvCell(point.orders)].join(
        ','
      )
    )
  }
  lines.push('')

  lines.push('Top-Selling Products')
  lines.push('Rank,Product Name,Units Sold,Revenue')
  data.topProducts.forEach((prod, idx) => {
    lines.push(
      [
        idx + 1,
        escapeCsvCell(prod.name),
        escapeCsvCell(prod.unitsSold),
        escapeCsvCell(prod.revenue)
      ].join(',')
    )
  })
  lines.push('')

  lines.push('Sales by Region')
  lines.push('Region,Orders,Units Sold,Revenue')
  for (const row of data.states) {
    lines.push(
      [
        escapeCsvCell(row.state),
        escapeCsvCell(row.orders),
        escapeCsvCell(row.units),
        escapeCsvCell(row.revenue)
      ].join(',')
    )
  }

  const csvContent = `\uFEFF${lines.join('\n')}`
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)

  const today = new Date().toISOString().slice(0, 10)
  const link = document.createElement('a')
  link.href = url
  link.download = `trove-sales-report-${selectedDays.value}d-${today}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

async function refreshFn() {
  await Promise.all([refresh(), refreshMonetization()])
}
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <!-- Header & Range Controls -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-bold text-highlighted sm:text-2xl">Sales Analytics</h1>
        <p class="text-xs text-muted">
          Revenue performance, top-selling products, and regional demand
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <ClientOnly>
          <div class="inline-flex rounded-full border border-default bg-elevated/40 p-1">
            <UButton
              v-for="opt in rangeOptions"
              :key="opt.value"
              size="xs"
              :color="selectedDays === opt.value ? 'primary' : 'neutral'"
              :variant="selectedDays === opt.value ? 'solid' : 'ghost'"
              class="rounded-full px-3 font-bold"
              @click="selectedDays = opt.value"
            >
              {{ opt.label }}
            </UButton>
          </div>

          <UButton
            size="sm"
            color="primary"
            variant="outline"
            icon="i-mdi-download"
            label="Export CSV"
            class="rounded-full px-3.5"
            :disabled="status === 'pending' || analytics.summary.totalOrders === 0"
            @click="exportAnalyticsCsv"
          />

          <UButton
            round
            size="sm"
            color="primary"
            variant="outline"
            icon="i-mdi-refresh"
            aria-label="Refresh analytics"
            :loading="status === 'pending'"
            @click="refreshFn"
          />
        </ClientOnly>
      </div>
    </div>

    <!-- Combined vs Retail vs Rentals Strip -->
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">Combined Revenue</div>
        <div class="mt-1 text-xl font-extrabold text-primary">
          {{ formatPrice(Number(analytics?.summary.totalRevenue ?? 0)) }}
        </div>
      </div>

      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">
          Retail Sales ({{ analytics?.summary.retailOrders ?? 0 }} orders)
        </div>
        <div class="mt-1 text-xl font-bold text-highlighted">
          {{ formatPrice(Number(analytics?.summary.retailRevenue ?? 0)) }}
        </div>
      </div>

      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">
          Paid Rentals ({{ analytics?.summary.rentalBookings ?? 0 }} bookings)
        </div>
        <div class="mt-1 text-xl font-bold text-success">
          {{ formatPrice(Number(analytics?.summary.rentalRevenue ?? 0)) }}
        </div>
      </div>
    </div>

    <!-- Net Earnings & Sponsored Ads Performance Strip -->
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div class="rounded-2xl border border-success/40 bg-success/10 p-4">
        <div class="text-xs font-semibold text-success">
          Est. Net Earnings ({{ selectedDays }}D)
        </div>
        <div class="mt-1 text-xl font-extrabold text-highlighted">
          {{ formatPrice(estimatedPeriodNet) }}
        </div>
        <div class="mt-0.5 text-[11px] text-muted">
          After {{ formatPrice(estimatedPeriodCommission) }} platform commission
        </div>
      </div>

      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">Sponsored Ad Clicks</div>
        <div class="mt-1 text-xl font-extrabold text-primary">
          {{ monetizationStats.totalAdClicks.toLocaleString() }}
        </div>
        <div class="mt-0.5 text-[11px] text-muted">
          {{ monetizationStats.activeAdsCount }} active campaign(s)
        </div>
      </div>

      <div
        class="flex items-center justify-between rounded-2xl border border-default bg-default p-4"
      >
        <div>
          <div class="text-xs text-muted">Total Ad Spend</div>
          <div class="mt-1 text-xl font-bold text-highlighted">
            {{ formatPrice(monetizationStats.totalAdSpend) }}
          </div>
        </div>
        <UButton
          size="xs"
          color="primary"
          variant="soft"
          icon="i-mdi-bullhorn-outline"
          label="Manage Ads"
          to="/store/ads"
          class="rounded-full font-bold"
        />
      </div>
    </div>

    <!-- 4 Period KPI Cards -->
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="truncate text-xs text-muted">Period Revenue</span>
          <UBadge
            v-if="revenueDelta !== null"
            :color="revenueDelta >= 0 ? 'success' : 'error'"
            variant="solid"
            size="xs"
          >
            {{ revenueDelta >= 0 ? `+${revenueDelta}%` : `${revenueDelta}%` }}
          </UBadge>
        </div>
        <div class="mt-1 truncate text-lg font-bold text-success sm:text-xl">
          {{ formatPrice(analytics.summary.totalRevenue) }}
        </div>
      </div>

      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="truncate text-xs text-muted">Orders</span>
          <UBadge
            v-if="ordersDelta !== null"
            :color="ordersDelta >= 0 ? 'success' : 'error'"
            variant="solid"
            size="xs"
          >
            {{ ordersDelta >= 0 ? `+${ordersDelta}%` : `${ordersDelta}%` }}
          </UBadge>
        </div>
        <div class="mt-1 text-lg font-bold text-highlighted sm:text-xl">
          {{ analytics.summary.totalOrders }}
        </div>
      </div>

      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="truncate text-xs text-muted">Units Sold</div>
        <div class="mt-1 text-lg font-bold text-primary sm:text-xl">
          {{ analytics.summary.unitsSold }}
        </div>
      </div>

      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="truncate text-xs text-muted">Avg. Order Value</div>
        <div class="mt-1 truncate text-lg font-bold text-highlighted sm:text-xl">
          {{ formatPrice(analytics.summary.avgOrderValue) }}
        </div>
      </div>
    </div>
    <!-- Daily Revenue Trend Chart -->
    <div class="space-y-3 rounded-2xl border border-default bg-default p-4 sm:p-5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-bold text-highlighted">
          Revenue Trend (Last {{ selectedDays }} Days)
        </h2>
        <span class="text-xs text-muted">Peak: {{ formatPrice(maxDailyRevenue) }}</span>
      </div>

      <ProductsRevenueChart
        :trend="analytics.trend"
        :format-price="formatPrice"
        :format-date="formatAxisDate"
      />
    </div>

    <!-- Bottom Grid: Top Products & Sales by State -->
    <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <!-- Top-Selling Products (7 cols) -->
      <div class="space-y-3 rounded-2xl border border-default bg-default p-4 sm:p-5 lg:col-span-7">
        <h2 class="border-b border-default pb-2.5 text-base font-bold text-highlighted">
          Top-Selling Products
        </h2>

        <p v-if="analytics.topProducts.length === 0" class="py-8 text-center text-xs text-muted">
          No sales recorded in the last {{ selectedDays }} days.
        </p>

        <div v-else class="divide-y divide-default">
          <NuxtLink
            v-for="(prod, idx) in analytics.topProducts"
            :key="prod.item_id"
            :to="`/store/products/${prod.item_id}`"
            class="flex items-center justify-between gap-3 py-2.5 transition hover:opacity-85"
          >
            <div class="flex min-w-0 items-center gap-3">
              <img
                :src="prod.image || '/store/bg-1.jpg'"
                :alt="prod.name"
                class="size-10 shrink-0 rounded-lg border border-default object-cover"
              />
              <div class="min-w-0">
                <div class="truncate text-sm font-medium text-highlighted">
                  #{{ idx + 1 }} • {{ prod.name }}
                </div>
                <div class="text-xs text-muted">
                  {{ prod.unitsSold }} {{ prod.unitsSold === 1 ? 'unit' : 'units' }} sold
                </div>
              </div>
            </div>

            <span class="shrink-0 text-sm font-bold text-success">
              {{ formatPrice(prod.revenue) }}
            </span>
          </NuxtLink>
        </div>
      </div>

      <!-- Sales by State (5 cols) -->
      <div class="space-y-3 rounded-2xl border border-default bg-default p-4 sm:p-5 lg:col-span-5">
        <h2 class="border-b border-default pb-2.5 text-base font-bold text-highlighted">
          Sales by State
        </h2>

        <p v-if="analytics.states.length === 0" class="py-8 text-center text-xs text-muted">
          No regional order data in this period yet.
        </p>

        <div v-else class="space-y-3 pt-1">
          <div v-for="row in analytics.states" :key="row.state" class="space-y-1.5">
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="truncate font-semibold text-highlighted">{{ row.state }}</span>
              <span class="shrink-0 text-muted">
                <strong class="text-highlighted">{{ formatPrice(row.revenue) }}</strong>
                ({{ row.orders }} {{ row.orders === 1 ? 'order' : 'orders' }})
              </span>
            </div>

            <UProgress
              :model-value="
                analytics.summary.totalRevenue > 0
                  ? Math.round((row.revenue / analytics.summary.totalRevenue) * 100)
                  : 0
              "
              color="primary"
              size="sm"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
