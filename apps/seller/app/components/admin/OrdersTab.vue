<script setup lang="ts">
interface OrderRow {
  order_id: string
  total_amount: number
  status: string
  created_at: string
  profiles?: { full_name?: string | null; email?: string | null } | null
  order_items?: {
    id: string
    seller_id: string
    quantity: number
    unit_price: number
    subtotal?: number | null
    fulfillment_status: string
    items?: { name?: string | null } | null
  }[]
}

const emit = defineEmits<{
  'inspect-seller': [sellerId: string]
  mutated: []
}>()

const { openSellerInspector } = useSellerInspector()
const formatPrice = (price: number) => usePriceFormatter(price)
const requestHeaders = useRequestHeaders(['cookie'])

const search = ref('')
const paymentFilter = ref<'all' | 'paid' | 'pending'>('all')
const fulfillmentFilter = ref<'all' | 'awaiting_delivery' | 'delivered' | 'cancelled'>('all')
const busyId = ref<string | null>(null)

const {
  data: orders,
  status,
  refresh
} = await useAsyncData<OrderRow[]>(
  'admin-orders',
  () => $fetch<OrderRow[]>('/api/admin/orders', { headers: requestHeaders }),
  { default: () => [] }
)

const orderMetrics = computed(() => {
  const list = orders.value
  const paidOrders = list.filter(o => o.status === 'paid')
  const inEscrowCount = paidOrders.filter(o =>
    (o.order_items ?? []).some(
      i => i.fulfillment_status !== 'delivered' && i.fulfillment_status !== 'cancelled'
    )
  ).length
  const deliveredCount = paidOrders.filter(o =>
    (o.order_items ?? []).some(i => i.fulfillment_status === 'delivered')
  ).length

  return {
    paidCount: paidOrders.length,
    inEscrowCount,
    deliveredCount
  }
})

const filteredOrders = computed(() => {
  const q = search.value.trim().toLowerCase()
  return orders.value.filter(o => {
    if (paymentFilter.value !== 'all' && o.status !== paymentFilter.value) {
      return false
    }
    const items = o.order_items ?? []
    if (
      fulfillmentFilter.value === 'awaiting_delivery' &&
      !items.some(i => i.fulfillment_status !== 'delivered' && i.fulfillment_status !== 'cancelled')
    ) {
      return false
    }
    if (
      fulfillmentFilter.value === 'delivered' &&
      !items.some(i => i.fulfillment_status === 'delivered')
    ) {
      return false
    }
    if (
      fulfillmentFilter.value === 'cancelled' &&
      !items.some(i => i.fulfillment_status === 'cancelled')
    ) {
      return false
    }
    if (!q) {
      return true
    }
    return (
      o.order_id.toLowerCase().includes(q) ||
      (o.profiles?.full_name ?? '').toLowerCase().includes(q) ||
      (o.profiles?.email ?? '').toLowerCase().includes(q) ||
      items.some(i => (i.items?.name ?? '').toLowerCase().includes(q))
    )
  })
})

async function overrideItem(id: string, fulfillmentStatus: 'delivered' | 'cancelled') {
  busyId.value = id
  try {
    await $fetch(`/api/admin/orders/${id}`, {
      method: 'PATCH',
      body: { fulfillmentStatus }
    })
    notify({ message: `Order item marked as ${fulfillmentStatus}`, type: 'positive' })
    await refresh()
    emit('mutated')
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not update item',
      type: 'negative'
    })
  } finally {
    busyId.value = null
  }
}
</script>
<template>
  <div class="space-y-4">
    <!-- 3 Interactive Escrow Queue KPI Cards -->
    <div class="grid grid-cols-3 gap-2.5 sm:gap-4">
      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-primary/60"
        @click="
          () => {
            paymentFilter = paymentFilter === 'paid' ? 'all' : 'paid'
            fulfillmentFilter = 'all'
          }
        "
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Paid Orders</span>
          <UIcon name="i-mdi-cash-check" class="size-4 text-primary" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-highlighted sm:text-2xl">
          {{ orderMetrics.paidCount }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-warning/60"
        @click="
          fulfillmentFilter =
            fulfillmentFilter === 'awaiting_delivery' ? 'all' : 'awaiting_delivery'
        "
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>In Escrow</span>
          <UIcon name="i-mdi-shield-lock-outline" class="size-4 text-warning" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-warning sm:text-2xl">
          {{ orderMetrics.inEscrowCount }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-success/60"
        @click="fulfillmentFilter = fulfillmentFilter === 'delivered' ? 'all' : 'delivered'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>PIN Verified</span>
          <UIcon name="i-mdi-check-decagram-outline" class="size-4 text-success" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-success sm:text-2xl">
          {{ orderMetrics.deliveredCount }}
        </div>
      </button>
    </div>

    <!-- Filter & Search Toolbar -->
    <div
      class="grid grid-cols-1 gap-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:grid-cols-12"
    >
      <div class="sm:col-span-5">
        <UInput
          v-model="search"
          size="md"
          icon="i-mdi-magnify"
          placeholder="Search order ID, item, or buyer..."
          class="w-full"
        />
      </div>
      <div class="sm:col-span-3">
        <USelect
          v-model="paymentFilter"
          size="md"
          :items="[
            { label: 'All Payments', value: 'all' },
            { label: 'Paid Orders', value: 'paid' },
            { label: 'Pending Payment', value: 'pending' }
          ]"
          value-key="value"
          class="w-full"
        />
      </div>
      <div class="flex items-center gap-2 sm:col-span-4">
        <USelect
          v-model="fulfillmentFilter"
          size="md"
          :items="[
            { label: 'All Fulfillment Stages', value: 'all' },
            { label: 'In Escrow / Awaiting PIN', value: 'awaiting_delivery' },
            { label: 'PIN-Verified Delivered', value: 'delivered' },
            { label: 'Cancelled Items', value: 'cancelled' }
          ]"
          value-key="value"
          class="flex-1"
        />
        <UButton
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          aria-label="Refresh orders"
          class="min-h-10 min-w-10 justify-center rounded-xl"
          :loading="status === 'pending'"
          @click="refresh()"
        />
      </div>
    </div>

    <!-- Empty State -->
    <div
      v-if="filteredOrders.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-3xl border border-default bg-default p-14 text-center shadow-xs"
    >
      <UIcon name="i-mdi-package-variant-closed" class="size-11 text-muted" />
      <div class="text-base font-extrabold text-highlighted">No matching orders found</div>
      <p class="text-xs text-muted">Adjust your payment or fulfillment filters above.</p>
    </div>

    <!-- Orders & Escrow Items Cards -->
    <article
      v-for="o in filteredOrders"
      :key="o.order_id"
      class="space-y-3.5 rounded-3xl border border-default bg-default p-4 shadow-xs transition hover:border-primary/40 sm:p-5"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono text-sm font-extrabold text-primary">{{ o.order_id }}</span>
            <UBadge
              :color="o.status === 'paid' ? 'success' : 'warning'"
              variant="subtle"
              size="sm"
              class="font-extrabold uppercase"
            >
              {{ o.status }}
            </UBadge>
            <span class="text-base font-extrabold text-highlighted">
              {{ formatPrice(Number(o.total_amount)) }}
            </span>
          </div>
          <div class="text-xs text-muted">
            Buyer:
            <strong class="text-highlighted">{{
              o.profiles?.full_name || o.profiles?.email || 'Guest'
            }}</strong>
            • {{ new Date(o.created_at).toLocaleString('en-NG') }}
          </div>
        </div>
      </div>

      <div
        v-if="o.order_items?.length"
        class="divide-y divide-default rounded-2xl border border-default bg-elevated/40 px-3.5"
      >
        <div
          v-for="oi in o.order_items"
          :key="oi.id"
          class="flex flex-col justify-between gap-2.5 py-3 text-xs sm:flex-row sm:items-center"
        >
          <div class="space-y-0.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm font-extrabold text-highlighted">
                {{ oi.items?.name || 'Item' }} × {{ oi.quantity }}
              </span>
              <UBadge
                :color="
                  oi.fulfillment_status === 'delivered'
                    ? 'success'
                    : oi.fulfillment_status === 'cancelled'
                      ? 'error'
                      : 'warning'
                "
                variant="subtle"
                size="xs"
                class="font-bold uppercase"
              >
                {{ oi.fulfillment_status }}
              </UBadge>
            </div>
            <div class="text-muted">
              Line Subtotal:
              <strong class="text-highlighted">
                {{ formatPrice(Number(oi.subtotal ?? oi.quantity * oi.unit_price)) }}
              </strong>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <UButton
              size="md"
              color="neutral"
              variant="outline"
              label="Inspect Seller"
              icon="i-mdi-storefront-outline"
              class="min-h-10 rounded-full px-4 font-bold"
              @click="openSellerInspector(oi.seller_id)"
            />
            <UButton
              v-if="oi.fulfillment_status !== 'delivered' && oi.fulfillment_status !== 'cancelled'"
              size="md"
              color="success"
              variant="soft"
              icon="i-mdi-check-decagram-outline"
              label="Force Deliver"
              class="min-h-10 rounded-full px-4 font-extrabold"
              :loading="busyId === oi.id"
              @click="overrideItem(oi.id, 'delivered')"
            />
          </div>
        </div>
      </div>
    </article>
  </div>
</template>
