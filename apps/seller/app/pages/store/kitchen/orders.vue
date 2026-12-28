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

const mobileLane = ref<'incoming' | 'cooking' | 'dispatch' | 'delivered'>('incoming')
const updatingOrderId = ref<string | null>(null)
const nowTick = ref(Date.now())

// 6-Digit PIN Modal State
const pinModalOpen = ref(false)
const pinTargetOrderId = ref<string | null>(null)
const pinTargetOrderNumber = ref('')
const pinDigits = ref<number[]>([])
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

const incomingOrders = computed(() => orders.value.filter(o => o.status === 'received'))
const cookingOrders = computed(() => orders.value.filter(o => o.status === 'preparing'))
const dispatchOrders = computed(() =>
  orders.value.filter(o => ['ready_for_pickup', 'out_for_delivery'].includes(o.status))
)
const deliveredOrders = computed(() => orders.value.filter(o => o.status === 'delivered'))

const activeMobileOrders = computed(() => {
  if (mobileLane.value === 'incoming') {
    return incomingOrders.value
  }
  if (mobileLane.value === 'cooking') {
    return cookingOrders.value
  }
  if (mobileLane.value === 'dispatch') {
    return dispatchOrders.value
  }
  return deliveredOrders.value
})

function elapsedLabel(createdAt: string): string {
  const mins = Math.max(0, Math.floor((nowTick.value - new Date(createdAt).getTime()) / 60_000))
  if (mins < 1) {
    return 'Just now'
  }
  if (mins < 60) {
    return `${mins}m ago`
  }
  const hrs = Math.floor(mins / 60)
  return `${hrs}h ${mins % 60}m ago`
}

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
  pinDigits.value = []
  pinModalOpen.value = true
}

async function handleConfirmDeliveryPin() {
  if (!pinTargetOrderId.value || !sellerId.value) {
    return
  }
  const cleanPin = pinDigits.value.join('')
  if (cleanPin.length !== 6) {
    notify({ message: 'Please enter all 6 digits of the buyer delivery PIN', type: 'warning' })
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

let realtimeChannel: ReturnType<typeof supabase.channel> | null = null
let elapsedTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  elapsedTimer = setInterval(() => {
    nowTick.value = Date.now()
  }, 30_000)

  if (!sellerId.value) {
    return
  }
  realtimeChannel = supabase
    .channel(`seller-kitchen-kds-${sellerId.value}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'kitchen_orders',
        filter: `seller_id=eq.${sellerId.value}`
      },
      () => {
        refreshOrders()
      }
    )
    .subscribe()
})

onBeforeUnmount(() => {
  if (elapsedTimer) {
    clearInterval(elapsedTimer)
  }
  if (realtimeChannel) {
    supabase.removeChannel(realtimeChannel)
  }
})

useSeoMeta({ title: () => pageTitle.value.title })

watchEffect(() => {
  setPageTitle({
    title: 'Kitchen Display & Orders',
    caption: 'Live prep tickets, modifier breakdowns, and Trove Rider handoffs'
  })
})
</script>
<template>
  <div class="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <!-- Top KDS Command Bar -->
    <div
      class="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-5"
    >
      <div class="flex items-center gap-3">
        <span
          class="grid size-12 shrink-0 place-items-center rounded-2xl bg-warning/15 text-warning"
        >
          <UIcon name="i-mdi-pot-steam-outline" class="size-6" />
        </span>
        <div>
          <h1 class="text-lg font-extrabold text-highlighted sm:text-xl"> Live Kitchen Display </h1>
          <p class="text-xs text-muted">
            {{ incomingOrders.length }} incoming • {{ cookingOrders.length }} cooking •
            {{ dispatchOrders.length }} rider handoff
          </p>
        </div>
      </div>

      <div class="flex w-full items-center gap-2 sm:w-auto">
        <UButton
          to="/store/kitchen"
          size="md"
          color="primary"
          variant="outline"
          icon="i-mdi-silverware-fork-knife"
          label="Menu"
          class="min-h-11 flex-1 justify-center rounded-full px-4 font-bold sm:flex-initial"
        />
        <UButton
          size="md"
          color="warning"
          variant="soft"
          icon="i-mdi-refresh"
          label="Refresh"
          class="min-h-11 flex-1 justify-center rounded-full px-4 font-bold sm:flex-initial"
          :loading="status === 'pending'"
          @click="refreshOrders()"
        />
      </div>
    </div>

    <!-- Mobile 2x2 Lane Switcher (Thumb-Friendly 48px Pills) -->
    <div class="grid grid-cols-2 gap-2 lg:hidden">
      <UButton
        size="lg"
        :color="mobileLane === 'incoming' ? 'warning' : 'neutral'"
        :variant="mobileLane === 'incoming' ? 'solid' : 'outline'"
        class="min-h-12 justify-between rounded-2xl px-3.5 font-extrabold"
        @click="mobileLane = 'incoming'"
      >
        <span>1. New</span>
        <UBadge color="neutral" variant="solid" size="xs">{{ incomingOrders.length }}</UBadge>
      </UButton>

      <UButton
        size="lg"
        :color="mobileLane === 'cooking' ? 'info' : 'neutral'"
        :variant="mobileLane === 'cooking' ? 'solid' : 'outline'"
        class="min-h-12 justify-between rounded-2xl px-3.5 font-extrabold"
        @click="mobileLane = 'cooking'"
      >
        <span>2. Cooking</span>
        <UBadge color="neutral" variant="solid" size="xs">{{ cookingOrders.length }}</UBadge>
      </UButton>

      <UButton
        size="lg"
        :color="mobileLane === 'dispatch' ? 'primary' : 'neutral'"
        :variant="mobileLane === 'dispatch' ? 'solid' : 'outline'"
        class="min-h-12 justify-between rounded-2xl px-3.5 font-extrabold"
        @click="mobileLane = 'dispatch'"
      >
        <span>3. Handoff</span>
        <UBadge color="neutral" variant="solid" size="xs">{{ dispatchOrders.length }}</UBadge>
      </UButton>

      <UButton
        size="lg"
        :color="mobileLane === 'delivered' ? 'success' : 'neutral'"
        :variant="mobileLane === 'delivered' ? 'solid' : 'outline'"
        class="min-h-12 justify-between rounded-2xl px-3.5 font-extrabold"
        @click="mobileLane = 'delivered'"
      >
        <span>Delivered</span>
        <UBadge color="neutral" variant="solid" size="xs">{{ deliveredOrders.length }}</UBadge>
      </UButton>
    </div>

    <!-- Mobile Active Lane Ticket Cards -->
    <div class="space-y-4 lg:hidden">
      <div
        v-if="activeMobileOrders.length === 0"
        class="flex flex-col items-center justify-center gap-2 rounded-3xl border border-default bg-default px-4 py-14 text-center"
      >
        <UIcon name="i-mdi-pot-steam-outline" class="size-10 text-muted" />
        <h3 class="text-base font-bold text-highlighted">No tickets in this stage</h3>
        <p class="text-xs text-muted">New orders appear here automatically right after payment.</p>
      </div>

      <article
        v-for="order in activeMobileOrders"
        :key="order.id"
        class="space-y-3.5 rounded-3xl border border-default bg-default p-4 shadow-xs"
      >
        <div class="flex items-start justify-between gap-2 border-b border-default pb-3">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="font-mono text-base font-extrabold text-highlighted">
                {{ order.order_number }}
              </span>
              <UBadge color="warning" variant="subtle" size="xs">
                {{ elapsedLabel(order.created_at) }}
              </UBadge>
              <UBadge
                v-if="order.delivery_speed === 'express'"
                color="error"
                variant="solid"
                size="xs"
                icon="i-mdi-lightning-bolt"
                label="Express"
              />
              <UBadge
                v-if="order.distance_km != null"
                color="info"
                variant="subtle"
                size="xs"
                :label="`${order.distance_km} km`"
              />
            </div>
            <div class="text-xs text-muted">
              <span class="font-semibold text-highlighted">
                {{
                  (order.shipping_details as { fullName?: string } | null)?.fullName || 'Customer'
                }}
              </span>
              • {{ (order.shipping_details as { city?: string } | null)?.city }}
            </div>
          </div>

          <span class="text-base font-extrabold text-primary">
            {{ formatPrice(Number(order.food_subtotal) + Number(order.packaging_total)) }}
          </span>
        </div>

        <div class="space-y-2.5">
          <div
            v-for="item in order.kitchen_order_items || []"
            :key="item.id"
            class="rounded-2xl border border-default bg-elevated/40 p-3 text-xs"
          >
            <div class="text-sm font-extrabold text-highlighted">
              {{ item.quantity }}× {{ item.item_name }}
            </div>
            <div
              v-if="groupKitchenModifiers(item.selected_modifiers).length > 0"
              class="mt-1.5 space-y-1.5"
            >
              <div
                v-for="grp in groupKitchenModifiers(item.selected_modifiers)"
                :key="grp.title"
                class="rounded-xl border border-default bg-default px-2.5 py-1.5"
              >
                <div class="text-[11px] font-bold text-highlighted">Choices: {{ grp.title }}</div>
                <ul class="mt-0.5 list-disc space-y-0.5 pl-4 text-muted">
                  <li v-for="(mod, idx) in grp.items" :key="`${grp.title}-${idx}`">
                    <span class="font-bold text-highlighted">{{ mod.quantity ?? 1 }}×</span>
                    {{ mod.name }}
                  </li>
                </ul>
              </div>
            </div>
            <div v-if="item.selected_packaging" class="mt-1.5 font-semibold text-primary">
              Pack: {{ (item.selected_packaging as { name: string }).name }}
            </div>
            <div
              v-if="item.special_instructions"
              class="mt-1.5 rounded-lg bg-warning/10 px-2.5 py-1 font-medium text-warning"
            >
              Note: {{ item.special_instructions }}
            </div>
          </div>
        </div>

        <div class="text-xs text-muted">
          Drop-off:
          <span class="font-semibold text-highlighted">
            {{ (order.shipping_details as { streetAddress?: string } | null)?.streetAddress }}
          </span>
        </div>

        <div class="pt-1">
          <UButton
            v-if="order.status === 'received'"
            block
            size="lg"
            color="warning"
            variant="solid"
            icon="i-mdi-pot-steam-outline"
            label="Accept & Start Cooking"
            class="min-h-12 rounded-2xl font-extrabold"
            :loading="updatingOrderId === order.id"
            @click="advanceOrderStatus(order.id, 'preparing')"
          />
          <UButton
            v-else-if="order.status === 'preparing'"
            block
            size="lg"
            color="info"
            variant="solid"
            icon="i-mdi-check-circle-outline"
            label="Mark Ready for Trove Rider"
            class="min-h-12 rounded-2xl font-extrabold"
            :loading="updatingOrderId === order.id"
            @click="advanceOrderStatus(order.id, 'ready_for_pickup')"
          />
          <UButton
            v-else-if="order.status === 'ready_for_pickup'"
            block
            size="lg"
            color="secondary"
            variant="solid"
            icon="i-mdi-moped-outline"
            label="Handed to Trove Rider"
            class="min-h-12 rounded-2xl font-extrabold"
            :loading="updatingOrderId === order.id"
            @click="advanceOrderStatus(order.id, 'out_for_delivery')"
          />
          <UButton
            v-else-if="order.status === 'out_for_delivery'"
            block
            size="lg"
            color="success"
            variant="solid"
            icon="i-mdi-shield-check-outline"
            label="Enter 6-Digit Delivery PIN"
            class="min-h-12 rounded-2xl font-extrabold"
            @click="openPinModal(order)"
          />
          <div
            v-else-if="order.status === 'delivered'"
            class="flex items-center justify-center gap-1.5 rounded-2xl bg-success/10 py-2.5 text-xs font-bold text-success"
          >
            <UIcon name="i-mdi-check-decagram" class="size-4" />
            <span>
              Delivered
              {{ order.delivered_at ? new Date(order.delivered_at).toLocaleDateString() : '' }}
            </span>
          </div>
        </div>
      </article>
    </div>
    <!-- Desktop 3-Column Live KDS Board -->
    <div class="hidden grid-cols-3 items-start gap-4 lg:grid">
      <!-- Lane 1: New Incoming -->
      <div class="space-y-3 rounded-3xl border border-warning/40 bg-warning/5 p-4">
        <div class="flex items-center justify-between border-b border-warning/20 pb-3">
          <span class="text-sm font-extrabold text-highlighted">1. New Incoming</span>
          <UBadge color="warning" variant="solid" size="sm">{{ incomingOrders.length }}</UBadge>
        </div>

        <div v-if="incomingOrders.length === 0" class="py-12 text-center text-xs text-muted">
          No new incoming tickets.
        </div>

        <article
          v-for="order in incomingOrders"
          :key="order.id"
          class="space-y-3 rounded-2xl border border-default bg-default p-4 shadow-xs"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-mono text-sm font-extrabold text-highlighted">
                  {{ order.order_number }}
                </span>
                <UBadge
                  v-if="order.delivery_speed === 'express'"
                  color="error"
                  variant="solid"
                  size="xs"
                  icon="i-mdi-lightning-bolt"
                  label="Express"
                />
                <UBadge
                  v-if="order.order_type === 'preorder' && order.scheduled_for"
                  color="secondary"
                  variant="subtle"
                  size="xs"
                  icon="i-mdi-calendar-clock-outline"
                  :label="
                    new Date(order.scheduled_for).toLocaleTimeString('en-NG', {
                      hour: '2-digit',
                      minute: '2-digit'
                    })
                  "
                />
              </div>
              <div class="text-[11px] text-muted">
                {{ elapsedLabel(order.created_at) }}
                <span v-if="order.distance_km != null"> • {{ order.distance_km }} km</span>
              </div>
            </div>
            <span class="text-sm font-extrabold text-primary">
              {{ formatPrice(Number(order.food_subtotal) + Number(order.packaging_total)) }}
            </span>
          </div>
          <div class="space-y-2">
            <div
              v-for="item in order.kitchen_order_items || []"
              :key="item.id"
              class="rounded-xl border border-default bg-elevated/40 p-2.5 text-xs"
            >
              <div class="font-bold text-highlighted"
                >{{ item.quantity }}× {{ item.item_name }}</div
              >
              <div
                v-if="item.special_instructions"
                class="mt-1.5 rounded-lg bg-warning/10 px-2 py-1 text-[11px] font-medium text-warning"
              >
                Note: {{ item.special_instructions }}
              </div>
              <div
                v-for="grp in groupKitchenModifiers(item.selected_modifiers)"
                :key="grp.title"
                class="mt-1 text-[11px] text-muted"
              >
                <span class="font-semibold text-highlighted">{{ grp.title }}:</span>
                {{ grp.items.map(m => `${m.quantity ?? 1}× ${m.name}`).join(', ') }}
              </div>
            </div>
          </div>

          <UButton
            block
            size="md"
            color="primary"
            variant="solid"
            icon="i-mdi-pot-steam-outline"
            label="Accept & Start Cooking"
            class="min-h-11 rounded-xl font-bold"
            :loading="updatingOrderId === order.id"
            @click="advanceOrderStatus(order.id, 'preparing')"
          />
        </article>
      </div>

      <!-- Lane 2: Cooking Now -->
      <div class="space-y-3 rounded-3xl border border-info/40 bg-info/5 p-4">
        <div class="flex items-center justify-between border-b border-info/20 pb-3">
          <span class="text-sm font-extrabold text-highlighted">2. Cooking Now</span>
          <UBadge color="info" variant="solid" size="sm">{{ cookingOrders.length }}</UBadge>
        </div>

        <div v-if="cookingOrders.length === 0" class="py-12 text-center text-xs text-muted">
          No meals cooking right now.
        </div>

        <article
          v-for="order in cookingOrders"
          :key="order.id"
          class="space-y-3 rounded-2xl border border-default bg-default p-4 shadow-xs"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-mono text-sm font-extrabold text-highlighted">
                  {{ order.order_number }}
                </span>
                <UBadge
                  v-if="order.delivery_speed === 'express'"
                  color="error"
                  variant="solid"
                  size="xs"
                  icon="i-mdi-lightning-bolt"
                  label="Express"
                />
                <UBadge
                  v-if="order.order_type === 'preorder' && order.scheduled_for"
                  color="secondary"
                  variant="subtle"
                  size="xs"
                  icon="i-mdi-calendar-clock-outline"
                  :label="
                    new Date(order.scheduled_for).toLocaleTimeString('en-NG', {
                      hour: '2-digit',
                      minute: '2-digit'
                    })
                  "
                />
              </div>
              <div class="text-[11px] text-muted">
                {{ elapsedLabel(order.created_at) }}
                <span v-if="order.distance_km != null"> • {{ order.distance_km }} km</span>
              </div>
            </div>
            <span class="text-sm font-extrabold text-primary">
              {{ formatPrice(Number(order.food_subtotal) + Number(order.packaging_total)) }}
            </span>
          </div>

          <div class="space-y-2">
            <div
              v-for="item in order.kitchen_order_items || []"
              :key="item.id"
              class="rounded-xl border border-default bg-elevated/40 p-2.5 text-xs"
            >
              <div class="font-bold text-highlighted">
                {{ item.quantity }}× {{ item.item_name }}
              </div>
              <div
                v-for="grp in groupKitchenModifiers(item.selected_modifiers)"
                :key="grp.title"
                class="mt-1 text-[11px] text-muted"
              >
                <span class="font-semibold text-highlighted">{{ grp.title }}:</span>
                {{ grp.items.map(m => `${m.quantity ?? 1}× ${m.name}`).join(', ') }}
              </div>
              <div
                v-if="item.special_instructions"
                class="mt-1.5 rounded-lg bg-warning/10 px-2 py-1 text-[11px] font-medium text-warning"
              >
                Note: {{ item.special_instructions }}
              </div>
              <div
                v-if="item.selected_packaging"
                class="mt-1 text-[11px] font-semibold text-primary"
              >
                Pack: {{ (item.selected_packaging as { name: string }).name }}
              </div>
            </div>
          </div>

          <UButton
            block
            size="md"
            color="info"
            variant="solid"
            icon="i-mdi-check-circle-outline"
            label="Mark Ready for Trove Rider"
            class="min-h-11 rounded-xl font-bold"
            :loading="updatingOrderId === order.id"
            @click="advanceOrderStatus(order.id, 'ready_for_pickup')"
          />
        </article>
      </div>

      <!-- Lane 3: Rider Handoff & Delivery -->
      <div class="space-y-3 rounded-3xl border border-success/40 bg-success/5 p-4">
        <div class="flex items-center justify-between border-b border-success/20 pb-3">
          <span class="text-sm font-extrabold text-highlighted">3. Rider Handoff</span>
          <UBadge color="success" variant="solid" size="sm">{{ dispatchOrders.length }}</UBadge>
        </div>

        <div v-if="dispatchOrders.length === 0" class="py-12 text-center text-xs text-muted">
          No orders awaiting rider handoff.
        </div>

        <article
          v-for="order in dispatchOrders"
          :key="order.id"
          class="space-y-3 rounded-2xl border border-default bg-default p-4 shadow-xs"
        >
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="font-mono text-sm font-extrabold text-highlighted">
                {{ order.order_number }}
              </div>
              <div class="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                <span>{{
                  (order.shipping_details as { fullName?: string } | null)?.fullName
                }}</span>
                <a
                  v-if="(order.shipping_details as { phone?: string } | null)?.phone"
                  :href="`tel:${(order.shipping_details as { phone: string }).phone}`"
                  class="font-bold text-primary hover:underline"
                >
                  • {{ (order.shipping_details as { phone: string }).phone }}
                </a>
              </div>
            </div>
            <UBadge
              :color="statusMeta(order.status).color as any"
              variant="subtle"
              size="xs"
              :label="statusMeta(order.status).label"
            />
          </div>

          <div class="text-xs text-muted">
            Drop-off:
            <span class="font-semibold text-highlighted">
              {{ (order.shipping_details as { streetAddress?: string } | null)?.streetAddress }}
            </span>
          </div>

          <UButton
            v-if="order.status === 'ready_for_pickup'"
            block
            size="md"
            color="secondary"
            variant="solid"
            icon="i-mdi-moped-outline"
            label="Handed to Trove Rider"
            class="min-h-11 rounded-xl font-bold"
            :loading="updatingOrderId === order.id"
            @click="advanceOrderStatus(order.id, 'out_for_delivery')"
          />
          <UButton
            v-else-if="order.status === 'out_for_delivery'"
            block
            size="md"
            color="success"
            variant="solid"
            icon="i-mdi-shield-check-outline"
            label="Enter 6-Digit Delivery PIN"
            class="min-h-11 rounded-xl font-bold"
            @click="openPinModal(order)"
          />
        </article>
      </div>
    </div>

    <!-- 6-Digit Delivery PIN Verification Modal -->
    <UModal
      v-model:open="pinModalOpen"
      title="Verify 6-Digit Delivery PIN"
      :description="`Enter the buyer's 6-digit PIN for order ${pinTargetOrderNumber} to complete delivery`"
    >
      <template #body>
        <form class="space-y-4 text-center" @submit.prevent="handleConfirmDeliveryPin">
          <div class="flex justify-center py-2">
            <UPinInput v-model="pinDigits" :length="6" otp type="number" size="xl" />
          </div>

          <div class="grid grid-cols-2 gap-2.5 pt-2 sm:flex sm:justify-end">
            <UButton
              type="button"
              size="lg"
              color="neutral"
              variant="outline"
              label="Cancel"
              class="min-h-11 justify-center rounded-2xl px-4 font-bold"
              @click="pinModalOpen = false"
            />
            <UButton
              type="submit"
              size="lg"
              color="success"
              variant="solid"
              icon="i-mdi-check-circle-outline"
              label="Confirm Delivery"
              class="min-h-11 justify-center rounded-2xl px-6 font-extrabold"
              :loading="isVerifyingPin"
              :disabled="isVerifyingPin || pinDigits.join('').length !== 6"
            />
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
