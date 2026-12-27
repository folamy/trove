<script setup lang="ts">
interface SellerInspectorPayload {
  seller: {
    id: string
    business_name: string
    slug?: string | null
    phone?: string | null
    city?: string | null
    state?: string | null
    is_verified?: boolean | null
    payout_bank_name?: string | null
    payout_bank_code?: string | null
    payout_account_number?: string | null
    payout_account_name?: string | null
  }
  ownerProfile: {
    id: string
    full_name?: string | null
    email?: string | null
    phone_number?: string | null
  } | null
  balances: {
    inEscrow: number
    settledGross: number
    totalWithdrawn: number
    pendingPayouts: number
    availableBalance: number
  }
  orderItems: {
    id: string
    order_id: string
    quantity: number
    unit_price: number
    subtotal?: number | null
    fulfillment_status: string
    items?: { name?: string | null; slug?: string | null } | null
    orders?: {
      status?: string | null
      tx_ref?: string | null
      flw_ref?: string | null
      flw_transaction_id?: string | null
      created_at?: string | null
    } | null
  }[]
  rentalBookings: {
    id: string
    booking_code: string
    tx_ref?: string | null
    total_amount: number
    status: string
    payment_status: string
    start_at: string
    end_at: string
    rental_listings?: { title?: string | null; slug?: string | null } | null
    profiles?: { full_name?: string | null; email?: string | null } | null
  }[]
  payouts: {
    id: string
    amount: number
    reference: string
    bank_name: string
    account_number: string
    account_name: string
    status: string
    created_at: string
  }[]
}

const emit = defineEmits<{
  'update:open': [value: boolean]
  updated: []
}>()

const { inspectingSellerId, inspectorOpen } = useSellerInspector()

const formatPrice = (price: number) => usePriceFormatter(price)
const innerTab = ref<'overview' | 'orders' | 'rentals' | 'payouts'>('overview')
const loading = ref(false)
const actionBusyId = ref<string | null>(null)
const inspectorData = ref<SellerInspectorPayload | null>(null)

const orderSearch = ref('')
const orderFulfillmentFilter = ref<
  'all' | 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled'
>('all')
const orderPaymentFilter = ref<'all' | 'paid' | 'pending'>('all')

const rentalSearch = ref('')
const rentalStatusFilter = ref<
  'all' | 'pending' | 'confirmed' | 'active' | 'returned' | 'cancelled'
>('all')
const rentalPaymentFilter = ref<'all' | 'paid' | 'unpaid'>('all')

const filteredOrderItems = computed(() => {
  const list = inspectorData.value?.orderItems ?? []
  const q = orderSearch.value.trim().toLowerCase()

  return list.filter(oi => {
    if (
      orderFulfillmentFilter.value !== 'all' &&
      oi.fulfillment_status !== orderFulfillmentFilter.value
    ) {
      return false
    }
    if (orderPaymentFilter.value !== 'all' && oi.orders?.status !== orderPaymentFilter.value) {
      return false
    }
    if (!q) {
      return true
    }
    return (
      oi.order_id.toLowerCase().includes(q) ||
      (oi.items?.name ?? '').toLowerCase().includes(q) ||
      (oi.orders?.tx_ref ?? '').toLowerCase().includes(q) ||
      (oi.orders?.flw_ref ?? '').toLowerCase().includes(q) ||
      (oi.orders?.flw_transaction_id ?? '').toLowerCase().includes(q)
    )
  })
})

const filteredRentalBookings = computed(() => {
  const list = inspectorData.value?.rentalBookings ?? []
  const q = rentalSearch.value.trim().toLowerCase()

  return list.filter(rb => {
    if (rentalStatusFilter.value !== 'all' && rb.status !== rentalStatusFilter.value) {
      return false
    }
    if (rentalPaymentFilter.value !== 'all' && rb.payment_status !== rentalPaymentFilter.value) {
      return false
    }
    if (!q) {
      return true
    }
    return (
      rb.booking_code.toLowerCase().includes(q) ||
      (rb.tx_ref ?? '').toLowerCase().includes(q) ||
      (rb.rental_listings?.title ?? '').toLowerCase().includes(q) ||
      (rb.profiles?.full_name ?? '').toLowerCase().includes(q) ||
      (rb.profiles?.email ?? '').toLowerCase().includes(q)
    )
  })
})

async function fetchSellerDetails(id: string): Promise<SellerInspectorPayload> {
  return await $fetch<SellerInspectorPayload>(`/api/admin/seller/${id}`)
}

watch(
  () => [inspectorOpen.value, inspectingSellerId.value] as const,
  async ([isOpen, id]) => {
    if (!isOpen || !id) {
      return
    }
    innerTab.value = 'overview'
    orderSearch.value = ''
    orderFulfillmentFilter.value = 'all'
    orderPaymentFilter.value = 'all'
    rentalSearch.value = ''
    rentalStatusFilter.value = 'all'
    rentalPaymentFilter.value = 'all'

    loading.value = true
    try {
      inspectorData.value = await fetchSellerDetails(id)
    } catch (error) {
      notify({
        message: error instanceof Error ? error.message : 'Failed to load seller details',
        type: 'negative'
      })
    } finally {
      loading.value = false
    }
  },
  { immediate: true }
)

async function reloadInspector() {
  if (!inspectingSellerId.value) {
    return
  }
  inspectorData.value = await fetchSellerDetails(inspectingSellerId.value)
  emit('updated')
}

async function overrideOrderItem(id: string, fulfillmentStatus: 'delivered' | 'cancelled') {
  actionBusyId.value = id
  try {
    await $fetch(`/api/admin/orders/${id}`, {
      method: 'PATCH',
      body: { fulfillmentStatus }
    })
    notify({ message: `Order item marked as ${fulfillmentStatus}`, type: 'positive' })
    await reloadInspector()
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not update order item',
      type: 'negative'
    })
  } finally {
    actionBusyId.value = null
  }
}

async function overrideRental(id: string, status: 'returned' | 'cancelled') {
  actionBusyId.value = id
  try {
    await $fetch(`/api/admin/rentals/${id}`, {
      method: 'PATCH',
      body: { status }
    })
    notify({ message: `Rental booking marked as ${status}`, type: 'positive' })
    await reloadInspector()
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not update rental booking',
      type: 'negative'
    })
  } finally {
    actionBusyId.value = null
  }
}
</script>
<template>
  <USlideover
    v-model:open="inspectorOpen"
    :title="inspectorData?.seller.business_name || 'Merchant Inspector'"
    :description="inspectorData?.ownerProfile?.email || 'Full bank, escrow, order & rental audit'"
    :ui="{ content: 'max-w-3xl' }"
  >
    <template #body>
      <div v-if="loading" class="space-y-4">
        <USkeleton class="h-36 rounded-3xl" />
        <USkeleton class="h-12 rounded-2xl" />
        <USkeleton class="h-60 rounded-3xl" />
      </div>

      <div v-else-if="inspectorData" class="space-y-5">
        <!-- Dark Treasury & Escrow Summary Banner -->
        <div class="rounded-3xl bg-slate-950 p-4 text-white shadow-md sm:p-5">
          <div class="flex flex-wrap items-center justify-between gap-2 pb-3">
            <UBadge
              :color="inspectorData.seller.is_verified ? 'success' : 'warning'"
              variant="subtle"
              size="sm"
              :icon="
                inspectorData.seller.is_verified
                  ? 'i-mdi-check-decagram'
                  : 'i-mdi-shield-alert-outline'
              "
              :label="inspectorData.seller.is_verified ? 'Verified Merchant' : 'Unverified Store'"
              class="font-extrabold"
            />
            <span class="text-xs text-slate-400">
              {{
                [inspectorData.seller.city, inspectorData.seller.state]
                  .filter(Boolean)
                  .join(', ') || 'Nigeria'
              }}
            </span>
          </div>

          <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div class="rounded-2xl border border-emerald-400/30 bg-emerald-500/15 p-3">
              <div class="text-[11px] font-semibold text-emerald-300">Available</div>
              <div class="mt-0.5 truncate text-base font-extrabold text-emerald-400">
                {{ formatPrice(inspectorData.balances.availableBalance) }}
              </div>
            </div>

            <div class="rounded-2xl border border-white/15 bg-white/5 p-3">
              <div class="text-[11px] text-amber-300">In Escrow</div>
              <div class="mt-0.5 truncate text-base font-extrabold text-amber-400">
                {{ formatPrice(inspectorData.balances.inEscrow) }}
              </div>
            </div>

            <div class="rounded-2xl border border-white/15 bg-white/5 p-3">
              <div class="text-[11px] text-sky-300">Pending Payouts</div>
              <div class="mt-0.5 truncate text-base font-extrabold text-sky-400">
                {{ formatPrice(inspectorData.balances.pendingPayouts) }}
              </div>
            </div>

            <div class="rounded-2xl border border-white/15 bg-white/5 p-3">
              <div class="text-[11px] text-slate-300">Total Paid Out</div>
              <div class="mt-0.5 truncate text-base font-extrabold text-white">
                {{ formatPrice(inspectorData.balances.totalWithdrawn) }}
              </div>
            </div>
          </div>
        </div>

        <!-- Touch-Friendly Inner Navigation Tabs -->
        <div class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <UButton
            size="md"
            :color="innerTab === 'overview' ? 'primary' : 'neutral'"
            :variant="innerTab === 'overview' ? 'solid' : 'outline'"
            label="Bank & Store"
            class="min-h-10 justify-center rounded-full px-4 font-bold"
            @click="innerTab = 'overview'"
          />
          <UButton
            size="md"
            :color="innerTab === 'payouts' ? 'primary' : 'neutral'"
            :variant="innerTab === 'payouts' ? 'solid' : 'outline'"
            :label="`Withdrawals (${inspectorData.payouts.length})`"
            class="min-h-10 justify-center rounded-full px-4 font-bold"
            @click="innerTab = 'payouts'"
          />
          <UButton
            size="md"
            :color="innerTab === 'orders' ? 'primary' : 'neutral'"
            :variant="innerTab === 'orders' ? 'solid' : 'outline'"
            :label="`Orders (${inspectorData.orderItems.length})`"
            class="min-h-10 justify-center rounded-full px-4 font-bold"
            @click="innerTab = 'orders'"
          />
          <UButton
            size="md"
            :color="innerTab === 'rentals' ? 'primary' : 'neutral'"
            :variant="innerTab === 'rentals' ? 'solid' : 'outline'"
            :label="`Rentals (${inspectorData.rentalBookings.length})`"
            class="min-h-10 justify-center rounded-full px-4 font-bold"
            @click="innerTab = 'rentals'"
          />
        </div>

        <!-- TAB A: BANK DETAILS & STORE PROFILE -->
        <div v-if="innerTab === 'overview'" class="space-y-4">
          <div
            class="space-y-3 rounded-3xl border border-default bg-default p-4 text-xs shadow-2xs"
          >
            <div class="flex items-center justify-between border-b border-default pb-2.5">
              <span class="text-sm font-extrabold text-highlighted">Saved Payout Bank Account</span>
              <UBadge
                :color="inspectorData.seller.payout_account_number ? 'success' : 'warning'"
                variant="subtle"
                size="sm"
                :label="inspectorData.seller.payout_account_number ? 'Configured' : 'Not Set'"
                class="font-bold"
              />
            </div>

            <div
              v-if="inspectorData.seller.payout_account_number"
              class="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2"
            >
              <div>
                <span class="text-muted">Bank Name:</span>
                <div class="mt-0.5 font-extrabold text-highlighted">
                  {{ inspectorData.seller.payout_bank_name }} ({{
                    inspectorData.seller.payout_bank_code || 'N/A'
                  }})
                </div>
              </div>
              <div>
                <span class="text-muted">Account Number:</span>
                <div class="mt-0.5 font-mono text-base font-extrabold text-primary">
                  {{ inspectorData.seller.payout_account_number }}
                </div>
              </div>
              <div class="sm:col-span-2">
                <span class="text-muted">Account Holder Name:</span>
                <div class="mt-0.5 font-extrabold text-highlighted">
                  {{ inspectorData.seller.payout_account_name }}
                </div>
              </div>
            </div>
            <p v-else class="text-muted">
              This merchant has not saved a payout bank account yet.
            </p>
          </div>

          <div
            class="space-y-3 rounded-3xl border border-default bg-default p-4 text-xs shadow-2xs"
          >
            <div class="border-b border-default pb-2.5 text-sm font-extrabold text-highlighted">
              Owner Contact & Store Metadata
            </div>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <span class="text-muted">Owner Name:</span>
                <div class="mt-0.5 font-bold text-highlighted">
                  {{ inspectorData.ownerProfile?.full_name || 'N/A' }}
                </div>
              </div>
              <div>
                <span class="text-muted">Owner Email:</span>
                <div class="mt-0.5 font-bold text-highlighted">
                  {{ inspectorData.ownerProfile?.email || 'N/A' }}
                </div>
              </div>
              <div>
                <span class="text-muted">Phone Number:</span>
                <div class="mt-0.5 font-bold text-highlighted">
                  {{
                    inspectorData.ownerProfile?.phone_number || inspectorData.seller.phone || 'N/A'
                  }}
                </div>
              </div>
              <div>
                <span class="text-muted">Location:</span>
                <div class="mt-0.5 font-bold text-highlighted">
                  {{
                    [inspectorData.seller.city, inspectorData.seller.state]
                      .filter(Boolean)
                      .join(', ') || 'Nigeria'
                  }}
                </div>
              </div>
            </div>
          </div>
        </div>
        <!-- TAB B: PAYOUT LEDGER -->
        <div v-else-if="innerTab === 'payouts'" class="space-y-3">
          <p v-if="inspectorData.payouts.length === 0" class="py-10 text-center text-xs text-muted">
            No withdrawal requests from this merchant.
          </p>
          <div
            v-for="p in inspectorData.payouts"
            :key="p.id"
            class="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-default bg-default p-4 text-xs shadow-2xs"
          >
            <div class="space-y-1">
              <div class="text-sm font-extrabold text-highlighted">
                {{ formatPrice(Number(p.amount)) }} •
                <span class="font-mono text-xs font-normal text-muted">{{ p.reference }}</span>
              </div>
              <div class="text-muted">
                {{ p.bank_name }} — {{ p.account_number }} ({{ p.account_name }})
              </div>
              <div class="text-[11px] text-dimmed">
                {{ new Date(p.created_at).toLocaleString() }}
              </div>
            </div>

            <UBadge
              :color="
                p.status === 'paid' ? 'success' : p.status === 'rejected' ? 'error' : 'warning'
              "
              variant="subtle"
              size="sm"
              class="font-extrabold uppercase"
            >
              {{ p.status }}
            </UBadge>
          </div>
        </div>

        <!-- TAB C: RETAIL ORDER ITEMS (WITH SEARCH & FULFILLMENT FILTERS) -->
        <div v-else-if="innerTab === 'orders'" class="space-y-3">
          <div
            class="grid grid-cols-1 gap-2.5 rounded-2xl border border-default bg-elevated/40 p-3 sm:grid-cols-12"
          >
            <div class="sm:col-span-5">
              <UInput
                v-model="orderSearch"
                size="md"
                icon="i-mdi-magnify"
                placeholder="Order ID, tx_ref, flw_ref or item..."
                class="w-full"
              />
            </div>
            <div class="sm:col-span-4">
              <USelect
                v-model="orderFulfillmentFilter"
                size="md"
                :items="[
                  { label: 'All Fulfillment', value: 'all' },
                  { label: 'Pending', value: 'pending' },
                  { label: 'Processing', value: 'processing' },
                  { label: 'Shipped', value: 'shipped' },
                  { label: 'Delivered (PIN)', value: 'delivered' },
                  { label: 'Cancelled', value: 'cancelled' }
                ]"
                value-key="value"
                class="w-full"
              />
            </div>
            <div class="sm:col-span-3">
              <USelect
                v-model="orderPaymentFilter"
                size="md"
                :items="[
                  { label: 'All Payments', value: 'all' },
                  { label: 'Paid', value: 'paid' },
                  { label: 'Pending', value: 'pending' }
                ]"
                value-key="value"
                class="w-full"
              />
            </div>
          </div>

          <p v-if="filteredOrderItems.length === 0" class="py-10 text-center text-xs text-muted">
            No matching retail order items found.
          </p>

          <div
            v-for="oi in filteredOrderItems"
            :key="oi.id"
            class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-default bg-default p-4 text-xs shadow-2xs"
          >
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-sm font-extrabold text-highlighted">
                  {{ oi.items?.name || 'Item' }} × {{ oi.quantity }}
                </span>
                <UBadge
                  :color="oi.orders?.status === 'paid' ? 'success' : 'warning'"
                  variant="subtle"
                  size="xs"
                  class="font-bold uppercase"
                >
                  {{ oi.orders?.status || 'pending' }}
                </UBadge>
                <UBadge
                  :color="
                    oi.fulfillment_status === 'delivered'
                      ? 'success'
                      : oi.fulfillment_status === 'cancelled'
                        ? 'error'
                        : 'info'
                  "
                  variant="outline"
                  size="xs"
                  class="font-bold uppercase"
                >
                  {{ oi.fulfillment_status }}
                </UBadge>
              </div>
              <div class="text-muted">
                Order
                <span class="font-mono font-semibold text-highlighted">{{ oi.order_id }}</span> •
                <strong class="text-primary">
                  {{ formatPrice(Number(oi.subtotal ?? oi.quantity * oi.unit_price)) }}
                </strong>
              </div>
              <div
                v-if="oi.orders?.tx_ref || oi.orders?.flw_ref"
                class="font-mono text-[11px] text-dimmed"
              >
                <span v-if="oi.orders?.tx_ref">tx_ref: {{ oi.orders.tx_ref }}</span>
                <span v-if="oi.orders?.flw_ref"> • flw_ref: {{ oi.orders.flw_ref }}</span>
              </div>
            </div>

            <div
              v-if="oi.fulfillment_status !== 'delivered' && oi.fulfillment_status !== 'cancelled'"
              class="flex gap-2"
            >
              <UButton
                size="md"
                color="success"
                variant="soft"
                label="Force Deliver"
                class="min-h-10 rounded-full px-4 font-bold"
                :loading="actionBusyId === oi.id"
                @click="overrideOrderItem(oi.id, 'delivered')"
              />
              <UButton
                size="md"
                color="error"
                variant="ghost"
                label="Cancel"
                class="min-h-10 rounded-full px-3 font-bold"
                :loading="actionBusyId === oi.id"
                @click="overrideOrderItem(oi.id, 'cancelled')"
              />
            </div>
          </div>
        </div>
        <!-- TAB D: RENTAL BOOKINGS (WITH SEARCH & STATUS FILTERS) -->
        <div v-else class="space-y-3">
          <div
            class="grid grid-cols-1 gap-2.5 rounded-2xl border border-default bg-elevated/40 p-3 sm:grid-cols-12"
          >
            <div class="sm:col-span-5">
              <UInput
                v-model="rentalSearch"
                size="md"
                icon="i-mdi-magnify"
                placeholder="Booking code, tx_ref, title or renter..."
                class="w-full"
              />
            </div>
            <div class="sm:col-span-4">
              <USelect
                v-model="rentalStatusFilter"
                size="md"
                :items="[
                  { label: 'All Statuses', value: 'all' },
                  { label: 'Pending', value: 'pending' },
                  { label: 'Confirmed', value: 'confirmed' },
                  { label: 'Active', value: 'active' },
                  { label: 'Returned', value: 'returned' },
                  { label: 'Cancelled', value: 'cancelled' }
                ]"
                value-key="value"
                class="w-full"
              />
            </div>
            <div class="sm:col-span-3">
              <USelect
                v-model="rentalPaymentFilter"
                size="md"
                :items="[
                  { label: 'All Payments', value: 'all' },
                  { label: 'Paid', value: 'paid' },
                  { label: 'Unpaid', value: 'unpaid' }
                ]"
                value-key="value"
                class="w-full"
              />
            </div>
          </div>

          <p
            v-if="filteredRentalBookings.length === 0"
            class="py-10 text-center text-xs text-muted"
          >
            No matching rental bookings found.
          </p>

          <div
            v-for="rb in filteredRentalBookings"
            :key="rb.id"
            class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-default bg-default p-4 text-xs shadow-2xs"
          >
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-sm font-extrabold text-highlighted">
                  {{ rb.rental_listings?.title || 'Rental' }}
                </span>
                <span class="font-mono text-muted">({{ rb.booking_code }})</span>
                <UBadge
                  :color="rb.payment_status === 'paid' ? 'success' : 'warning'"
                  variant="subtle"
                  size="xs"
                  class="font-bold uppercase"
                >
                  {{ rb.payment_status }}
                </UBadge>
                <UBadge color="secondary" variant="outline" size="xs" class="font-bold uppercase">
                  {{ rb.status }}
                </UBadge>
              </div>
              <div class="text-muted">
                Renter:
                <strong class="text-highlighted">
                  {{ rb.profiles?.full_name || rb.profiles?.email || 'Renter' }}
                </strong>
                • <strong class="text-primary">{{ formatPrice(Number(rb.total_amount)) }}</strong>
              </div>
              <div v-if="rb.tx_ref" class="font-mono text-[11px] text-dimmed">
                tx_ref: {{ rb.tx_ref }}
              </div>
            </div>

            <div v-if="rb.status !== 'returned' && rb.status !== 'cancelled'" class="flex gap-2">
              <UButton
                size="md"
                color="secondary"
                variant="soft"
                label="Mark Returned"
                class="min-h-10 rounded-full px-4 font-bold"
                :loading="actionBusyId === rb.id"
                @click="overrideRental(rb.id, 'returned')"
              />
              <UButton
                size="md"
                color="error"
                variant="ghost"
                label="Cancel"
                class="min-h-10 rounded-full px-3 font-bold"
                :loading="actionBusyId === rb.id"
                @click="overrideRental(rb.id, 'cancelled')"
              />
            </div>
          </div>
        </div>
      </div>
    </template>
  </USlideover>
</template>
