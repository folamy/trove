<script setup lang="ts">
import type {
  FulfillmentFilter,
  SellerOrderItemWithDetails,
  SellerOrdersPagination
} from '~/composables/useSellerOrders'

type OrderListRow = (typeof orderItems.value)[number]

definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

const { pageTitle, setPageTitle } = usePageTitle()
useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'Orders & Fulfillment',
    caption: 'Confirm incoming paid orders, inspect delivery details, and verify handover PINs'
  })
})

const googleMapsUrl = computed(() => {
  const s = activeShipping.value as ShippingDetails & {
    dropoffLat?: number | null
    dropoffLng?: number | null
  }
  const dest =
    s?.dropoffLat != null && s?.dropoffLng != null
      ? `${s.dropoffLat},${s.dropoffLng}`
      : [s?.streetAddress, s?.city, s?.state].filter(Boolean).join(', ')

  if (!dest) {
    return ''
  }

  const url = new URL('https://google.com')
  url.pathname = '/maps/search/'
  url.searchParams.set('api', '1')
  url.searchParams.set('query', dest)
  return url.toString()
})

async function copyShippingAddress() {
  if (!import.meta.client) {
    return
  }
  const s = activeShipping.value
  const formatted = [s.fullName, s.phone, s.streetAddress, s.city, s.state]
    .filter(Boolean)
    .join(' • ')
  await navigator.clipboard.writeText(formatted)
  notify({ message: 'Delivery address copied to clipboard', type: 'positive' })
}

const {
  orderItems,
  status,
  refresh,
  filter,
  search,
  pagination,
  stats,
  updatingIds,
  onTableRequest,
  updateFulfillmentStatus
} = useSellerOrders()

const supabase = useSupabaseClient()

const showShippingDialog = ref(false)
const selectedOrderItem = shallowRef<OrderListRow | null>(null)
const activeShipping = computed(() => getShippingInfo(selectedOrderItem.value))

const showPinModal = ref(false)
const pinTargetRow = shallowRef<OrderListRow | null>(null)
const pinDigits = ref<number[]>([])
const verifyingPin = ref(false)

const user = useSupabaseUser()
const sellerUid = computed(() => user.value?.sub ?? user.value?.id ?? null)

const filterOptions: { label: string; value: FulfillmentFilter }[] = [
  { label: 'All Paid', value: 'all' },
  { label: 'To Confirm', value: 'pending' },
  { label: 'Confirmed', value: 'confirmed' },
  { label: 'Shipped', value: 'shipped' },
  { label: 'Delivered', value: 'delivered' }
]

const currentPage = computed({
  get: () => pagination.value.page,
  set: (val: number) => {
    const next: SellerOrdersPagination = {
      ...pagination.value,
      page: val
    }
    onTableRequest({ pagination: next })
  }
})

function getThumbnail(row: SellerOrderItemWithDetails): string {
  const imgs = row.items?.images
  if (Array.isArray(imgs) && typeof imgs[0] === 'string' && imgs[0]) {
    return imgs[0]
  }
  return '/store/bg-1.jpg'
}

function getShippingInfo(row: OrderListRow | null | undefined): ShippingDetails {
  const details = (row?.orders?.shipping_details ?? {}) as Record<string, unknown>
  return details as unknown as ShippingDetails
}

type BadgeColor =
  | 'primary'
  | 'secondary'
  | 'accent'
  | 'info'
  | 'success'
  | 'warning'
  | 'error'
  | 'neutral'

function getStatusColor(st: string | null): BadgeColor {
  switch (st) {
    case 'confirmed': {
      return 'info'
    }
    case 'shipped': {
      return 'primary'
    }
    case 'delivered': {
      return 'success'
    }
    case 'cancelled': {
      return 'error'
    }
    default: {
      return 'warning'
    }
  }
}

function getStepIndex(st: string | null): number {
  if (st === 'delivered') {
    return 4
  }
  if (st === 'shipped') {
    return 3
  }
  if (st === 'confirmed') {
    return 2
  }
  return 1
}

function getNextAction(st: string | null): {
  label: string
  next: 'confirmed' | 'shipped' | 'delivered'
  color: BadgeColor
  icon: string
} | null {
  if (!st || st === 'pending') {
    return {
      label: 'Confirm Order',
      next: 'confirmed',
      color: 'info',
      icon: 'i-mdi-check-circle-outline'
    }
  }
  if (st === 'confirmed') {
    return {
      label: 'Mark Shipped',
      next: 'shipped',
      color: 'primary',
      icon: 'i-mdi-truck-fast-outline'
    }
  }
  if (st === 'shipped') {
    return {
      label: 'Verify Handover PIN',
      next: 'delivered',
      color: 'success',
      icon: 'i-mdi-shield-check-outline'
    }
  }
  return null
}

const formatPrice = (price: number) => usePriceFormatter(price)

function inspectShipping(row: SellerOrderItemWithDetails) {
  selectedOrderItem.value = row
  showShippingDialog.value = true
}

function handleFulfillmentClick(
  row: OrderListRow,
  nextStatus: 'confirmed' | 'shipped' | 'delivered'
) {
  if (nextStatus === 'delivered') {
    pinTargetRow.value = row
    pinDigits.value = []
    showPinModal.value = true
    return
  }
  updateFulfillmentStatus(row.id, nextStatus)
}

async function submitDeliveryPin() {
  if (!pinTargetRow.value) {
    return
  }
  const code = pinDigits.value.join('')
  if (code.length !== 6) {
    notify({ message: 'Please enter all 6 digits of the buyer PIN', type: 'warning' })
    return
  }

  verifyingPin.value = true
  try {
    const { data: verified, error } = await supabase.rpc('verify_order_item_delivery', {
      p_order_item_id: pinTargetRow.value.id,
      p_pin: code
    })

    if (error) {
      throw error
    }

    if (!verified) {
      notify({
        message: 'Incorrect delivery PIN. Ask the buyer to verify their code.',
        type: 'negative'
      })
      return
    }

    notify({ message: 'Delivery verified and marked as Delivered!', type: 'positive' })
    showPinModal.value = false
    await refresh()
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not verify delivery PIN'
    notify({ message: msg, type: 'negative' })
  } finally {
    verifyingPin.value = false
  }
}

const { data: sellerDisputes, refresh: refreshDisputes } = await useAsyncData(
  () => `seller-order-disputes-${sellerUid.value ?? 'anon'}`,
  async () => {
    if (!sellerUid.value) {
      return []
    }
    const { data } = await supabase
      .from('order_disputes')
      .select('*')
      .eq('seller_id', sellerUid.value)

    return data ?? []
  },
  { default: () => [], watch: [sellerUid] }
)

const disputesByOrderItemId = computed(() =>
  Object.fromEntries(sellerDisputes.value.map(d => [d.order_item_id, d]))
)
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <!-- Dark Fulfillment Command Header -->
    <section
      class="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7"
    >
      <div class="flex flex-col justify-between gap-x-0 gap-y-4 lg:flex-row lg:items-center">
        <div class="space-y-1.5 w-fit">
          <UBadge
            color="primary"
            variant="subtle"
            size="sm"
            icon="i-mdi-truck-delivery-outline"
            label="RETAIL FULFILLMENT DESK"
            class="font-extrabold"
          />
          <h2 class="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Orders & Dispatch Pipeline
          </h2>
          <p class="max-w-xl text-xs text-slate-300 sm:text-sm">
            Tap any stage card below to filter incoming orders, inspect buyer addresses, and verify
            6-digit handover PINs.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-y-2.5 gap-x-2">
          <UButton
            size="lg"
            color="neutral"
            variant="solid"
            icon="i-mdi-refresh"
            label="Sync Orders"
            class="min-h-11 rounded-2xl bg-white/15 px-4 font-bold text-white hover:bg-white/25"
            :loading="status === 'pending'"
            @click="refresh()"
          />
          <UButton
            size="lg"
            color="primary"
            variant="solid"
            icon="i-mdi-plus"
            label="Add Product"
            to="/store/products/new"
            class="min-h-11 flex-1 justify-center rounded-2xl px-5 font-extrabold sm:flex-initial"
          />
        </div>
      </div>

      <!-- 4 Interactive Stage Filter Tiles -->
      <div class="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3.5">
        <button
          type="button"
          class="rounded-2xl border p-3.5 text-left transition sm:p-4"
          :class="
            filter === 'pending'
              ? 'border-amber-400 bg-amber-500/20'
              : 'border-white/15 bg-white/5 hover:bg-white/10'
          "
          @click="filter = filter === 'pending' ? 'all' : 'pending'"
        >
          <div class="text-[11px] font-semibold text-amber-300 sm:text-xs">1. To Confirm</div>
          <div class="mt-1 text-2xl font-extrabold text-amber-400">{{ stats.pending }}</div>
        </button>

        <button
          type="button"
          class="rounded-2xl border p-3.5 text-left transition sm:p-4"
          :class="
            filter === 'confirmed'
              ? 'border-sky-400 bg-sky-500/20'
              : 'border-white/15 bg-white/5 hover:bg-white/10'
          "
          @click="filter = filter === 'confirmed' ? 'all' : 'confirmed'"
        >
          <div class="text-[11px] font-semibold text-sky-300 sm:text-xs">2. Confirmed</div>
          <div class="mt-1 text-2xl font-extrabold text-sky-400">{{ stats.confirmed }}</div>
        </button>

        <button
          type="button"
          class="rounded-2xl border p-3.5 text-left transition sm:p-4"
          :class="
            filter === 'shipped'
              ? 'border-primary bg-primary/20'
              : 'border-white/15 bg-white/5 hover:bg-white/10'
          "
          @click="filter = filter === 'shipped' ? 'all' : 'shipped'"
        >
          <div class="text-[11px] font-semibold text-slate-200 sm:text-xs">3. Shipped</div>
          <div class="mt-1 text-2xl font-extrabold text-white">{{ stats.shipped }}</div>
        </button>

        <button
          type="button"
          class="rounded-2xl border p-3.5 text-left transition sm:p-4"
          :class="
            filter === 'delivered'
              ? 'border-emerald-400 bg-emerald-500/20'
              : 'border-white/15 bg-white/5 hover:bg-white/10'
          "
          @click="filter = filter === 'delivered' ? 'all' : 'delivered'"
        >
          <div class="text-[11px] font-semibold text-emerald-300 sm:text-xs">4. Delivered</div>
          <div class="mt-1 text-2xl font-extrabold text-emerald-400">{{ stats.delivered }}</div>
        </button>
      </div>
    </section>

    <!-- Search & Filter Pills -->
    <section
      class="flex flex-col justify-between gap-3 rounded-3xl border border-default bg-default p-4 shadow-xs lg:flex-row lg:items-center"
    >
      <div class="flex flex-wrap gap-2">
        <UButton
          v-for="opt in filterOptions"
          :key="opt.value"
          size="md"
          :color="filter === opt.value ? 'primary' : 'neutral'"
          :variant="filter === opt.value ? 'solid' : 'outline'"
          :label="opt.label"
          class="min-h-10 rounded-full px-4 font-bold"
          @click="filter = opt.value"
        />
      </div>

      <UInput
        v-model="search"
        size="md"
        icon="i-mdi-magnify"
        placeholder="Search Order ID, product, or buyer..."
        class="w-full lg:w-72"
      >
        <template v-if="search" #trailing>
          <UButton
            round
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-mdi-close"
            aria-label="Clear search"
            @click="search = ''"
          />
        </template>
      </UInput>
    </section>

    <!-- Loading Skeletons -->
    <div v-if="status === 'pending'" class="space-y-3">
      <USkeleton v-for="n in 4" :key="n" class="h-36 rounded-3xl" />
    </div>

    <!-- Empty State -->
    <div
      v-else-if="orderItems.length === 0"
      class="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-default bg-default px-4 py-16 text-center"
    >
      <UIcon name="i-mdi-clipboard-check-outline" class="size-12 text-primary" />
      <h3 class="text-base font-extrabold text-highlighted">No orders in this view</h3>
      <p class="max-w-sm text-xs text-muted">
        Paid customer orders containing your products will appear here automatically.
      </p>
    </div>

    <!-- Orders Fulfillment Cards -->
    <div v-else class="space-y-4">
      <article
        v-for="row in orderItems"
        :key="row.id"
        class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs transition hover:border-primary/40 sm:p-5"
      >
        <!-- Top Row: Image, Product Info & Subtotal -->
        <div class="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div class="flex min-w-0 flex-1 items-start gap-3.5">
            <img
              :src="getThumbnail(row)"
              :alt="row.items?.name || 'Product'"
              class="size-16 shrink-0 rounded-2xl border border-default bg-white object-contain p-1 sm:size-18"
            />

            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono text-xs font-extrabold text-primary sm:text-sm">
                  #{{ row.order_id.slice(0, 8) }}
                </span>
                <span class="text-xs text-muted">{{ formatOrderDate(row.created_at) }}</span>
                <UBadge
                  :color="getStatusColor(row.fulfillment_status)"
                  variant="solid"
                  size="xs"
                  class="font-extrabold uppercase"
                >
                  {{ row.fulfillment_status || 'pending' }}
                </UBadge>
              </div>

              <div class="truncate text-sm font-extrabold text-highlighted sm:text-base">
                {{ row.items?.name || 'Product' }}
              </div>

              <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span class="font-semibold text-highlighted">
                  {{ row.quantity }} × {{ formatPrice(row.unit_price) }}
                </span>
                <UBadge v-if="row.selected_color" color="primary" variant="subtle" size="xs">
                  Color: {{ row.selected_color }}
                </UBadge>
                <UBadge v-if="row.selected_size" color="accent" variant="subtle" size="xs">
                  Size: {{ row.selected_size }}
                </UBadge>
              </div>
            </div>
          </div>

          <div class="flex items-center justify-between gap-3 lg:flex-col lg:items-end lg:gap-1">
            <span class="text-xs text-muted lg:hidden">Line Total</span>
            <span class="text-base font-extrabold text-highlighted sm:text-lg">
              {{ formatPrice((row.unit_price ?? 0) * (row.quantity ?? 1)) }}
            </span>
          </div>
        </div>

        <!-- 4-Step Visual Progress Bar -->
        <div
          v-if="row.fulfillment_status !== 'cancelled'"
          class="grid grid-cols-4 gap-1.5 rounded-2xl bg-elevated/50 p-2"
        >
          <div
            v-for="(stepLabel, idx) in ['1. Paid', '2. Confirmed', '3. Shipped', '4. Delivered']"
            :key="stepLabel"
            class="rounded-xl py-1.5 text-center text-[11px] font-bold transition"
            :class="
              getStepIndex(row.fulfillment_status) >= idx + 1
                ? 'bg-primary text-white shadow-2xs'
                : 'text-muted'
            "
          >
            {{ stepLabel }}
          </div>
        </div>

        <!-- Bottom Action Bar: Buyer Address Pill + Primary Next Step Button -->
        <div
          class="flex flex-col gap-2.5 border-t border-default pt-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <UButton
            size="md"
            color="neutral"
            variant="soft"
            icon="i-mdi-map-marker-radius-outline"
            :label="`${getShippingInfo(row).fullName} • ${getShippingInfo(row).city || getShippingInfo(row).state}`"
            class="min-h-11 justify-start rounded-2xl px-4 font-bold"
            @click="inspectShipping(row)"
          />

          <UButton
            v-if="getNextAction(row.fulfillment_status)"
            size="lg"
            :color="getNextAction(row.fulfillment_status)!.color"
            variant="solid"
            :icon="getNextAction(row.fulfillment_status)!.icon"
            :label="getNextAction(row.fulfillment_status)!.label"
            :loading="updatingIds[row.id]"
            class="min-h-11 justify-center rounded-2xl px-5 font-extrabold"
            @click="handleFulfillmentClick(row, getNextAction(row.fulfillment_status)!.next)"
          />
          <UBadge
            v-else
            color="success"
            variant="subtle"
            size="md"
            icon="i-mdi-check-decagram"
            label="Completed & Verified"
            class="justify-center rounded-full px-4 py-1.5 font-bold"
          />
        </div>

        <OrdersSellerDisputeBanner
          v-if="disputesByOrderItemId[row.id]"
          :dispute="disputesByOrderItemId[row.id]!"
          @updated="refreshDisputes()"
        />
      </article>
    </div>

    <!-- Pagination -->
    <div v-if="pagination.rowsNumber > pagination.rowsPerPage" class="flex justify-center pt-2">
      <UPagination
        v-model:page="currentPage"
        :total="pagination.rowsNumber"
        :items-per-page="pagination.rowsPerPage"
      />
    </div>

    <!-- Buyer Delivery Details Modal -->
    <UModal
      v-model:open="showShippingDialog"
      :title="`Delivery Details • #${selectedOrderItem?.order_id.slice(0, 8) ?? ''}`"
    >
      <template #body>
        <div v-if="selectedOrderItem" class="space-y-4 text-sm">
          <div class="rounded-2xl border border-default bg-elevated/40 p-3.5">
            <div class="text-xs text-muted">Recipient</div>
            <div class="text-base font-extrabold text-highlighted">
              {{ activeShipping.fullName }}
            </div>
            <a
              :href="`tel:${activeShipping.phone}`"
              class="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
            >
              <UIcon name="i-mdi-phone" class="size-4" />
              <span>{{ activeShipping.phone }}</span>
            </a>
          </div>

          <div class="space-y-2 px-1">
            <div>
              <div class="text-xs text-muted">State & City / LGA</div>
              <div class="font-semibold text-highlighted">
                {{ activeShipping.state }}
                <template v-if="activeShipping.city"> — {{ activeShipping.city }}</template>
              </div>
            </div>
            <div>
              <div class="text-xs text-muted">Street Address / Landmark</div>
              <div class="text-default">{{ activeShipping.streetAddress }}</div>
            </div>
            <div v-if="activeShipping.notes">
              <div class="text-xs text-muted">Delivery Notes</div>
              <div class="rounded-xl bg-warning/10 p-2.5 text-xs text-warning italic">
                "{{ activeShipping.notes }}"
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <UButton
              v-if="activeShipping.phone"
              :href="`tel:${activeShipping.phone}`"
              block
              size="lg"
              color="primary"
              variant="solid"
              icon="i-mdi-phone-outgoing"
              label="Call Recipient"
              class="min-h-11 rounded-2xl font-extrabold"
            />
            <UButton
              type="button"
              block
              size="lg"
              color="neutral"
              variant="outline"
              icon="i-mdi-content-copy"
              label="Copy Address"
              class="min-h-11 rounded-2xl font-bold"
              @click="copyShippingAddress"
            />
          </div>

          <UButton
            v-if="googleMapsUrl"
            :href="googleMapsUrl"
            target="_blank"
            rel="noopener noreferrer"
            block
            size="md"
            color="info"
            variant="soft"
            icon="i-mdi-google-maps"
            label="Open Drop-Off in Google Maps"
            class="min-h-10 rounded-2xl font-bold"
          />
        </div>
      </template>
    </UModal>

    <!-- 6-Digit Handover PIN Modal -->
    <UModal v-model:open="showPinModal" title="Verify Buyer Delivery PIN">
      <template #body>
        <form class="space-y-4 text-center" @submit.prevent="submitDeliveryPin">
          <p class="text-xs leading-relaxed text-muted">
            Ask
            <strong class="text-highlighted">{{ getShippingInfo(pinTargetRow).fullName }}</strong>
            for their 6-digit Trove Handover PIN to confirm delivery of
            <strong class="text-highlighted">{{ pinTargetRow?.items?.name }}</strong>.
          </p>

          <div class="flex justify-center py-2">
            <UPinInput v-model="pinDigits" :length="6" otp type="number" size="xl" />
          </div>

          <div class="grid grid-cols-2 gap-2.5 pt-2 sm:flex sm:justify-end">
            <UButton
              size="lg"
              color="neutral"
              variant="outline"
              label="Cancel"
              class="min-h-11 justify-center rounded-2xl px-4 font-bold"
              @click="showPinModal = false"
            />
            <UButton
              type="submit"
              size="lg"
              color="success"
              variant="solid"
              icon="i-mdi-check-decagram"
              label="Confirm Delivery"
              class="min-h-11 justify-center rounded-2xl px-6 font-extrabold"
              :loading="verifyingPin"
              :disabled="verifyingPin || pinDigits.join('').length !== 6"
            />
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
