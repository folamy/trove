<script setup lang="ts">
definePageMeta({
  middleware: ['auth', 'reset-page-title'],
  layout: 'account'
})

const { pageTitle, setPageTitle } = usePageTitle()
const route = useRoute()
const formatPrice = (price: number) => usePriceFormatter(price)

const { data: orders, status, refresh } = await useOrders()
const { data: states } = await useGetNgState()

const selectedStatus = ref<string>('all')

const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)

const orderMetrics = computed(() => {
  const all = orders.value ?? []
  return {
    total: all.length,
    inProgress: all.filter(o =>
      ['paid', 'processing', 'shipped'].includes(o.status?.toLowerCase() ?? '')
    ).length,
    delivered: all.filter(o => o.status?.toLowerCase() === 'delivered').length
  }
})

const statusTabs = computed(() => {
  const all = orders.value ?? []
  const countBy = (st: string) => all.filter(o => o.status?.trim().toLowerCase() === st).length

  return [
    { label: 'All Orders', value: 'all', count: all.length },
    { label: 'Paid', value: 'paid', count: countBy('paid') },
    { label: 'Processing', value: 'processing', count: countBy('processing') },
    { label: 'Shipped', value: 'shipped', count: countBy('shipped') },
    { label: 'Delivered', value: 'delivered', count: countBy('delivered') },
    { label: 'Pending', value: 'pending', count: countBy('pending') }
  ]
})

const confirmedRef = computed(() =>
  typeof route.query.ref === 'string' ? route.query.ref : undefined
)

const confirmedOrder = computed(() =>
  confirmedRef.value
    ? (orders.value.find(o => o.tx_ref === confirmedRef.value) ?? undefined)
    : undefined
)

const filteredOrders = computed(() => {
  const allOrders = orders.value ?? []
  if (selectedStatus.value === 'all') {
    return allOrders
  }
  return allOrders.filter(
    order => order.status?.trim().toLowerCase() === selectedStatus.value.toLowerCase()
  )
})

type BadgeColor =
  | 'primary'
  | 'secondary'
  | 'accent'
  | 'info'
  | 'success'
  | 'warning'
  | 'error'
  | 'neutral'

function getStatusColor(orderStatus: string): BadgeColor {
  switch (orderStatus?.toLowerCase()) {
    case 'paid':
    case 'delivered': {
      return 'success'
    }
    case 'processing': {
      return 'info'
    }
    case 'shipped': {
      return 'primary'
    }
    case 'cancelled':
    case 'refunded': {
      return 'error'
    }
    default: {
      return 'warning'
    }
  }
}

function formatOrderDate(dar: string | null): string {
  if (!dar) {
    return '—'
  }
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(dar))
}

function resolveStateName(shipping: ShippingDetails | null): string {
  if (!shipping?.state) {
    return ''
  }
  const match = states.value.find(
    isle => String(isle.id) === String(shipping.state) || isle.state === shipping.state
  )
  return match?.state ?? String(shipping.state)
}

function getOrderTotal(order: OrderWithItems): number {
  return Number(order.paid_amount ?? order.total_amount ?? 0)
}

const { data: myDisputes, refresh: refreshDisputes } = await useAsyncData(
  () => `buyer-order-disputes-${uid.value ?? 'guest'}`,
  async () => {
    if (!uid.value) {
      return []
    }
    const { data } = await supabase.from('order_disputes').select('*').eq('buyer_id', uid.value)
    return data ?? []
  },
  { default: () => [], watch: [uid] }
)

const disputesByItemId = computed(() =>
  Object.fromEntries(myDisputes.value.map(d => [d.order_item_id, d]))
)

const { data: orderPinsMap, refresh: refreshPins } = await useAsyncData<Record<string, string>>(
  () => `buyer-order-pins-${orders.value.map(o => o.order_id).join(',') || 'empty'}`,
  async () => {
    const orderIds = (orders.value ?? []).map(o => o.order_id).filter(Boolean)
    if (orderIds.length === 0) {
      return {}
    }
    const { data, error } = await supabase.rpc('get_my_order_pins', {
      p_order_ids: orderIds
    })
    if (error || !data) {
      return {}
    }
    return Object.fromEntries(data.map(row => [row.order_item_id, row.delivery_pin]))
  },
  { default: () => ({}), watch: [orders] }
)

async function copyPin(pin: string) {
  if (!import.meta.client || !pin) {
    return
  }
  await navigator.clipboard.writeText(pin)
  notify({
    message: 'Handover PIN copied!',
    type: 'positive'
  })
}

const refreshAllFn = async () => {
  await Promise.all([refresh(), refreshPins()])
}

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'My Retail Orders',
    caption: 'Track your purchases, payment status, and 6-digit handover PINs'
  })
})
</script>
<template>
  <div class="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
    <!-- Post-Checkout Confirmation Banner -->
    <UAlert
      v-if="confirmedOrder"
      color="success"
      variant="solid"
      icon="i-mdi-check-circle"
      :title="`Order Confirmed! Reference: ${confirmedOrder.tx_ref}`"
      :description="`Thank you for shopping with Trove. We verified your payment of ${formatPrice(getOrderTotal(confirmedOrder))} and notified the seller.`"
      :actions="[
        {
          label: 'Dismiss',
          color: 'neutral',
          variant: 'subtle',
          onClick: () => navigateTo('/users/orders', { replace: true })
        }
      ]"
    />

    <!-- 3 Interactive Order Stage KPI Tiles -->
    <div class="grid grid-cols-3 gap-2.5 sm:gap-4">
      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-2xs transition hover:border-primary/50"
        @click="selectedStatus = 'all'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Total Orders</span>
          <UIcon name="i-mdi-package-variant-closed" class="size-4 text-primary" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-highlighted sm:text-2xl">
          {{ orderMetrics.total }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-2xs transition hover:border-info/50"
        @click="selectedStatus = selectedStatus === 'shipped' ? 'all' : 'shipped'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>In Transit</span>
          <UIcon name="i-mdi-truck-fast-outline" class="size-4 text-info" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-info sm:text-2xl">
          {{ orderMetrics.inProgress }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-2xs transition hover:border-success/50"
        @click="selectedStatus = selectedStatus === 'delivered' ? 'all' : 'delivered'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Delivered</span>
          <UIcon name="i-mdi-check-decagram" class="size-4 text-success" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-success sm:text-2xl">
          {{ orderMetrics.delivered }}
        </div>
      </button>
    </div>

    <!-- Horizontal Swipeable Status Pills & Refresh -->
    <div
      class="flex items-center justify-between gap-3 rounded-3xl border border-default bg-default p-3.5 shadow-2xs"
    >
      <div
        class="no-scrollbar flex flex-1 items-center gap-2 overflow-x-auto [scrollbar-width:none]"
      >
        <UButton
          v-for="tab in statusTabs"
          :key="tab.value"
          size="md"
          :color="selectedStatus === tab.value ? 'primary' : 'neutral'"
          :variant="selectedStatus === tab.value ? 'solid' : 'outline'"
          class="min-h-10 shrink-0 rounded-full px-4 font-bold"
          @click="selectedStatus = tab.value"
        >
          {{ tab.label }} ({{ tab.count }})
        </UButton>
      </div>

      <UButton
        round
        size="md"
        color="neutral"
        variant="outline"
        icon="i-mdi-refresh"
        aria-label="Refresh orders"
        class="min-h-10 min-w-10 shrink-0 justify-center"
        :loading="status === 'pending'"
        @click="refreshAllFn"
      />
    </div>

    <!-- Loading Skeletons -->
    <div v-if="status === 'pending'" class="space-y-4">
      <USkeleton v-for="n in 3" :key="n" class="h-56 rounded-3xl" />
    </div>

    <!-- Empty Orders State -->
    <div
      v-else-if="filteredOrders.length === 0"
      class="flex flex-col items-center justify-center gap-3 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-2xs"
    >
      <span class="grid size-16 place-items-center rounded-3xl bg-primary/10 text-primary">
        <UIcon name="i-mdi-package-variant-closed" class="size-8" />
      </span>
      <h3 class="text-lg font-extrabold text-highlighted">No orders found</h3>
      <p class="max-w-sm text-xs text-muted sm:text-sm">
        {{
          selectedStatus === 'all'
            ? "You haven't placed any retail orders yet."
            : `You don't have any ${selectedStatus} orders.`
        }}
      </p>
      <UButton
        color="primary"
        variant="solid"
        size="lg"
        icon="i-mdi-storefront-outline"
        label="Start Shopping"
        to="/retail"
        class="mt-1 min-h-11 rounded-full px-6 font-extrabold"
      />
    </div>
    <!-- Orders List -->
    <div v-else class="space-y-4">
      <article
        v-for="order in filteredOrders"
        :key="order.order_id"
        class="overflow-hidden rounded-3xl border bg-default shadow-2xs"
        :class="
          order.tx_ref === confirmedRef ? 'border-2 border-success shadow-md' : 'border-default'
        "
      >
        <!-- Order Header Bar -->
        <div
          class="flex flex-wrap items-center justify-between gap-4 border-b border-default bg-elevated/40 px-4 py-3.5 sm:px-6"
        >
          <div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <div>
              <div class="text-muted">Order ID</div>
              <div class="font-mono font-extrabold text-highlighted">{{ order.order_id }}</div>
            </div>

            <USeparator orientation="vertical" class="hidden h-7 sm:block" />

            <div>
              <div class="text-muted">Placed On</div>
              <div class="font-semibold text-default">{{ formatOrderDate(order.created_at) }}</div>
            </div>

            <USeparator orientation="vertical" class="hidden h-7 sm:block" />

            <div>
              <div class="text-muted">Transaction Ref</div>
              <div class="font-mono font-semibold text-default">{{ order.tx_ref }}</div>
            </div>
          </div>

          <div class="flex items-center gap-3">
            <UBadge
              :color="getStatusColor(order.status)"
              variant="solid"
              size="sm"
              class="rounded-full font-extrabold uppercase"
            >
              {{ order.status }}
            </UBadge>
            <span class="text-base font-extrabold text-success sm:text-lg">
              {{ formatPrice(getOrderTotal(order)) }}
            </span>
          </div>
        </div>

        <!-- Order Body: Items + Shipping Details -->
        <div class="grid grid-cols-1 gap-5 p-4 sm:p-6 lg:grid-cols-12">
          <!-- Line Items (7 cols) -->
          <div class="space-y-3 lg:col-span-7">
            <div class="text-xs font-extrabold tracking-wider text-muted uppercase">
              Items ({{ order.order_items?.length ?? 0 }})
            </div>

            <div
              v-for="line in order.order_items"
              :key="line.id"
              class="space-y-2.5 rounded-2xl border border-default p-3.5"
            >
              <div class="flex items-center justify-between gap-3">
                <div class="flex min-w-0 flex-1 items-center gap-3">
                  <img
                    :src="line.items?.images?.[0] || '/store/bg-1.jpg'"
                    :alt="line.items?.name || 'Product Item'"
                    class="size-14 shrink-0 rounded-xl border border-default bg-white object-contain p-1"
                  />

                  <div class="min-w-0 flex-1">
                    <NuxtLink
                      :to="`/${line.items?.slug}`"
                      class="block truncate text-sm font-extrabold text-primary hover:underline"
                    >
                      {{ line.items?.name || 'Product Item' }}
                    </NuxtLink>
                    <div class="text-xs text-muted">
                      Qty: {{ line.quantity }} × {{ formatPrice(line.unit_price) }}
                    </div>
                  </div>
                </div>

                <div class="flex shrink-0 flex-col items-end gap-1">
                  <span class="text-sm font-extrabold text-highlighted">
                    {{ formatPrice(line.subtotal ?? line.quantity * line.unit_price) }}
                  </span>

                  <UBadge
                    v-if="line.fulfillment_status"
                    :color="getStatusColor(line.fulfillment_status)"
                    variant="outline"
                    size="xs"
                    class="rounded-full font-bold capitalize"
                  >
                    {{ line.fulfillment_status }}
                  </UBadge>

                  <div
                    v-if="line.selected_color || line.selected_size"
                    class="flex flex-wrap gap-1"
                  >
                    <UBadge v-if="line.selected_color" color="primary" variant="subtle" size="xs">
                      Color: {{ line.selected_color }}
                    </UBadge>
                    <UBadge v-if="line.selected_size" color="accent" variant="subtle" size="xs">
                      Size: {{ line.selected_size }}
                    </UBadge>
                  </div>
                </div>
              </div>

              <!-- Handover Verification PIN (visible while confirmed or shipped) -->
              <div
                v-if="
                  orderPinsMap[line.id] &&
                  (line.fulfillment_status?.toLowerCase() === 'confirmed' ||
                    line.fulfillment_status?.toLowerCase() === 'shipped')
                "
                class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/30 bg-primary/10 px-3.5 py-2.5 text-xs"
              >
                <div class="flex items-center gap-1.5 font-semibold text-default">
                  <UIcon name="i-mdi-shield-key-outline" class="size-4.5 shrink-0 text-primary" />
                  <span>Handover PIN (share only upon receiving item):</span>
                </div>

                <div class="flex items-center gap-2">
                  <span class="font-mono text-base font-extrabold tracking-widest text-primary">
                    {{ orderPinsMap[line.id] }}
                  </span>
                  <UButton
                    size="xs"
                    color="primary"
                    variant="soft"
                    icon="i-mdi-content-copy"
                    aria-label="Copy PIN"
                    class="min-h-8 min-w-8 justify-center rounded-full"
                    @click="copyPin(orderPinsMap[line.id]!)"
                  />
                </div>
              </div>

              <!-- Live Trove Rider Dispatch Tracker (for Express / Rider-dispatched items) -->
              <OrdersRiderDispatchTrackerCard
                v-if="order.order_id && line.id"
                vertical="retail"
                :source-order-id="order.order_id"
                :source-item-id="line.id"
              />

              <OrdersDeliveryDispute
                :order-id="order.order_id"
                :order-status="order.status"
                :line="line"
                :dispute="disputesByItemId[line.id] ?? null"
                @updated="refreshDisputes()"
              />
            </div>
          </div>

          <!-- Shipping & Payment Summary (5 cols) -->
          <div class="lg:col-span-5">
            <div
              class="h-full space-y-2.5 rounded-2xl border border-default bg-elevated/35 p-4 text-xs"
            >
              <div class="font-extrabold tracking-wider text-muted uppercase">
                Delivery Details
              </div>

              <template v-if="order.shipping_details">
                <div class="text-sm font-extrabold text-highlighted">
                  {{ order.shipping_details.fullName }}
                </div>
                <div class="flex items-center gap-1.5 text-default">
                  <UIcon name="i-mdi-phone-outline" class="size-4 text-primary" />
                  <span>{{ order.shipping_details.phone }}</span>
                </div>
                <div class="flex items-start gap-1.5 text-default">
                  <UIcon
                    name="i-mdi-map-marker-outline"
                    class="mt-0.5 size-4 shrink-0 text-primary"
                  />
                  <span>
                    {{ order.shipping_details.streetAddress }}, {{ order.shipping_details.city }}
                    <span v-if="resolveStateName(order.shipping_details)">
                      ({{ resolveStateName(order.shipping_details) }})
                    </span>
                  </span>
                </div>
                <p v-if="order.shipping_details.notes" class="text-muted italic">
                  Note: "{{ order.shipping_details.notes }}"
                </p>
              </template>
              <p v-else class="text-muted">No shipping details recorded for this order.</p>

              <USeparator class="my-2.5" />

              <div class="flex justify-between">
                <span class="text-muted">Paid At</span>
                <span class="font-semibold text-highlighted">
                  {{ formatOrderDate(order.paid_at) }}
                </span>
              </div>
              <div v-if="order.flw_ref" class="flex justify-between gap-2">
                <span class="shrink-0 text-muted">Flutterwave Ref</span>
                <span class="truncate font-mono font-semibold text-highlighted">
                  {{ order.flw_ref }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>
