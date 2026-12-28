<script setup lang="ts">
definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

const { pageTitle, setPageTitle } = usePageTitle()
const supabase = useSupabaseClient<Database>()
const { sellerProfile, refresh: refreshSeller, updateSellerProfile } = useSellerProfile()

if (!sellerProfile.value) {
  await refreshSeller()
}

const hasRetail = computed(() => sellerProfile.value?.has_retail ?? true)
const hasRentals = computed(() => sellerProfile.value?.has_rentals ?? true)
const hasKitchen = computed(() => Boolean(sellerProfile.value?.has_kitchen))
const isKitchenOpen = ref(sellerProfile.value?.kitchen_is_open ?? true)
const togglingKitchen = ref(false)

watch(
  () => sellerProfile.value?.kitchen_is_open,
  val => {
    if (typeof val === 'boolean') {
      isKitchenOpen.value = val
    }
  }
)

async function handleToggleKitchenStatus(nextOpen: boolean) {
  togglingKitchen.value = true
  const prev = isKitchenOpen.value
  isKitchenOpen.value = nextOpen
  try {
    const ok = await updateSellerProfile({ kitchen_is_open: nextOpen })
    if (!ok) {
      isKitchenOpen.value = prev
    }
  } finally {
    togglingKitchen.value = false
  }
}

const { summary, status, refresh } = useSellerDashboard()

const {
  data: kitchenSummary,
  status: kitchenStatus,
  refresh: refreshKitchen
} = await useAsyncData(
  () => `seller-dashboard-kitchen-${sellerProfile.value?.id ?? 'none'}`,
  async () => {
    const sid = sellerProfile.value?.id
    if (!sid || !sellerProfile.value?.has_kitchen) {
      return {
        deliveredRevenue: 0,
        activePrepCount: 0,
        menuCount: 0,
        recentActiveOrders: [] as {
          id: string
          order_number: string
          status: string
          food_subtotal: number
          packaging_total: number
          created_at: string
          shipping_details: unknown
        }[]
      }
    }

    const [ordersRes, menuRes] = await Promise.all([
      supabase
        .from('kitchen_orders')
        .select(
          'id, order_number, status, food_subtotal, packaging_total, created_at, shipping_details'
        )
        .eq('seller_id', sid)
        .neq('status', 'pending')
        .order('created_at', { ascending: false }),
      supabase
        .from('kitchen_menu_items')
        .select('id', { count: 'exact', head: true })
        .eq('seller_id', sid)
    ])

    const allOrders = ordersRes.data ?? []
    const deliveredRevenue = allOrders
      .filter(o => o.status === 'delivered')
      .reduce((sum, o) => sum + Number(o.food_subtotal ?? 0) + Number(o.packaging_total ?? 0), 0)

    const activeOrders = allOrders.filter(o =>
      ['received', 'preparing', 'ready_for_pickup', 'out_for_delivery'].includes(o.status)
    )

    return {
      deliveredRevenue,
      activePrepCount: activeOrders.length,
      menuCount: menuRes.count ?? 0,
      recentActiveOrders: activeOrders.slice(0, 5)
    }
  },
  {
    default: () => ({
      deliveredRevenue: 0,
      activePrepCount: 0,
      menuCount: 0,
      recentActiveOrders: []
    }),
    watch: [() => sellerProfile.value?.id, hasKitchen]
  }
)

const combinedTotalRevenue = computed(
  () =>
    (hasRetail.value ? summary.value.retailRevenue : 0) +
    (hasRentals.value ? summary.value.paidRentalRevenue : 0) +
    (hasKitchen.value ? kitchenSummary.value.deliveredRevenue : 0)
)

function formatPrice(amount: number | null): string {
  return usePriceFormatter(amount ?? 0)
}

function formatShortDate(dateStr: string): string {
  return new Intl.DateTimeFormat('en-NG', {
    day: '2-digit',
    month: 'short'
  }).format(new Date(dateStr))
}

async function handleRefreshAll() {
  await Promise.all([refresh(), hasKitchen.value ? refreshKitchen() : Promise.resolve()])
}

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: `${sellerProfile.value?.business_name || 'Merchant Command Center'}`,
    caption: 'Live revenue, active fulfillment, and quick actions across your verticals'
  })
})
</script>
<template>
  <div class="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
    <!-- Executive Revenue Command Banner -->
    <section
      class="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7"
    >
      <div class="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
        <div class="space-y-2">
          <div class="flex flex-wrap items-center gap-2">
            <UBadge
              color="success"
              variant="subtle"
              size="sm"
              icon="i-mdi-trending-up"
              label="TOTAL SETTLED & ACTIVE VOLUME"
              class="font-bold"
            />
            <span v-if="sellerProfile?.city" class="text-xs text-slate-400">
              • {{ [sellerProfile.city, sellerProfile.state].filter(Boolean).join(', ') }}
            </span>
          </div>

          <div class="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            {{ formatPrice(combinedTotalRevenue) }}
          </div>

          <div class="flex flex-wrap gap-2 pt-1 text-xs text-slate-200">
            <span v-if="hasRetail" class="rounded-xl border border-white/10 bg-white/5 px-3 py-1">
              Retail: <strong class="text-white">{{ formatPrice(summary.retailRevenue) }}</strong>
            </span>
            <span v-if="hasKitchen" class="rounded-xl border border-white/10 bg-white/5 px-3 py-1">
              Kitchen:
              <strong class="text-amber-400">
                {{ formatPrice(kitchenSummary.deliveredRevenue) }}
              </strong>
            </span>
            <span v-if="hasRentals" class="rounded-xl border border-white/10 bg-white/5 px-3 py-1">
              Rentals:
              <strong class="text-sky-400">{{ formatPrice(summary.paidRentalRevenue) }}</strong>
            </span>
          </div>
        </div>

        <!-- Right Controls: Live Kitchen Switch + Refresh -->
        <div class="flex flex-wrap items-center gap-3">
          <div
            v-if="hasKitchen"
            class="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5"
          >
            <div>
              <div class="text-xs font-extrabold text-white">Kitchen Status</div>
              <div
                class="text-[11px]"
                :class="isKitchenOpen ? 'text-emerald-400' : 'text-amber-300'"
              >
                {{ isKitchenOpen ? 'Open for Orders' : 'Paused / Busy' }}
              </div>
            </div>
            <USwitch
              :model-value="isKitchenOpen"
              color="success"
              :disabled="togglingKitchen"
              @update:model-value="handleToggleKitchenStatus"
            />
          </div>

          <UButton
            size="lg"
            color="neutral"
            variant="solid"
            icon="i-mdi-refresh"
            label="Sync"
            class="min-h-11 rounded-2xl bg-white/15 px-4 font-bold text-white hover:bg-white/25"
            :loading="status === 'pending' || kitchenStatus === 'pending'"
            @click="handleRefreshAll"
          />
        </div>
      </div>

      <!-- Large Thumb-Friendly Quick Action Launcher -->
      <div class="mt-6 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
        <UButton
          v-if="hasKitchen"
          to="/store/kitchen/orders"
          size="lg"
          color="warning"
          variant="solid"
          icon="i-mdi-pot-steam-outline"
          :label="`Live KDS (${kitchenSummary.activePrepCount})`"
          class="min-h-11 justify-center rounded-2xl px-4 font-extrabold"
        />
        <UButton
          v-if="hasKitchen"
          to="/store/kitchen/add"
          size="lg"
          color="neutral"
          variant="solid"
          icon="i-mdi-plus"
          label="Add Dish"
          class="min-h-11 justify-center rounded-2xl bg-white text-slate-950 hover:bg-slate-100 font-extrabold"
        />
        <UButton
          v-if="hasRetail"
          to="/store/products/new"
          size="lg"
          color="primary"
          variant="solid"
          icon="i-mdi-plus"
          label="Add Product"
          class="min-h-11 justify-center rounded-2xl px-4 font-extrabold"
        />
        <UButton
          v-if="hasRentals"
          to="/store/rentals/listing"
          size="lg"
          color="accent"
          variant="solid"
          icon="i-mdi-car-key"
          label="Add Rental"
          class="min-h-11 justify-center rounded-2xl px-4 font-extrabold"
        />
        <UButton
          to="/store/ads"
          size="lg"
          color="neutral"
          variant="outline"
          icon="i-mdi-bullhorn-outline"
          label="Boost Listings"
          class="min-h-11 justify-center rounded-2xl border-white/25 bg-white/10 px-4 font-bold text-white hover:bg-white/20"
        />
      </div>
    </section>

    <!-- Operational KPI Grid -->
    <section
      v-if="
        status === 'pending' && summary.paidOrdersCount === 0 && !kitchenSummary.activePrepCount
      "
      class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
    >
      <USkeleton v-for="n in 4" :key="n" class="h-28 rounded-3xl" />
    </section>

    <section v-else class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <template v-if="hasKitchen">
        <NuxtLink
          to="/store/kitchen/orders"
          class="group rounded-3xl border border-default bg-default p-4 shadow-xs transition hover:border-warning/60 sm:p-5"
        >
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-muted">Active Kitchen Tickets</span>
            <span class="grid size-9 place-items-center rounded-xl bg-warning/15 text-warning">
              <UIcon name="i-mdi-fire" class="size-5" />
            </span>
          </div>
          <div
            class="mt-2 text-2xl font-extrabold"
            :class="kitchenSummary.activePrepCount > 0 ? 'text-warning' : 'text-highlighted'"
          >
            {{ kitchenSummary.activePrepCount }}
          </div>
          <div class="mt-1 text-[11px] font-semibold text-primary">Open prep board →</div>
        </NuxtLink>

        <NuxtLink
          to="/store/kitchen"
          class="group rounded-3xl border border-default bg-default p-4 shadow-xs transition hover:border-primary/60 sm:p-5"
        >
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-muted">Published Menu Dishes</span>
            <span class="grid size-9 place-items-center rounded-xl bg-primary/10 text-primary">
              <UIcon name="i-mdi-silverware-fork-knife" class="size-5" />
            </span>
          </div>
          <div class="mt-2 text-2xl font-extrabold text-highlighted">
            {{ kitchenSummary.menuCount }}
          </div>
          <div class="mt-1 text-[11px] font-semibold text-primary">Manage menu →</div>
        </NuxtLink>
      </template>

      <template v-if="hasRetail">
        <NuxtLink
          to="/store/orders"
          class="group rounded-3xl border border-default bg-default p-4 shadow-xs transition hover:border-warning/60 sm:p-5"
        >
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-muted">Retail to Fulfill</span>
            <span class="grid size-9 place-items-center rounded-xl bg-warning/15 text-warning">
              <UIcon name="i-mdi-package-variant-closed" class="size-5" />
            </span>
          </div>
          <div
            class="mt-2 text-2xl font-extrabold"
            :class="summary.pendingFulfillmentCount > 0 ? 'text-warning' : 'text-highlighted'"
          >
            {{ summary.pendingFulfillmentCount }}
          </div>
          <div class="mt-1 text-[11px] text-muted">
            {{ summary.paidOrdersCount }} total paid orders
          </div>
        </NuxtLink>

        <NuxtLink
          to="/store/products"
          class="group rounded-3xl border border-default bg-default p-4 shadow-xs transition hover:border-primary/60 sm:p-5"
        >
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-muted">Live Retail Products</span>
            <span class="grid size-9 place-items-center rounded-xl bg-primary/10 text-primary">
              <UIcon name="i-mdi-shopping-outline" class="size-5" />
            </span>
          </div>
          <div class="mt-2 text-2xl font-extrabold text-primary">
            {{ summary.activeProductsCount }}
          </div>
          <div class="mt-1 text-[11px] font-semibold text-primary">Manage catalog →</div>
        </NuxtLink>
      </template>

      <template v-if="hasRentals">
        <NuxtLink
          to="/store/rentals"
          class="group rounded-3xl border border-default bg-default p-4 shadow-xs transition hover:border-accent/60 sm:p-5"
        >
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-muted">Active Rentals</span>
            <span class="grid size-9 place-items-center rounded-xl bg-accent/15 text-accent">
              <UIcon name="i-mdi-car-key" class="size-5" />
            </span>
          </div>
          <div class="mt-2 text-2xl font-extrabold text-accent">
            {{ summary.activeRentalsCount }}
          </div>
          <div class="mt-1 text-[11px] text-muted">
            {{ summary.pendingRentalsCount }} pending request(s)
          </div>
        </NuxtLink>
      </template>
    </section>
    <!-- Active Kitchen Orders Feed -->
    <section
      v-if="hasKitchen"
      class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6"
    >
      <div class="flex items-center justify-between border-b border-default pb-3">
        <div class="flex items-center gap-2">
          <UIcon name="i-mdi-pot-steam-outline" class="size-5 text-warning" />
          <h2 class="text-base font-extrabold text-highlighted">Active Kitchen Orders</h2>
        </div>
        <UButton
          size="md"
          color="warning"
          variant="soft"
          label="Open Live KDS"
          trailing-icon="i-mdi-arrow-right"
          to="/store/kitchen/orders"
          class="min-h-10 rounded-full px-4 font-bold"
        />
      </div>

      <div
        v-if="kitchenSummary.recentActiveOrders.length === 0"
        class="flex flex-col items-center justify-center gap-1.5 py-8 text-center"
      >
        <UIcon name="i-mdi-pot-steam-outline" class="size-9 text-warning" />
        <div class="text-sm font-bold text-highlighted">No active kitchen orders</div>
        <p class="text-xs text-muted">
          New incoming meals and catering pre-orders appear here immediately after payment.
        </p>
      </div>

      <div v-else class="divide-y divide-default">
        <NuxtLink
          v-for="ko in kitchenSummary.recentActiveOrders"
          :key="ko.id"
          to="/store/kitchen/orders"
          class="flex min-h-14 items-center justify-between gap-3 py-3 transition hover:opacity-85"
        >
          <div class="min-w-0">
            <div class="font-mono text-sm font-extrabold text-highlighted">
              {{ ko.order_number }}
            </div>
            <div class="truncate text-xs text-muted">
              {{ (ko.shipping_details as { fullName?: string } | null)?.fullName || 'Customer' }} •
              {{ formatShortDate(ko.created_at) }}
            </div>
          </div>

          <div class="flex shrink-0 flex-col items-end gap-1">
            <span class="text-sm font-extrabold text-highlighted">
              {{ formatPrice(Number(ko.food_subtotal) + Number(ko.packaging_total)) }}
            </span>
            <UBadge color="warning" variant="solid" size="xs" class="uppercase">
              {{ ko.status.replace(/_/g, ' ') }}
            </UBadge>
          </div>
        </NuxtLink>
      </div>
    </section>

    <!-- Retail Widgets Grid -->
    <section v-if="hasRetail" class="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <!-- Recent Orders Awaiting Fulfillment (7 cols) -->
      <div
        class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6 lg:col-span-7"
      >
        <div class="flex items-center justify-between border-b border-default pb-3">
          <h2 class="text-base font-extrabold text-highlighted">Retail Orders to Fulfill</h2>
          <UButton
            size="md"
            color="primary"
            variant="soft"
            label="All Orders"
            trailing-icon="i-mdi-arrow-right"
            to="/store/orders"
            class="min-h-10 rounded-full px-4 font-bold"
          />
        </div>

        <div
          v-if="summary.recentOrdersToFulfill.length === 0"
          class="flex flex-col items-center justify-center gap-1.5 py-8 text-center"
        >
          <UIcon name="i-mdi-check-decagram-outline" class="size-9 text-success" />
          <div class="text-sm font-bold text-highlighted">All caught up!</div>
          <p class="text-xs text-muted">No pending or unshipped retail orders right now.</p>
        </div>

        <div v-else class="divide-y divide-default">
          <NuxtLink
            v-for="order in summary.recentOrdersToFulfill"
            :key="order.id"
            to="/store/orders"
            class="flex min-h-14 items-center justify-between gap-3 py-3 transition hover:opacity-85"
          >
            <div class="flex min-w-0 items-center gap-3">
              <img
                :src="order.item_image || '/store/bg-1.jpg'"
                :alt="order.item_name"
                class="size-12 shrink-0 rounded-2xl border border-default object-cover"
              />
              <div class="min-w-0">
                <div class="truncate text-sm font-bold text-highlighted">
                  {{ order.item_name }}
                </div>
                <div class="truncate text-xs text-muted">
                  #{{ order.order_id.slice(0, 8) }} • {{ order.customer_name }} ({{
                    order.customer_state
                  }}) • {{ formatShortDate(order.created_at) }}
                </div>
              </div>
            </div>

            <div class="flex shrink-0 flex-col items-end gap-1">
              <span class="text-sm font-extrabold text-highlighted">
                {{ formatPrice((order.unit_price ?? 0) * (order.quantity ?? 1)) }}
              </span>
              <UBadge
                :color="order.fulfillment_status === 'confirmed' ? 'info' : 'warning'"
                variant="solid"
                size="xs"
                class="uppercase"
              >
                {{ order.fulfillment_status || 'pending' }}
              </UBadge>
            </div>
          </NuxtLink>
        </div>
      </div>
      <!-- Low-Stock Alerts (5 cols) -->
      <div
        class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6 lg:col-span-5"
      >
        <div class="flex items-center justify-between border-b border-default pb-3">
          <h2 class="text-base font-extrabold text-highlighted">Low Stock Alerts</h2>
          <UButton
            size="md"
            color="primary"
            variant="soft"
            label="Stock"
            trailing-icon="i-mdi-arrow-right"
            to="/store/products"
            class="min-h-10 rounded-full px-4 font-bold"
          />
        </div>

        <div
          v-if="summary.lowStockItems.length === 0"
          class="flex flex-col items-center justify-center gap-1.5 py-8 text-center"
        >
          <UIcon name="i-mdi-package-variant-closed-check" class="size-9 text-success" />
          <div class="text-sm font-bold text-highlighted">Inventory looks healthy</div>
          <p class="text-xs text-muted">All products have more than 5 units in stock.</p>
        </div>

        <div v-else class="divide-y divide-default">
          <NuxtLink
            v-for="item in summary.lowStockItems"
            :key="item.item_id"
            :to="`/store/products/${item.item_id}`"
            class="flex min-h-14 items-center justify-between gap-3 py-2.5 transition hover:opacity-85"
          >
            <div class="flex min-w-0 items-center gap-2.5">
              <img
                :src="
                  Array.isArray(item.images) && item.images[0] ? item.images[0] : '/store/bg-1.jpg'
                "
                :alt="item.name"
                class="size-11 shrink-0 rounded-xl border border-default object-cover"
              />
              <div class="min-w-0">
                <div class="truncate text-sm font-bold text-highlighted">{{ item.name }}</div>
                <div class="text-xs text-muted">{{ formatPrice(item.price) }}</div>
              </div>
            </div>

            <UBadge
              :color="(item.qty_in_store ?? 0) <= 0 ? 'error' : 'warning'"
              variant="solid"
              size="sm"
              class="font-bold"
            >
              {{ (item.qty_in_store ?? 0) <= 0 ? 'Out of stock' : `${item.qty_in_store} left` }}
            </UBadge>
          </NuxtLink>
        </div>
      </div>
    </section>

    <!-- Active & Upcoming Rentals Widget -->
    <section
      v-if="hasRentals"
      class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6"
    >
      <div class="flex items-center justify-between border-b border-default pb-3">
        <h2 class="text-base font-extrabold text-highlighted">Active & Upcoming Rentals</h2>
        <UButton
          size="md"
          color="accent"
          variant="soft"
          label="Manage Rentals"
          trailing-icon="i-mdi-arrow-right"
          to="/store/rentals"
          class="min-h-10 rounded-full px-4 font-bold"
        />
      </div>

      <div
        v-if="summary.recentRentals.length === 0"
        class="flex flex-col items-center justify-center gap-1.5 py-8 text-center"
      >
        <UIcon name="i-mdi-car-key" class="size-9 text-accent" />
        <div class="text-sm font-bold text-highlighted">No active or pending rentals</div>
        <p class="text-xs text-muted">New rental requests and active bookings will appear here.</p>
      </div>

      <div v-else class="divide-y divide-default">
        <NuxtLink
          v-for="rental in summary.recentRentals"
          :key="rental.id"
          to="/store/rentals"
          class="flex min-h-14 items-center justify-between gap-3 py-3 transition hover:opacity-85"
        >
          <div class="flex min-w-0 items-center gap-3">
            <img
              :src="
                (rental.rental_listings as { images?: string[] } | null)?.images?.[0] ||
                '/store/bg-1.jpg'
              "
              :alt="(rental.rental_listings as { title?: string } | null)?.title || 'Rental Item'"
              class="size-12 shrink-0 rounded-2xl border border-default object-cover"
            />
            <div class="min-w-0">
              <div class="truncate text-sm font-bold text-highlighted">
                {{ (rental.rental_listings as { title?: string } | null)?.title || 'Rental Item' }}
                <span class="text-xs font-normal text-muted">({{ rental.booking_code }})</span>
              </div>
              <div class="text-xs text-muted">
                {{ formatShortDate(rental.start_at) }} → {{ formatShortDate(rental.end_at) }}
              </div>
            </div>
          </div>

          <div class="flex shrink-0 flex-col items-end gap-1">
            <span class="text-sm font-extrabold text-highlighted">
              {{ formatPrice(Number(rental.total_amount ?? 0)) }}
            </span>
            <div class="flex items-center gap-1">
              <UBadge
                :color="
                  rental.status === 'active'
                    ? 'primary'
                    : rental.status === 'confirmed'
                      ? 'info'
                      : 'warning'
                "
                variant="solid"
                size="xs"
                class="uppercase"
              >
                {{ rental.status }}
              </UBadge>
              <UBadge
                :color="rental.payment_status === 'paid' ? 'success' : 'warning'"
                variant="solid"
                size="xs"
                class="uppercase"
              >
                {{ rental.payment_status }}
              </UBadge>
            </div>
          </div>
        </NuxtLink>
      </div>
    </section>
  </div>
</template>
