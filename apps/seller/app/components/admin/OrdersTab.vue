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
      (o.profiles?.email ?? '').toLowerCase().includes(q)
    )
  })
})

async function overrideItem(id: string, fulfillmentStatus: 'delivered' | 'cancelled') {
  busyId.value = id
  try {
    await $fetch(`/api/admin/orders/item/${id}`, {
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
  <div class="space-y-3">
    <div
      class="grid grid-cols-1 gap-2.5 rounded-2xl border border-default bg-default p-3.5 sm:grid-cols-12"
    >
      <div class="sm:col-span-5">
        <UInput
          v-model="search"
          size="md"
          icon="i-mdi-magnify"
          placeholder="Search order ID or buyer name/email..."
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
          round
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          :loading="status === 'pending'"
          @click="refresh()"
        />
      </div>
    </div>

    <div
      v-if="filteredOrders.length === 0"
      class="rounded-2xl border border-default bg-default p-12 text-center text-xs text-muted"
    >
      No matching orders found.
    </div>

    <article
      v-for="o in filteredOrders"
      :key="o.order_id"
      class="space-y-3 rounded-2xl border border-default bg-default p-4"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="flex items-center gap-2">
            <span class="font-mono text-sm font-extrabold text-primary">{{ o.order_id }}</span>
            <UBadge
              :color="o.status === 'paid' ? 'success' : 'warning'"
              variant="subtle"
              size="xs"
              class="uppercase"
            >
              {{ o.status }}
            </UBadge>
            <span class="text-sm font-bold text-highlighted">
              {{ formatPrice(Number(o.total_amount)) }}
            </span>
          </div>
          <div class="mt-0.5 text-xs text-muted">
            Buyer: <strong>{{ o.profiles?.full_name || o.profiles?.email || 'Guest' }}</strong> •
            {{ new Date(o.created_at).toLocaleString('en-NG') }}
          </div>
        </div>
      </div>

      <div
        v-if="o.order_items?.length"
        class="divide-y divide-default rounded-xl border border-default bg-muted/15 px-3"
      >
        <div
          v-for="oi in o.order_items"
          :key="oi.id"
          class="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
        >
          <div>
            <span class="font-bold text-highlighted">
              {{ oi.items?.name || 'Item' }} × {{ oi.quantity }}
            </span>
            <span class="text-muted">
              • {{ formatPrice(Number(oi.subtotal ?? oi.quantity * oi.unit_price)) }} • Status:
              <strong class="uppercase">{{ oi.fulfillment_status }}</strong>
            </span>
          </div>

          <div class="flex items-center gap-1.5">
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              label="Seller"
              icon="i-mdi-storefront-outline"
              @click="openSellerInspector(oi.seller_id)"
            />
            <UButton
              v-if="oi.fulfillment_status !== 'delivered' && oi.fulfillment_status !== 'cancelled'"
              size="xs"
              color="success"
              variant="outline"
              label="Force Deliver"
              class="rounded-full"
              :loading="busyId === oi.id"
              @click="overrideItem(oi.id, 'delivered')"
            />
          </div>
        </div>
      </div>
    </article>
  </div>
</template>
