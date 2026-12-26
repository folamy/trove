<script setup lang="ts">
definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

const { pageTitle, setPageTitle } = usePageTitle()
const supabase = useSupabaseClient<Database>()
const { sellerProfile, refresh: refreshSeller } = useSellerProfile()

if (!sellerProfile.value) {
  await refreshSeller()
}

const hasRetail = computed(() => sellerProfile.value?.has_retail ?? true)
const hasRentals = computed(() => sellerProfile.value?.has_rentals ?? true)
const hasKitchen = computed(() => Boolean(sellerProfile.value?.has_kitchen))

const { summary, status, refresh } = useSellerDashboard()

// Load live Kitchen KPIs & active orders only when hasKitchen is enabled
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

const revenueBreakdownText = computed(() => {
  const parts: string[] = []
  if (hasRetail.value) {
    parts.push(`Retail: ${formatPrice(summary.value.retailRevenue)}`)
  }
  if (hasRentals.value) {
    parts.push(`Rentals: ${formatPrice(summary.value.paidRentalRevenue)}`)
  }
  if (hasKitchen.value) {
    parts.push(`Kitchen: ${formatPrice(kitchenSummary.value.deliveredRevenue)}`)
  }
  return parts.join(' • ')
})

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
    title: `${sellerProfile.value?.business_name || 'Seller Dashboard'}`,
    caption: 'Performance, active orders, and alerts across your enabled verticals'
  })
})
</script>

<template>
  <div class="relative mx-auto max-w-7xl space-y-5 p-4">
    <!-- Floating Sticky Action Bar (Only shows buttons for active verticals) -->
    <div class="sticky top-16 left-full z-20 w-full! sm:right-6 sm:max-w-fit">
      <div
        class="flex w-full items-center justify-end gap-2.5 rounded-full border border-default bg-default/90 p-1.5 px-3 shadow-md backdrop-blur-md"
      >
        <UButton
          round
          size="md"
          color="primary"
          variant="outline"
          icon="i-mdi-refresh"
          aria-label="Refresh dashboard"
          :loading="status === 'pending' || kitchenStatus === 'pending'"
          @click="handleRefreshAll"
        />
        <UButton
          v-if="hasKitchen"
          size="md"
          color="warning"
          variant="outline"
          icon="i-mdi-silverware-fork-knife"
          label="Add Dish"
          to="/store/kitchen/add"
          class="rounded-full px-3.5 font-semibold"
        />
        <UButton
          v-if="hasRentals"
          size="md"
          color="accent"
          variant="outline"
          icon="i-mdi-car-key"
          label="Add Rental"
          to="/store/rentals/listing"
          class="rounded-full px-3.5 font-semibold"
        />
        <UButton
          v-if="hasRetail"
          size="md"
          color="primary"
          variant="solid"
          icon="i-mdi-plus"
          label="Add Product"
          to="/store/products/new"
          class="rounded-full px-3.5 font-semibold"
        />
      </div>
    </div>

    <!-- Top KPI Strip (Adapts to enabled verticals) -->
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">Total Revenue</div>
        <div class="mt-1 text-lg font-extrabold text-success sm:text-xl">
          {{ formatPrice(combinedTotalRevenue) }}
        </div>
        <div v-if="revenueBreakdownText" class="mt-1 text-[11px] text-muted">
          {{ revenueBreakdownText }}
        </div>
      </div>

      <template v-if="hasRetail">
        <div class="rounded-2xl border border-default bg-default p-4">
          <div class="text-xs text-muted">Paid Retail Orders</div>
          <div class="mt-1 text-lg font-extrabold text-highlighted sm:text-xl">
            {{ summary.paidOrdersCount }}
          </div>
        </div>

        <div class="rounded-2xl border border-default bg-default p-4">
          <div class="text-xs text-muted">Retail to Fulfill</div>
          <div
            class="mt-1 text-lg font-extrabold sm:text-xl"
            :class="summary.pendingFulfillmentCount > 0 ? 'text-warning' : 'text-highlighted'"
          >
            {{ summary.pendingFulfillmentCount }}
          </div>
        </div>

        <div class="rounded-2xl border border-default bg-default p-4">
          <div class="text-xs text-muted">Live Products</div>
          <div class="mt-1 text-lg font-extrabold text-primary sm:text-xl">
            {{ summary.activeProductsCount }}
          </div>
        </div>
      </template>

      <template v-if="hasKitchen">
        <div class="rounded-2xl border border-default bg-default p-4">
          <div class="text-xs text-muted">Kitchen Delivered Sales</div>
          <div class="mt-1 text-lg font-extrabold text-primary sm:text-xl">
            {{ formatPrice(kitchenSummary.deliveredRevenue) }}
          </div>
        </div>

        <div class="rounded-2xl border border-default bg-default p-4">
          <div class="text-xs text-muted">Active Kitchen Orders</div>
          <div
            class="mt-1 text-lg font-extrabold sm:text-xl"
            :class="kitchenSummary.activePrepCount > 0 ? 'text-warning' : 'text-highlighted'"
          >
            {{ kitchenSummary.activePrepCount }}
          </div>
        </div>

        <div class="rounded-2xl border border-default bg-default p-4">
          <div class="text-xs text-muted">Menu Dishes</div>
          <div class="mt-1 text-lg font-extrabold text-highlighted sm:text-xl">
            {{ kitchenSummary.menuCount }}
          </div>
        </div>
      </template>
    </div>

    <!-- 3-Card Rental KPI Strip (Only shown if hasRentals is enabled) -->
    <div v-if="hasRentals" class="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">Paid Rental Revenue</div>
        <div class="mt-1 text-lg font-extrabold text-accent sm:text-xl">
          {{ formatPrice(summary.paidRentalRevenue) }}
        </div>
      </div>

      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">Active Rentals</div>
        <div class="mt-1 text-lg font-extrabold text-primary sm:text-xl">
          {{ summary.activeRentalsCount }}
        </div>
      </div>

      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">Pending Rental Requests</div>
        <div
          class="mt-1 text-lg font-extrabold sm:text-xl"
          :class="summary.pendingRentalsCount > 0 ? 'text-warning' : 'text-highlighted'"
        >
          {{ summary.pendingRentalsCount }}
        </div>
      </div>
    </div>
    <!-- Retail Widgets Grid (Only shown if hasRetail is enabled) -->
    <div v-if="hasRetail" class="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <!-- Recent Orders Awaiting Fulfillment (7 cols) -->
      <div class="space-y-3 rounded-2xl border border-default bg-default p-4 lg:col-span-7">
        <div class="flex items-center justify-between border-b border-default pb-3">
          <h2 class="text-base font-bold text-highlighted">Retail Orders to Fulfill</h2>
          <UButton
            size="md"
            color="primary"
            variant="ghost"
            label="View All Orders"
            trailing-icon="i-mdi-arrow-right"
            to="/store/orders"
          />
        </div>

        <div
          v-if="summary.recentOrdersToFulfill.length === 0"
          class="flex flex-col items-center justify-center gap-1.5 py-8 text-center"
        >
          <UIcon name="i-mdi-check-decagram-outline" class="size-9 text-success" />
          <div class="text-sm font-medium text-highlighted">All caught up!</div>
          <p class="text-xs text-muted">No pending or unshipped retail orders right now.</p>
        </div>

        <div v-else class="divide-y divide-default">
          <NuxtLink
            v-for="order in summary.recentOrdersToFulfill"
            :key="order.id"
            to="/store/orders"
            class="flex items-center justify-between gap-3 py-3 transition hover:opacity-85"
          >
            <div class="flex min-w-0 items-center gap-3">
              <img
                :src="order.item_image || '/store/bg-1.jpg'"
                :alt="order.item_name"
                class="size-11 shrink-0 rounded-xl border border-default object-cover"
              />

              <div class="min-w-0">
                <div class="truncate text-sm font-medium text-highlighted">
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
              <span class="text-sm font-bold text-highlighted">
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
      <div class="space-y-3 rounded-2xl border border-default bg-default p-4 lg:col-span-5">
        <div class="flex items-center justify-between border-b border-default pb-3">
          <h2 class="text-base font-bold text-highlighted">Low Stock Alerts</h2>
          <UButton
            size="md"
            color="primary"
            variant="ghost"
            label="Manage Stock"
            trailing-icon="i-mdi-arrow-right"
            to="/store/products"
          />
        </div>

        <div
          v-if="summary.lowStockItems.length === 0"
          class="flex flex-col items-center justify-center gap-1.5 py-8 text-center"
        >
          <UIcon name="i-mdi-package-variant-closed-check" class="size-9 text-success" />
          <div class="text-sm font-medium text-highlighted">Inventory looks healthy</div>
          <p class="text-xs text-muted">All products have more than 5 units in stock.</p>
        </div>

        <div v-else class="divide-y divide-default">
          <NuxtLink
            v-for="item in summary.lowStockItems"
            :key="item.item_id"
            :to="`/store/products/${item.item_id}`"
            class="flex items-center justify-between gap-3 py-2.5 transition hover:opacity-85"
          >
            <div class="flex min-w-0 items-center gap-2.5">
              <img
                :src="
                  Array.isArray(item.images) && item.images[0] ? item.images[0] : '/store/bg-1.jpg'
                "
                :alt="item.name"
                class="size-10 shrink-0 rounded-lg border border-default object-cover"
              />
              <div class="min-w-0">
                <div class="truncate text-sm font-medium text-highlighted">{{ item.name }}</div>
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
    </div>
    <!-- Active Kitchen Orders Widget (Only shown if hasKitchen is enabled) -->
    <div v-if="hasKitchen" class="space-y-3 rounded-2xl border border-default bg-default p-4">
      <div class="flex items-center justify-between border-b border-default pb-3">
        <h2 class="text-base font-bold text-highlighted">Active Kitchen Orders</h2>
        <UButton
          size="md"
          color="primary"
          variant="ghost"
          label="Open Kitchen Board"
          trailing-icon="i-mdi-arrow-right"
          to="/store/kitchen/orders"
        />
      </div>

      <div
        v-if="kitchenSummary.recentActiveOrders.length === 0"
        class="flex flex-col items-center justify-center gap-1.5 py-8 text-center"
      >
        <UIcon name="i-mdi-pot-steam-outline" class="size-9 text-primary" />
        <div class="text-sm font-medium text-highlighted">No active kitchen orders</div>
        <p class="text-xs text-muted">
          New incoming meals and catering pre-orders will appear here right after payment.
        </p>
      </div>

      <div v-else class="divide-y divide-default">
        <NuxtLink
          v-for="ko in kitchenSummary.recentActiveOrders"
          :key="ko.id"
          to="/store/kitchen/orders"
          class="flex items-center justify-between gap-3 py-3 transition hover:opacity-85"
        >
          <div class="min-w-0">
            <div class="font-mono text-sm font-bold text-highlighted">{{ ko.order_number }}</div>
            <div class="truncate text-xs text-muted">
              {{ (ko.shipping_details as { fullName?: string } | null)?.fullName || 'Customer' }} •
              {{ formatShortDate(ko.created_at) }}
            </div>
          </div>

          <div class="flex shrink-0 flex-col items-end gap-1">
            <span class="text-sm font-bold text-highlighted">
              {{ formatPrice(Number(ko.food_subtotal) + Number(ko.packaging_total)) }}
            </span>
            <UBadge color="warning" variant="solid" size="xs" class="uppercase">
              {{ ko.status.replace(/_/g, ' ') }}
            </UBadge>
          </div>
        </NuxtLink>
      </div>
    </div>

    <!-- Active & Upcoming Rentals Widget (Only shown if hasRentals is enabled) -->
    <div v-if="hasRentals" class="space-y-3 rounded-2xl border border-default bg-default p-4">
      <div class="flex items-center justify-between border-b border-default pb-3">
        <h2 class="text-base font-bold text-highlighted">Active & Upcoming Rentals</h2>
        <UButton
          size="md"
          color="accent"
          variant="ghost"
          label="Manage Rentals"
          trailing-icon="i-mdi-arrow-right"
          to="/store/rentals"
        />
      </div>

      <div
        v-if="summary.recentRentals.length === 0"
        class="flex flex-col items-center justify-center gap-1.5 py-8 text-center"
      >
        <UIcon name="i-mdi-car-key" class="size-9 text-accent" />
        <div class="text-sm font-medium text-highlighted">No active or pending rentals</div>
        <p class="text-xs text-muted">
          New rental requests and active bookings will appear here.
        </p>
      </div>

      <div v-else class="divide-y divide-default">
        <NuxtLink
          v-for="rental in summary.recentRentals"
          :key="rental.id"
          to="/store/rentals"
          class="flex items-center justify-between gap-3 py-3 transition hover:opacity-85"
        >
          <div class="flex min-w-0 items-center gap-3">
            <img
              :src="
                (rental.rental_listings as { images?: string[] } | null)?.images?.[0] ||
                '/store/bg-1.jpg'
              "
              :alt="(rental.rental_listings as { title?: string } | null)?.title || 'Rental Item'"
              class="size-11 shrink-0 rounded-xl border border-default object-cover"
            />

            <div class="min-w-0">
              <div class="truncate text-sm font-medium text-highlighted">
                {{ (rental.rental_listings as { title?: string } | null)?.title || 'Rental Item' }}
                <span class="text-xs font-normal text-muted">({{ rental.booking_code }})</span>
              </div>
              <div class="text-xs text-muted">
                {{ formatShortDate(rental.start_at) }} → {{ formatShortDate(rental.end_at) }}
              </div>
            </div>
          </div>

          <div class="flex shrink-0 flex-col items-end gap-1">
            <span class="text-sm font-bold text-highlighted">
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
                size="md"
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
    </div>
  </div>
</template>
