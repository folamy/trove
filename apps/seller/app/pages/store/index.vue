<script setup lang="ts">
definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

const { pageTitle, setPageTitle } = usePageTitle()
const { sellerProfile, refresh: refreshSeller } = useSellerProfile()

if (!sellerProfile.value) {
  await refreshSeller()
}

const { summary, status, refresh } = useSellerDashboard()

function formatPrice(amount: number | null): string {
  return new Intl.NumberFormat('pt-CV', {
    style: 'currency',
    currency: 'CVE',
    maximumFractionDigits: 0
  }).format(amount ?? 0)
}

function formatShortDate(dateStr: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short'
  }).format(new Date(dateStr))
}

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: `${sellerProfile.value?.business_name || 'Seller Dashboard'}`,
    caption: 'Store performance, orders needing attention, and inventory alerts'
  })
})
</script>

<template>
  <div class="relative mx-auto max-w-7xl space-y-5 p-4">
    <!-- Floating Sticky Action Bar -->
    <div class="sticky test w-full! sm:max-w-fit top-16 left-full z-20 sm:right-6">
      <div
        class="items-center flex w-full justify-end gap-3 rounded-full border border-default bg-default/90 p-1.5 shadow-md backdrop-blur-md"
      >
        <UButton
          round
          size="sm"
          color="primary"
          variant="outline"
          icon="i-mdi-refresh"
          aria-label="Refresh dashboard"
          :loading="status === 'pending'"
          @click="refresh()"
        />
        <UButton
          size="sm"
          color="accent"
          variant="outline"
          icon="i-mdi-car-key"
          label="Add Rental"
          to="/store/rentals/listing"
          class="rounded-full px-3.5 font-semibold"
        />
        <UButton
          size="sm"
          color="primary"
          variant="solid"
          icon="i-mdi-plus"
          label="Add Product"
          to="/store/products/new"
          class="rounded-full px-3.5 font-semibold"
        />
      </div>
    </div>

    <!-- 4 Order KPI Cards -->
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">Total Revenue</div>
        <div class="mt-1 text-lg font-extrabold text-success sm:text-xl">
          {{ formatPrice(summary.totalRevenue) }}
        </div>
        <div class="mt-1 text-[11px] text-muted">
          Retail: {{ formatPrice(summary.retailRevenue) }} • Rentals:
          {{ formatPrice(summary.paidRentalRevenue) }}
        </div>
      </div>

      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">Paid Orders</div>
        <div class="mt-1 text-lg font-extrabold text-highlighted sm:text-xl">
          {{ summary.paidOrdersCount }}
        </div>
      </div>

      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">Needs Fulfillment</div>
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
    </div>

    <!-- 3-Card Rental KPI Strip -->
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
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

    <!-- Actionable Widgets Grid -->
    <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <!-- Recent Orders Awaiting Fulfillment (7 cols) -->
      <div class="space-y-3 rounded-2xl border border-default bg-default p-4 lg:col-span-7">
        <div class="flex items-center justify-between border-b border-default pb-3">
          <h2 class="text-base font-bold text-highlighted">Orders to Fulfill</h2>
          <UButton
            size="xs"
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
          <p class="text-xs text-muted">No pending or unshipped orders right now.</p>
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
            size="xs"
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
              size="xs"
              class="font-bold"
            >
              {{ (item.qty_in_store ?? 0) <= 0 ? 'Out of stock' : `${item.qty_in_store} left` }}
            </UBadge>
          </NuxtLink>
        </div>
      </div>
    </div>

    <!-- Active & Upcoming Rentals Widget -->
    <div class="space-y-3 rounded-2xl border border-default bg-default p-4">
      <div class="flex items-center justify-between border-b border-default pb-3">
        <h2 class="text-base font-bold text-highlighted">Active & Upcoming Rentals</h2>
        <UButton
          size="xs"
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
    </div>
  </div>
</template>
