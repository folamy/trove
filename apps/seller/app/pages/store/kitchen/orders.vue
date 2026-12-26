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

const sellerId = computed(() => sellerProfile.value?.id ?? null)
const formatPrice = (price: number) => usePriceFormatter(price)

const activeTab = ref<'active' | 'transit' | 'delivered' | 'all'>('active')
const updatingOrderId = ref<string | null>(null)

// 6-Digit PIN Modal State
const pinModalOpen = ref(false)
const pinTargetOrderId = ref<string | null>(null)
const pinTargetOrderNumber = ref('')
const enteredPin = ref('')
const isVerifyingPin = ref(false)

const {
  data: orders,
  status,
  refresh: refreshOrders
} = await useAsyncData(
  () => `seller-kitchen-orders-${sellerId.value ?? 'none'}`,
  async () => {
    if (!sellerId.value) {
      return []
    }
    const { data, error } = await supabase
      .from('kitchen_orders')
      .select(
        `
        *,
        kitchen_order_items (
          id,
          item_name,
          quantity,
          unit_price,
          selected_modifiers,
          selected_packaging,
          packaging_fee,
          special_instructions
        )
      `
      )
      .eq('seller_id', sellerId.value)
      .neq('status', 'pending')
      .order('created_at', { ascending: false })

    if (error) {
      notify({ message: error.message, type: 'negative' })
      return []
    }
    return data ?? []
  },
  { default: () => [], watch: [sellerId] }
)

const activeOrders = computed(() =>
  orders.value.filter(o => ['received', 'preparing', 'ready_for_pickup'].includes(o.status))
)
const transitOrders = computed(() => orders.value.filter(o => o.status === 'out_for_delivery'))
const deliveredOrders = computed(() => orders.value.filter(o => o.status === 'delivered'))

const filteredOrders = computed(() => {
  if (activeTab.value === 'active') {
    return activeOrders.value
  }
  if (activeTab.value === 'transit') {
    return transitOrders.value
  }
  if (activeTab.value === 'delivered') {
    return deliveredOrders.value
  }
  return orders.value
})

function statusMeta(st: string) {
  return (
    KITCHEN_ORDER_STATUSES.find(s => s.value === st) ?? {
      label: st,
      value: st,
      color: 'neutral' as const
    }
  )
}

async function advanceOrderStatus(orderId: string, nextStatus: string) {
  if (!sellerId.value) {
    return
  }
  updatingOrderId.value = orderId
  try {
    const { error } = await supabase
      .from('kitchen_orders')
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq('id', orderId)
      .eq('seller_id', sellerId.value)

    if (error) {
      throw error
    }
    notify({ message: `Order updated to ${statusMeta(nextStatus).label}`, type: 'positive' })
    await refreshOrders()
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not update order status',
      type: 'negative'
    })
  } finally {
    updatingOrderId.value = null
  }
}

function openPinModal(order: (typeof orders.value)[number]) {
  pinTargetOrderId.value = order.id
  pinTargetOrderNumber.value = order.order_number
  enteredPin.value = ''
  pinModalOpen.value = true
}

async function handleConfirmDeliveryPin() {
  if (!pinTargetOrderId.value || !sellerId.value) {
    return
  }
  const cleanPin = enteredPin.value.trim()
  if (cleanPin.length !== 6) {
    notify({ message: 'Please enter the 6-digit buyer delivery PIN', type: 'warning' })
    return
  }

  isVerifyingPin.value = true
  try {
    const target = orders.value.find(o => o.id === pinTargetOrderId.value)
    if (!target || target.delivery_pin !== cleanPin) {
      notify({ message: 'Incorrect 6-digit delivery PIN', type: 'negative' })
      return
    }

    const now = new Date().toISOString()
    const { error } = await supabase
      .from('kitchen_orders')
      .update({
        status: 'delivered',
        delivered_at: now,
        updated_at: now
      })
      .eq('id', target.id)
      .eq('seller_id', sellerId.value)

    if (error) {
      throw error
    }

    pinModalOpen.value = false
    notify({
      message: `Order ${target.order_number} marked delivered & added to payout ledger!`,
      type: 'positive'
    })
    await refreshOrders()
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not verify delivery PIN',
      type: 'negative'
    })
  } finally {
    isVerifyingPin.value = false
  }
}

useSeoMeta({ title: () => pageTitle.value.title })

watchEffect(() => {
  setPageTitle({
    title: 'Kitchen Orders Board',
    caption: 'Manage incoming meals, prep stages, Trove Rider handoffs & delivery PINs'
  })
})
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
    <!-- Filter Tabs & Refresh -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap gap-1.5">
        <UButton
          size="xs"
          :color="activeTab === 'active' ? 'primary' : 'neutral'"
          :variant="activeTab === 'active' ? 'solid' : 'outline'"
          class="rounded-full px-3.5"
          @click="activeTab = 'active'"
        >
          Active Prep ({{ activeOrders.length }})
        </UButton>
        <UButton
          size="xs"
          :color="activeTab === 'transit' ? 'primary' : 'neutral'"
          :variant="activeTab === 'transit' ? 'solid' : 'outline'"
          class="rounded-full px-3.5"
          @click="activeTab = 'transit'"
        >
          Out for Delivery ({{ transitOrders.length }})
        </UButton>
        <UButton
          size="xs"
          :color="activeTab === 'delivered' ? 'primary' : 'neutral'"
          :variant="activeTab === 'delivered' ? 'solid' : 'outline'"
          class="rounded-full px-3.5"
          @click="activeTab = 'delivered'"
        >
          Delivered ({{ deliveredOrders.length }})
        </UButton>
        <UButton
          size="xs"
          :color="activeTab === 'all' ? 'primary' : 'neutral'"
          :variant="activeTab === 'all' ? 'solid' : 'outline'"
          class="rounded-full px-3.5"
          @click="activeTab = 'all'"
        >
          All ({{ orders.length }})
        </UButton>
      </div>

      <div class="flex items-center gap-2">
        <UButton
          to="/store/kitchen"
          size="md"
          color="primary"
          variant="outline"
          icon="i-mdi-silverware-fork-knife"
          label="Kitchen Menu"
          class="rounded-full px-3.5"
        />
        <UButton
          size="md"
          color="accent"
          variant="outline"
          icon="i-mdi-refresh"
          label="Refresh Orders"
          :loading="status === 'pending'"
          @click="refreshOrders()"
        />
      </div>
    </div>

    <!-- Loading Skeletons -->
    <div v-if="status === 'pending'" class="space-y-4">
      <USkeleton v-for="n in 4" :key="n" class="h-44 rounded-2xl" />
    </div>

    <!-- Empty State -->
    <div
      v-else-if="filteredOrders.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-default bg-default px-4 py-16 text-center"
    >
      <UIcon name="i-mdi-pot-steam-outline" class="size-10 text-muted" />
      <h3 class="text-base font-bold text-highlighted">No kitchen orders in this stage</h3>
      <p class="text-xs text-muted">
        Incoming customer meal & catering orders will appear here immediately after payment.
      </p>
    </div>

    <!-- Orders List -->
    <div v-else class="space-y-4">
      <div
        v-for="order in filteredOrders"
        :key="order.id"
        class="space-y-4 rounded-2xl border border-default bg-default p-4 sm:p-5"
      >
        <!-- Order Top Bar -->
        <div class="flex flex-wrap items-start justify-between gap-3 border-b border-default pb-3">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono text-sm font-extrabold text-highlighted">
                {{ order.order_number }}
              </span>
              <UBadge
                :color="statusMeta(order.status).color as any"
                variant="subtle"
                size="xs"
                :label="statusMeta(order.status).label"
              />
              <UBadge
                v-if="order.delivery_speed === 'express'"
                color="error"
                variant="solid"
                size="xs"
                icon="i-mdi-lightning-bolt"
                label="Priority Express"
              />
              <UBadge
                v-if="order.order_type === 'preorder'"
                color="secondary"
                variant="subtle"
                size="xs"
                icon="i-mdi-calendar-clock-outline"
                :label="
                  order.scheduled_for
                    ? `Scheduled: ${new Date(order.scheduled_for).toLocaleString()}`
                    : 'Pre-Order'
                "
              />
            </div>

            <div class="text-xs text-muted">
              Ordered {{ new Date(order.created_at).toLocaleString() }} •
              <span class="font-medium text-highlighted">
                {{ (order.shipping_details as any)?.fullName || 'Customer' }}
              </span>
              ({{ (order.shipping_details as any)?.city }})
            </div>
          </div>

          <div class="text-right">
            <div class="text-xs text-muted">Kitchen Earnings Base</div>
            <div class="text-base font-extrabold text-primary">
              {{ formatPrice(Number(order.food_subtotal) + Number(order.packaging_total)) }}
            </div>
          </div>
        </div>
        <!-- Ordered Dishes & Modifiers -->
        <div class="divide-y divide-default rounded-xl border border-default bg-muted/20 px-4">
          <div
            v-for="item in order.kitchen_order_items || []"
            :key="item.id"
            class="flex flex-wrap items-start justify-between gap-3 py-3 text-xs"
          >
            <div class="space-y-1">
              <div class="font-bold text-highlighted">
                {{ item.quantity }}× {{ item.item_name }}
              </div>
              <div
                v-if="groupKitchenModifiers(item.selected_modifiers).length > 0"
                class="space-y-1.5 pt-1"
              >
                <div
                  v-for="grp in groupKitchenModifiers(item.selected_modifiers)"
                  :key="grp.title"
                  class="rounded-lg border border-default/60 bg-default/70 px-2.5 py-1.5"
                >
                  <div class="text-[11px] font-bold text-highlighted">
                    Choices: {{ grp.title }}
                  </div>
                  <ul class="mt-0.5 list-disc space-y-0.5 pl-4 text-muted">
                    <li v-for="(mod, idx) in grp.items" :key="`${grp.title}-${idx}`">
                      <span class="font-semibold text-highlighted">{{ mod.quantity ?? 1 }}×</span>
                      {{ mod.name }}
                    </li>
                  </ul>
                </div>
              </div>

              <div v-if="item.selected_packaging" class="text-muted">
                <span class="font-semibold">Pack:</span>
                {{ (item.selected_packaging as { name: string }).name }}
              </div>
              <div
                v-if="item.special_instructions"
                class="rounded-md bg-warning/10 px-2 py-1 font-medium text-warning"
              >
                Note: {{ item.special_instructions }}
              </div>
            </div>

            <div class="font-bold text-highlighted">
              {{
                formatPrice(Number(item.unit_price) * item.quantity + Number(item.packaging_fee))
              }}
            </div>
          </div>
        </div>

        <!-- Stage Action Buttons -->
        <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div class="text-xs text-muted">
            Drop-off:
            <span class="font-medium text-highlighted">
              {{ (order.shipping_details as any)?.streetAddress }}
            </span>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <UButton
              v-if="order.status === 'received'"
              color="primary"
              variant="solid"
              icon="i-mdi-pot-steam-outline"
              label="Accept & Start Cooking"
              class="rounded-full px-5 font-bold"
              :loading="updatingOrderId === order.id"
              @click="advanceOrderStatus(order.id, 'preparing')"
            />

            <UButton
              v-else-if="order.status === 'preparing'"
              color="info"
              variant="solid"
              icon="i-mdi-check-circle-outline"
              label="Mark Ready for Trove Rider"
              class="rounded-full px-5 font-bold"
              :loading="updatingOrderId === order.id"
              @click="advanceOrderStatus(order.id, 'ready_for_pickup')"
            />

            <UButton
              v-else-if="order.status === 'ready_for_pickup'"
              color="secondary"
              variant="solid"
              icon="i-mdi-moped-outline"
              label="Handed to Trove Rider"
              class="rounded-full px-5 font-bold"
              :loading="updatingOrderId === order.id"
              @click="advanceOrderStatus(order.id, 'out_for_delivery')"
            />

            <UButton
              v-else-if="order.status === 'out_for_delivery'"
              color="success"
              variant="solid"
              icon="i-mdi-shield-check-outline"
              label="Enter 6-Digit Delivery PIN"
              class="rounded-full px-5 font-bold"
              @click="openPinModal(order)"
            />

            <span
              v-else-if="order.status === 'delivered'"
              class="inline-flex items-center gap-1 text-xs font-bold text-success"
            >
              <UIcon name="i-mdi-check-decagram" class="size-4" />
              Delivered
              {{ order.delivered_at ? new Date(order.delivered_at).toLocaleDateString() : '' }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- 6-Digit Delivery PIN Verification Modal -->
    <UModal
      v-model:open="pinModalOpen"
      title="Verify 6-Digit Delivery PIN"
      :description="`Enter the buyer's 6-digit PIN for order ${pinTargetOrderNumber} to complete delivery`"
    >
      <template #body>
        <form class="space-y-4" @submit.prevent="handleConfirmDeliveryPin">
          <UFormField label="Buyer's 6-Digit Delivery PIN *">
            <UInput
              v-model="enteredPin"
              maxlength="6"
              placeholder="e.g., 482910"
              class="w-full font-mono text-lg tracking-widest"
            />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton
              type="button"
              color="neutral"
              variant="ghost"
              label="Cancel"
              @click="pinModalOpen = false"
            />
            <UButton
              type="submit"
              color="success"
              variant="solid"
              icon="i-mdi-check-circle-outline"
              label="Confirm Delivery"
              class="rounded-full px-6 font-bold"
              :loading="isVerifyingPin"
            />
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
