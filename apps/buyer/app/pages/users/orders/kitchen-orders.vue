<script setup lang="ts">
definePageMeta({
  middleware: ['auth', 'reset-page-title'],
  layout: 'account'
})

const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)
const formatPrice = (price: number) => usePriceFormatter(price)

const activeTab = ref<'active' | 'past' | 'all'>('active')

const trackingSteps = [
  { key: 'received', label: 'Order Received', icon: 'i-mdi-receipt-text-check-outline' },
  { key: 'preparing', label: 'Preparing Meal', icon: 'i-mdi-pot-steam-outline' },
  { key: 'out_for_delivery', label: 'Rider En Route', icon: 'i-mdi-moped-outline' },
  { key: 'delivered', label: 'Delivered', icon: 'i-mdi-check-decagram' }
] as const

const {
  data: orders,
  status,
  refresh: refreshOrders
} = await useAsyncData(
  () => `buyer-kitchen-orders-${uid.value ?? 'none'}`,
  async () => {
    if (!uid.value) {
      return []
    }
    const { data, error } = await supabase
      .from('kitchen_orders')
      .select(
        `
        *,
        sellers (
          business_name,
          slug,
          logo_url,
          is_verified
        ),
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
      .eq('buyer_id', uid.value)
      .neq('status', 'pending')
      .order('created_at', { ascending: false })

    if (error) {
      return []
    }
    return data ?? []
  },
  { default: () => [], watch: [uid] }
)

const activeOrders = computed(() =>
  orders.value.filter(o =>
    ['received', 'preparing', 'ready_for_pickup', 'out_for_delivery'].includes(o.status)
  )
)
const pastOrders = computed(() =>
  orders.value.filter(o => ['delivered', 'cancelled'].includes(o.status))
)

const filteredOrders = computed(() => {
  if (activeTab.value === 'active') {
    return activeOrders.value
  }
  if (activeTab.value === 'past') {
    return pastOrders.value
  }
  return orders.value
})

function stageIndex(st: string): number {
  if (st === 'received') {
    return 0
  }
  if (st === 'preparing' || st === 'ready_for_pickup') {
    return 1
  }
  if (st === 'out_for_delivery') {
    return 2
  }
  if (st === 'delivered') {
    return 3
  }
  return -1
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

async function copyKitchenPin(pin: string) {
  if (!import.meta.client || !pin) {
    return
  }
  await navigator.clipboard.writeText(pin)
  notify({
    message: '6-digit rider PIN copied!',
    type: 'positive'
  })
}

// Live Realtime updates whenever the kitchen advances prep or delivery status
let realtimeChannel: ReturnType<typeof supabase.channel> | null = null

onMounted(() => {
  if (!uid.value) {
    return
  }
  realtimeChannel = supabase
    .channel(`buyer-kitchen-live-${uid.value}`)
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'kitchen_orders',
        filter: `buyer_id=eq.${uid.value}`
      },
      () => {
        refreshOrders()
      }
    )
    .subscribe()
})

onBeforeUnmount(() => {
  if (realtimeChannel) {
    supabase.removeChannel(realtimeChannel)
  }
})

useHead({ title: 'My Kitchen Orders — Trove Kitchen' })
</script>
<template>
  <div class="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
    <!-- Top Header & Quick Actions -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p class="text-[11px] font-extrabold tracking-widest text-warning uppercase">
          LIVE MEAL TRACKER
        </p>
        <h1
          class="font-display text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl"
        >
          My Kitchen Orders
        </h1>
        <p class="mt-0.5 text-xs text-muted">
          Track live meal preparation, Trove Rider dispatch, and your 6-digit delivery PIN
        </p>
      </div>

      <div class="flex items-center gap-2">
        <UButton
          round
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          aria-label="Refresh kitchen orders"
          class="min-h-10 min-w-10 justify-center"
          :loading="status === 'pending'"
          @click="refreshOrders()"
        />
        <UButton
          to="/kitchen"
          size="md"
          color="warning"
          variant="solid"
          icon="i-mdi-silverware-fork-knife"
          label="Order Food"
          class="min-h-10 rounded-full px-5 font-extrabold"
        />
      </div>
    </div>

    <!-- Large Touch-Friendly Filter Pills -->
    <div class="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
      <UButton
        size="md"
        :color="activeTab === 'active' ? 'warning' : 'neutral'"
        :variant="activeTab === 'active' ? 'solid' : 'outline'"
        class="min-h-10 shrink-0 rounded-full px-4 font-bold"
        @click="activeTab = 'active'"
      >
        Active Orders ({{ activeOrders.length }})
      </UButton>
      <UButton
        size="md"
        :color="activeTab === 'past' ? 'warning' : 'neutral'"
        :variant="activeTab === 'past' ? 'solid' : 'outline'"
        class="min-h-10 shrink-0 rounded-full px-4 font-bold"
        @click="activeTab = 'past'"
      >
        Past Orders ({{ pastOrders.length }})
      </UButton>
      <UButton
        size="md"
        :color="activeTab === 'all' ? 'warning' : 'neutral'"
        :variant="activeTab === 'all' ? 'solid' : 'outline'"
        class="min-h-10 shrink-0 rounded-full px-4 font-bold"
        @click="activeTab = 'all'"
      >
        All ({{ orders.length }})
      </UButton>
    </div>

    <!-- Loading Skeletons -->
    <div v-if="status === 'pending'" class="space-y-4">
      <USkeleton v-for="n in 3" :key="n" class="h-56 rounded-3xl" />
    </div>

    <!-- Empty State -->
    <div
      v-else-if="filteredOrders.length === 0"
      class="flex flex-col items-center justify-center gap-3 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-2xs"
    >
      <span class="grid size-16 place-items-center rounded-3xl bg-warning/10 text-warning">
        <UIcon name="i-mdi-silverware-fork-knife" class="size-8" />
      </span>
      <h2 class="text-lg font-extrabold text-highlighted">No kitchen orders here yet</h2>
      <p class="max-w-sm text-xs text-muted sm:text-sm">
        Explore freshly prepared meals and catering platters from verified kitchens.
      </p>
      <UButton
        to="/kitchen"
        size="lg"
        color="warning"
        label="Browse Trove Kitchen"
        class="mt-1 min-h-11 rounded-full px-6 font-extrabold"
      />
    </div>

    <!-- Orders Feed -->
    <div v-else class="space-y-5">
      <article
        v-for="order in filteredOrders"
        :key="order.id"
        class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-2xs sm:p-6"
      >
        <!-- Header -->
        <div class="flex flex-wrap items-start justify-between gap-3 border-b border-default pb-4">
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
                class="rounded-full font-bold"
              />
              <UBadge
                v-if="order.order_type === 'preorder' && order.scheduled_for"
                color="secondary"
                variant="subtle"
                size="xs"
                icon="i-mdi-calendar-clock-outline"
                :label="`Scheduled: ${new Date(order.scheduled_for).toLocaleString()}`"
                class="rounded-full font-bold"
              />
            </div>

            <div class="flex items-center gap-1.5 text-xs text-muted">
              <UIcon name="i-mdi-chef-hat" class="size-4 text-warning" />
              <span class="font-bold text-highlighted">
                {{ (order.sellers as any)?.business_name || 'Trove Kitchen' }}
              </span>
              <span>• {{ new Date(order.created_at).toLocaleString() }}</span>
            </div>
          </div>

          <div class="text-right">
            <div class="text-xs text-muted">Total Paid</div>
            <div class="text-base font-extrabold text-primary sm:text-lg">
              {{ formatPrice(Number(order.total_amount)) }}
            </div>
          </div>
        </div>

        <!-- Live 4-Stage Progress Tracker -->
        <div
          v-if="order.status !== 'cancelled'"
          class="grid grid-cols-2 gap-2 rounded-2xl border border-default bg-elevated/35 p-3 sm:grid-cols-4"
        >
          <div
            v-for="(step, idx) in trackingSteps"
            :key="step.key"
            class="flex items-center gap-2 rounded-xl p-2.5 text-xs transition"
            :class="
              idx <= stageIndex(order.status)
                ? 'bg-warning/15 font-extrabold text-warning'
                : 'text-dimmed'
            "
          >
            <UIcon :name="step.icon" class="size-4.5 shrink-0" />
            <span class="truncate">{{ step.label }}</span>
          </div>
        </div>

        <!-- 6-Digit Rider PIN Banner (for active orders) -->
        <div
          v-if="order.status !== 'delivered' && order.status !== 'cancelled'"
          class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/35 bg-warning/10 px-4 py-3.5"
        >
          <div class="text-xs">
            <div class="font-extrabold text-highlighted">6-Digit Trove Rider Delivery PIN</div>
            <p class="text-muted">
              Give this PIN to your rider only after your order arrives in good condition.
            </p>
          </div>
          <div class="flex items-center gap-2">
            <span class="font-mono text-2xl font-extrabold tracking-widest text-warning">
              {{ order.delivery_pin }}
            </span>
            <UButton
              size="sm"
              color="warning"
              variant="soft"
              icon="i-mdi-content-copy"
              aria-label="Copy delivery PIN"
              class="min-h-9 min-w-9 justify-center rounded-full"
              @click="copyKitchenPin(order.delivery_pin)"
            />
          </div>
        </div>
        <!-- Live Trove Rider Dispatch Tracker -->
        <OrdersRiderDispatchTrackerCard
          v-if="order.id && order.status !== 'cancelled'"
          vertical="kitchen"
          :source-order-id="order.id"
        />

        <!-- Dish Breakdown -->
        <div class="divide-y divide-default rounded-2xl border border-default px-4">
          <div
            v-for="item in order.kitchen_order_items || []"
            :key="item.id"
            class="flex flex-wrap items-start justify-between gap-3 py-3.5 text-xs"
          >
            <div class="space-y-1">
              <div class="font-extrabold text-highlighted">
                {{ item.quantity }}× {{ item.item_name }}
              </div>
              <div
                v-if="groupKitchenModifiers(item.selected_modifiers).length > 0"
                class="space-y-1.5 pt-1"
              >
                <div
                  v-for="grp in groupKitchenModifiers(item.selected_modifiers)"
                  :key="grp.title"
                  class="rounded-xl border border-default/60 bg-elevated/40 px-3 py-2"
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
                Pack: {{ (item.selected_packaging as { name: string }).name }}
              </div>
            </div>

            <div class="font-extrabold text-highlighted">
              {{
                formatPrice(Number(item.unit_price) * item.quantity + Number(item.packaging_fee))
              }}
            </div>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>
