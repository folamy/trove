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
    caption: 'Confirm incoming paid orders, inspect delivery details, and update shipping status'
  })
})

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

function getNextAction(st: string | null): {
  label: string
  next: 'confirmed' | 'shipped' | 'delivered'
  color: BadgeColor
  icon: string
} | null {
  if (!st || st === 'pending') {
    return {
      label: 'Confirm',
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
      label: 'Mark Delivered',
      next: 'delivered',
      color: 'success',
      icon: 'i-mdi-package-check'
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
    <!-- Fulfillment KPI Summary -->
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">To Confirm</div>
        <div class="mt-1 text-xl font-bold text-warning">{{ stats.pending }}</div>
      </div>
      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">Confirmed</div>
        <div class="mt-1 text-xl font-bold text-info">{{ stats.confirmed }}</div>
      </div>
      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">Shipped</div>
        <div class="mt-1 text-xl font-bold text-primary">{{ stats.shipped }}</div>
      </div>
      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">Delivered</div>
        <div class="mt-1 text-xl font-bold text-success">{{ stats.delivered }}</div>
      </div>
    </div>

    <!-- Search & Filter Toolbar -->
    <div class="space-y-3 rounded-2xl border border-default bg-default p-3.5 sm:p-4">
      <div class="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div class="w-full lg:max-w-md">
          <UInput
            v-model="search"
            icon="i-mdi-magnify"
            placeholder="Search Order ID, product, or customer..."
            class="w-full"
          />
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <UButton
            size="md"
            color="primary"
            variant="outline"
            icon="i-mdi-refresh"
            label="Refresh"
            class="rounded-full"
            :loading="status === 'pending'"
            @click="refresh()"
          />
          <UButton
            size="md"
            color="primary"
            variant="solid"
            icon="i-mdi-plus"
            label="Add Product"
            to="/store/products/new"
            class="rounded-full font-semibold"
          />
        </div>
      </div>

      <div class="flex flex-wrap gap-1.5 border-t border-default pt-3">
        <UButton
          v-for="opt in filterOptions"
          :key="opt.value"
          size="sm"
          :color="filter === opt.value ? 'primary' : 'neutral'"
          :variant="filter === opt.value ? 'solid' : 'outline'"
          class="rounded-full px-3.5 font-medium"
          @click="filter = opt.value"
        >
          {{ opt.label }}
        </UButton>
      </div>
    </div>

    <!-- Loading Skeletons -->
    <div v-if="status === 'pending'" class="space-y-3">
      <USkeleton v-for="n in 4" :key="n" class="h-28 rounded-2xl" />
    </div>

    <!-- Empty State -->
    <div
      v-else-if="orderItems.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-default bg-default px-4 py-16 text-center"
    >
      <UIcon name="i-mdi-clipboard-check-outline" class="size-12 text-dimmed" />
      <h3 class="text-base font-bold text-highlighted">No orders in this view</h3>
      <p class="text-xs text-muted">
        Paid customer orders containing your products will appear here automatically.
      </p>
    </div>

    <!-- Orders Fulfillment List -->
    <div v-else class="space-y-3">
      <article
        v-for="row in orderItems"
        :key="row.id"
        class="rounded-2xl border border-default bg-default p-4"
      >
        <div class="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <!-- Order & Product Info -->
          <div class="flex min-w-0 flex-1 items-start gap-3">
            <img
              :src="getThumbnail(row)"
              :alt="row.items?.name || 'Product'"
              class="size-14 shrink-0 rounded-xl border border-default object-cover"
            />

            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-xs font-bold text-primary">
                  #{{ row.order_id.slice(0, 8) }}
                </span>
                <span class="text-xs text-muted">{{ formatOrderDate(row.created_at) }}</span>
                <UBadge
                  :color="getStatusColor(row.fulfillment_status)"
                  variant="solid"
                  size="sm"
                  class="font-bold uppercase"
                >
                  {{ row.fulfillment_status || 'pending' }}
                </UBadge>
              </div>

              <div class="truncate text-sm font-bold text-highlighted">
                {{ row.items?.name || 'Product' }}
              </div>

              <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span>Qty: {{ row.quantity }} × {{ formatPrice(row.unit_price) }}</span>
                <UBadge v-if="row.selected_color" color="primary" variant="subtle" size="sm">
                  Color: {{ row.selected_color }}
                </UBadge>
                <UBadge v-if="row.selected_size" color="accent" variant="subtle" size="sm">
                  Size: {{ row.selected_size }}
                </UBadge>
              </div>
            </div>
          </div>

          <!-- Subtotal, Delivery Trigger & Next Fulfillment Action -->
          <div
            class="flex flex-1 flex-wrap items-center justify-between gap-3 border-t border-default pt-3 lg:justify-end lg:border-t-0 lg:pt-0"
          >
            <UButton
              size="md"
              color="primary"
              variant="ghost"
              icon="i-mdi-map-marker-radius-outline"
              :label="`${getShippingInfo(row).fullName} (${getShippingInfo(row).state})`"
              @click="inspectShipping(row)"
            />

            <span class="text-sm font-extrabold text-highlighted">
              {{ formatPrice((row.unit_price ?? 0) * (row.quantity ?? 1)) }}
            </span>

            <UButton
              v-if="getNextAction(row.fulfillment_status)"
              size="sm"
              :color="getNextAction(row.fulfillment_status)!.color"
              variant="solid"
              :icon="getNextAction(row.fulfillment_status)!.icon"
              :label="getNextAction(row.fulfillment_status)!.label"
              :loading="updatingIds[row.id]"
              class="rounded-full px-4 font-semibold"
              @click="handleFulfillmentClick(row, getNextAction(row.fulfillment_status)!.next)"
            />
            <UBadge v-else color="success" variant="subtle" label="Completed" />
          </div>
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
        <div v-if="selectedOrderItem" class="space-y-3 text-sm">
          <div>
            <div class="text-xs text-muted">Recipient</div>
            <div class="font-bold text-highlighted">{{ activeShipping.fullName }}</div>
          </div>
          <div>
            <div class="text-xs text-muted">Phone Number</div>
            <a
              :href="`tel:${activeShipping.phone}`"
              class="font-medium text-primary hover:underline"
            >
              {{ activeShipping.phone }}
            </a>
          </div>
          <div>
            <div class="text-xs text-muted">State & City</div>
            <div class="text-default">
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
            <div class="text-muted italic">{{ activeShipping.notes }}</div>
          </div>
        </div>
      </template>
    </UModal>
    <!-- Delivery pin  -->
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
            <UPinInput v-model="pinDigits" :length="6" otp type="number" size="lg" />
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <UButton color="neutral" variant="ghost" label="Cancel" @click="showPinModal = false" />
            <UButton
              type="submit"
              color="success"
              variant="solid"
              icon="i-mdi-check-decagram"
              label="Confirm Delivery"
              class="rounded-full font-bold"
              :loading="verifyingPin"
              :disabled="verifyingPin || pinDigits.join('').length !== 6"
            />
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
