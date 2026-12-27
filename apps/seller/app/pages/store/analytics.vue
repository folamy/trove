<script setup lang="ts">
import type { TrendPoint } from '~/components/products/RevenueChart.vue'

type DateRangeKey = '7d' | '30d' | '90d' | 'all'

definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

const { pageTitle, setPageTitle } = usePageTitle()
const supabase = useSupabaseClient<Database>()
const { sellerProfile, refresh: refreshSeller } = useSellerProfile()
const formatPrice = (price: number) => usePriceFormatter(price)

if (!sellerProfile.value) {
  await refreshSeller()
}

const sellerId = computed(() => sellerProfile.value?.id ?? null)
const hasRetail = computed(() => sellerProfile.value?.has_retail ?? true)
const hasRentals = computed(() => sellerProfile.value?.has_rentals ?? true)
const hasKitchen = computed(() => Boolean(sellerProfile.value?.has_kitchen))

const range = ref<DateRangeKey>('30d')

const rangeOptions: { label: string; value: DateRangeKey }[] = [
  { label: '7 Days', value: '7d' },
  { label: '30 Days', value: '30d' },
  { label: '90 Days', value: '90d' },
  { label: 'All Time', value: 'all' }
]

const cutoffIso = computed(() => {
  if (range.value === 'all') {
    return null
  }
  const days = range.value === '7d' ? 7 : range.value === '30d' ? 30 : 90
  const d = new Date()
  d.setDate(d.getDate() - (days - 1))
  d.setHours(0, 0, 0, 0)
  return d.toISOString()
})

function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const localDate = y && m && d ? new Date(y, m - 1, d) : new Date(dateStr)
  return new Intl.DateTimeFormat('en-NG', {
    day: '2-digit',
    month: 'short'
  }).format(localDate)
}

function toLocalDateKey(iso: string): string {
  const dt = new Date(iso)
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, '0')
  const d = String(dt.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const {
  data: analytics,
  status,
  refresh
} = await useAsyncData(
  () => `seller-analytics-${sellerId.value ?? 'none'}-${range.value}`,
  async () => {
    const sid = sellerId.value
    if (!sid) {
      return {
        retailRevenue: 0,
        kitchenRevenue: 0,
        rentalRevenue: 0,
        totalOrders: 0,
        avgOrderValue: 0,
        trend: [] as TrendPoint[],
        topProducts: [] as { name: string; qty: number; revenue: number }[],
        topDishes: [] as { name: string; qty: number; revenue: number }[],
        topRentals: [] as { name: string; bookings: number; revenue: number }[]
      }
    }

    let retailQuery = supabase
      .from('order_items')
      .select(
        'id, item_id, quantity, unit_price, created_at, items ( name ), orders!inner ( status )'
      )
      .eq('seller_id', sid)
      .eq('orders.status', 'paid')

    let kitchenQuery = supabase
      .from('kitchen_orders')
      .select(
        'id, food_subtotal, packaging_total, created_at, kitchen_order_items ( item_name, quantity, unit_price )'
      )
      .eq('seller_id', sid)
      .eq('status', 'delivered')

    let rentalQuery = supabase
      .from('rental_bookings')
      .select('id, total_amount, created_at, rental_listings ( title )')
      .eq('seller_id', sid)
      .eq('payment_status', 'paid')

    if (cutoffIso.value) {
      retailQuery = retailQuery.gte('created_at', cutoffIso.value)
      kitchenQuery = kitchenQuery.gte('created_at', cutoffIso.value)
      rentalQuery = rentalQuery.gte('created_at', cutoffIso.value)
    }

    const [retailRes, kitchenRes, rentalRes] = await Promise.all([
      hasRetail.value ? retailQuery : Promise.resolve({ data: [] }),
      hasKitchen.value ? kitchenQuery : Promise.resolve({ data: [] }),
      hasRentals.value ? rentalQuery : Promise.resolve({ data: [] })
    ])

    const retailRows = retailRes.data ?? []
    const kitchenRows = kitchenRes.data ?? []
    const rentalRows = rentalRes.data ?? []

    let retailRevenue = 0
    let kitchenRevenue = 0
    let rentalRevenue = 0

    const dayBuckets = new Map<string, TrendPoint>()
    const productMap = new Map<string, { name: string; qty: number; revenue: number }>()
    const dishMap = new Map<string, { name: string; qty: number; revenue: number }>()
    const rentalMap = new Map<string, { name: string; bookings: number; revenue: number }>()

    const getBucketByKey = (date: string): TrendPoint => {
      let existing = dayBuckets.get(date)
      if (!existing) {
        existing = {
          date,
          retailRevenue: 0,
          kitchenRevenue: 0,
          rentalRevenue: 0,
          revenue: 0,
          orders: 0
        }
        dayBuckets.set(date, existing)
      }
      return existing
    }

    // Pre-fill every calendar day in the selected window so 0-sale days render on the x-axis
    if (range.value !== 'all') {
      const totalDays = range.value === '7d' ? 7 : range.value === '30d' ? 30 : 90
      const today = new Date()
      for (let i = totalDays - 1; i >= 0; i--) {
        const d = new Date(today)
        d.setDate(today.getDate() - i)
        getBucketByKey(toLocalDateKey(d.toISOString()))
      }
    }

    for (const r of retailRows) {
      const lineTotal = Number(r.unit_price ?? 0) * Number(r.quantity ?? 1)
      retailRevenue += lineTotal

      const bucket = getBucketByKey(toLocalDateKey(r.created_at))
      bucket.retailRevenue += lineTotal
      bucket.revenue += lineTotal
      bucket.orders += 1

      const pName = (r.items as { name?: string } | null)?.name || 'Product'
      const prev = productMap.get(pName) ?? { name: pName, qty: 0, revenue: 0 }
      prev.qty += Number(r.quantity ?? 1)
      prev.revenue += lineTotal
      productMap.set(pName, prev)
    }

    for (const k of kitchenRows) {
      const orderTotal = Number(k.food_subtotal ?? 0) + Number(k.packaging_total ?? 0)
      kitchenRevenue += orderTotal

      const bucket = getBucketByKey(toLocalDateKey(k.created_at))
      bucket.kitchenRevenue += orderTotal
      bucket.revenue += orderTotal
      bucket.orders += 1

      const items = (k.kitchen_order_items ?? []) as {
        item_name: string
        quantity: number
        unit_price: number
      }[]
      for (const it of items) {
        const prev = dishMap.get(it.item_name) ?? { name: it.item_name, qty: 0, revenue: 0 }
        prev.qty += Number(it.quantity ?? 1)
        prev.revenue += Number(it.unit_price ?? 0) * Number(it.quantity ?? 1)
        dishMap.set(it.item_name, prev)
      }
    }

    for (const b of rentalRows) {
      const amt = Number(b.total_amount ?? 0)
      rentalRevenue += amt

      const bucket = getBucketByKey(toLocalDateKey(b.created_at))
      bucket.rentalRevenue += amt
      bucket.revenue += amt
      bucket.orders += 1

      const rName = (b.rental_listings as { title?: string } | null)?.title || 'Rental Listing'
      const prev = rentalMap.get(rName) ?? { name: rName, bookings: 0, revenue: 0 }
      prev.bookings += 1
      prev.revenue += amt
      rentalMap.set(rName, prev)
    }

    // For 'all' time, fill any missing days between the earliest transaction and today
    if (range.value === 'all' && dayBuckets.size > 0) {
      const sortedKeys = [...dayBuckets.keys()].sort()
      const [firstKey] = sortedKeys
      if (firstKey) {
        const [fy, fm, fd] = firstKey.split('-').map(Number)
        const cursor = new Date(fy!, (fm ?? 1) - 1, fd ?? 1)
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        while (cursor <= today) {
          getBucketByKey(toLocalDateKey(cursor.toISOString()))
          cursor.setDate(cursor.getDate() + 1)
        }
      }
    }

    const totalOrders = retailRows.length + kitchenRows.length + rentalRows.length
    const grandTotal = retailRevenue + kitchenRevenue + rentalRevenue
    const avgOrderValue = totalOrders > 0 ? Math.round(grandTotal / totalOrders) : 0

    const trend = [...dayBuckets.values()].sort((a, b) => a.date.localeCompare(b.date))
    const topProducts = [...productMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5)
    const topDishes = [...dishMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5)
    const topRentals = [...rentalMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5)

    return {
      retailRevenue,
      kitchenRevenue,
      rentalRevenue,
      totalOrders,
      avgOrderValue,
      trend,
      topProducts,
      topDishes,
      topRentals
    }
  },
  {
    default: () => ({
      retailRevenue: 0,
      kitchenRevenue: 0,
      rentalRevenue: 0,
      totalOrders: 0,
      avgOrderValue: 0,
      trend: [],
      topProducts: [],
      topDishes: [],
      topRentals: []
    }),
    watch: [sellerId, range, hasRetail, hasKitchen, hasRentals]
  }
)

const totalPeriodRevenue = computed(
  () =>
    analytics.value.retailRevenue + analytics.value.kitchenRevenue + analytics.value.rentalRevenue
)

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'Revenue & Analytics',
    caption: 'Sales performance, vertical breakdown, and top-selling items'
  })
})
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <!-- Dark Revenue Command Banner -->
    <section
      class="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7"
    >
      <div class="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        <div class="space-y-1.5">
          <UBadge
            color="success"
            variant="subtle"
            size="sm"
            icon="i-mdi-chart-areaspline"
            label="PERFORMANCE & REVENUE STUDIO"
            class="font-extrabold"
          />
          <div class="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            {{ formatPrice(totalPeriodRevenue) }}
          </div>
          <p class="text-xs text-slate-300 sm:text-sm">
            {{ analytics.totalOrders }} completed entry/entries • Avg. ticket
            <strong class="text-white">{{ formatPrice(analytics.avgOrderValue) }}</strong>
          </p>
        </div>

        <!-- Touch-Friendly Range Selector Pills -->
        <div class="flex flex-wrap items-center gap-2">
          <UButton
            v-for="opt in rangeOptions"
            :key="opt.value"
            size="md"
            :color="range === opt.value ? 'primary' : 'neutral'"
            :variant="range === opt.value ? 'solid' : 'ghost'"
            :label="opt.label"
            class="min-h-10 rounded-full px-4 font-bold"
            :class="
              range === opt.value
                ? ''
                : 'border border-white/25 bg-white/10 text-white hover:bg-white/20'
            "
            @click="range = opt.value"
          />
          <UButton
            size="md"
            color="neutral"
            variant="ghost"
            icon="i-mdi-refresh"
            aria-label="Refresh analytics"
            class="min-h-10 min-w-10 justify-center rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/20"
            :loading="status === 'pending'"
            @click="refresh()"
          />
        </div>
      </div>

      <!-- Vertical Revenue Breakdown Strip -->
      <div class="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div v-if="hasRetail" class="rounded-2xl border border-white/15 bg-white/5 p-4">
          <div class="text-xs font-semibold text-slate-300">Retail Store Sales</div>
          <div class="mt-1 text-xl font-extrabold text-white">
            {{ formatPrice(analytics.retailRevenue) }}
          </div>
        </div>

        <div v-if="hasKitchen" class="rounded-2xl border border-white/15 bg-white/5 p-4">
          <div class="text-xs font-semibold text-amber-300">Trove Kitchen Sales</div>
          <div class="mt-1 text-xl font-extrabold text-amber-400">
            {{ formatPrice(analytics.kitchenRevenue) }}
          </div>
        </div>

        <div v-if="hasRentals" class="rounded-2xl border border-white/15 bg-white/5 p-4">
          <div class="text-xs font-semibold text-sky-300">Rental Bookings</div>
          <div class="mt-1 text-xl font-extrabold text-sky-400">
            {{ formatPrice(analytics.rentalRevenue) }}
          </div>
        </div>
      </div>
    </section>

    <!-- Chart.js Revenue Trend Card -->
    <section class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6">
      <div>
        <h2 class="text-base font-extrabold text-highlighted">Revenue & Order Trend</h2>
        <p class="text-xs text-muted">
          Interactive daily breakdown across your enabled verticals
        </p>
      </div>

      <div
        v-if="analytics.trend.length === 0 && status !== 'pending'"
        class="flex flex-col items-center justify-center gap-2 py-12 text-center"
      >
        <UIcon name="i-mdi-chart-bar" class="size-10 text-muted" />
        <div class="text-sm font-bold text-highlighted">No sales data in this period</div>
        <p class="text-xs text-muted">Try expanding your filter window to 90 Days or All Time.</p>
      </div>

      <ProductsRevenueChart
        v-else
        :trend="analytics.trend"
        :format-date="formatShortDate"
        :format-price="formatPrice"
        :has-retail="hasRetail"
        :has-kitchen="hasKitchen"
        :has-rentals="hasRentals"
      />
    </section>
    <!-- Top Performers Leaderboards (Scoped to Enabled Verticals) -->
    <section class="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div
        v-if="hasRetail"
        class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6"
      >
        <div class="flex items-center justify-between border-b border-default pb-3">
          <h3 class="text-base font-extrabold text-highlighted">Top Retail Products</h3>
          <UButton
            to="/store/products"
            size="sm"
            color="primary"
            variant="ghost"
            label="Catalog →"
          />
        </div>

        <div v-if="analytics.topProducts.length === 0" class="py-8 text-center text-xs text-muted">
          No paid product sales in this window yet.
        </div>

        <div v-else class="divide-y divide-default">
          <div
            v-for="(prod, idx) in analytics.topProducts"
            :key="prod.name"
            class="flex items-center justify-between gap-3 py-3"
          >
            <div class="flex min-w-0 items-center gap-3">
              <span
                class="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/10 text-xs font-extrabold text-primary"
              >
                #{{ idx + 1 }}
              </span>
              <div class="min-w-0">
                <div class="truncate text-sm font-bold text-highlighted">{{ prod.name }}</div>
                <div class="text-xs text-muted">{{ prod.qty }} unit(s) sold</div>
              </div>
            </div>
            <span class="shrink-0 text-sm font-extrabold text-highlighted">
              {{ formatPrice(prod.revenue) }}
            </span>
          </div>
        </div>
      </div>

      <div
        v-if="hasKitchen"
        class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6"
      >
        <div class="flex items-center justify-between border-b border-default pb-3">
          <h3 class="text-base font-extrabold text-highlighted">Top Kitchen Dishes</h3>
          <UButton to="/store/kitchen" size="sm" color="warning" variant="ghost" label="Menu →" />
        </div>

        <div v-if="analytics.topDishes.length === 0" class="py-8 text-center text-xs text-muted">
          No delivered kitchen orders in this window yet.
        </div>

        <div v-else class="divide-y divide-default">
          <div
            v-for="(dish, idx) in analytics.topDishes"
            :key="dish.name"
            class="flex items-center justify-between gap-3 py-3"
          >
            <div class="flex min-w-0 items-center gap-3">
              <span
                class="grid size-8 shrink-0 place-items-center rounded-xl bg-warning/15 text-xs font-extrabold text-warning"
              >
                #{{ idx + 1 }}
              </span>
              <div class="min-w-0">
                <div class="truncate text-sm font-bold text-highlighted">{{ dish.name }}</div>
                <div class="text-xs text-muted">{{ dish.qty }} plate(s) ordered</div>
              </div>
            </div>
            <span class="shrink-0 text-sm font-extrabold text-highlighted">
              {{ formatPrice(dish.revenue) }}
            </span>
          </div>
        </div>
      </div>

      <div
        v-if="hasRentals"
        class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6"
      >
        <div class="flex items-center justify-between border-b border-default pb-3">
          <h3 class="text-base font-extrabold text-highlighted">Top Rental Listings</h3>
          <UButton to="/store/rentals" size="sm" color="accent" variant="ghost" label="Rentals →" />
        </div>

        <div v-if="analytics.topRentals.length === 0" class="py-8 text-center text-xs text-muted">
          No paid rental bookings in this window yet.
        </div>

        <div v-else class="divide-y divide-default">
          <div
            v-for="(rent, idx) in analytics.topRentals"
            :key="rent.name"
            class="flex items-center justify-between gap-3 py-3"
          >
            <div class="flex min-w-0 items-center gap-3">
              <span
                class="grid size-8 shrink-0 place-items-center rounded-xl bg-accent/15 text-xs font-extrabold text-accent"
              >
                #{{ idx + 1 }}
              </span>
              <div class="min-w-0">
                <div class="truncate text-sm font-bold text-highlighted">{{ rent.name }}</div>
                <div class="text-xs text-muted">{{ rent.bookings }} paid booking(s)</div>
              </div>
            </div>
            <span class="shrink-0 text-sm font-extrabold text-highlighted">
              {{ formatPrice(rent.revenue) }}
            </span>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
