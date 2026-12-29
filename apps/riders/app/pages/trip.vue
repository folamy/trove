<script setup lang="ts">
definePageMeta({
  middleware: 'rider-auth'
})

const supabase = useSupabaseClient()
const toast = useToast()
const { uid } = useRiderProfile()
const formatPrice = (price: number) => usePriceFormatter(price)

const isAdvancing = ref(false)
const showPinModal = ref(false)
const pinDigits = ref<number[]>([])
const isVerifyingPin = ref(false)

const SAFE_JOB_COLUMNS =
  'id, job_code, vertical, source_order_id, seller_id, buyer_id, rider_id, pickup_name, pickup_phone, pickup_state, pickup_city, pickup_address, pickup_lat, pickup_lng, dropoff_name, dropoff_phone, dropoff_state, dropoff_city, dropoff_address, dropoff_lat, dropoff_lng, dropoff_notes, distance_km, delivery_speed, delivery_fee_ngn, rider_payout_ngn, status, assigned_at, picked_up_at, created_at'

const {
  data: activeJob,
  status,
  refresh
} = await useAsyncData(
  () => `rider-active-trip-${uid.value ?? 'none'}`,
  async () => {
    if (!uid.value) {
      return null
    }
    const { data } = await supabase
      .from('delivery_jobs')
      .select(SAFE_JOB_COLUMNS)
      .eq('rider_id', uid.value)
      .in('status', ['assigned', 'arrived_pickup', 'picked_up'])
      .order('assigned_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    return data ?? null
  },
  { default: () => null, watch: [uid] }
)

const tripSteps = [
  { key: 'assigned', label: '1. En Route to Pickup', icon: 'i-mdi-moped-outline' },
  { key: 'arrived_pickup', label: '2. At Pickup Store', icon: 'i-mdi-storefront-outline' },
  { key: 'picked_up', label: '3. Delivering to Buyer', icon: 'i-mdi-navigation-variant' },
  { key: 'delivered', label: '4. PIN Verified', icon: 'i-mdi-check-decagram' }
] as const

const currentStepIndex = computed(() => {
  const st = activeJob.value?.status
  if (st === 'assigned') {
    return 0
  }
  if (st === 'arrived_pickup') {
    return 1
  }
  if (st === 'picked_up') {
    return 2
  }
  return -1
})

function buildMapsDirectionsUrl(
  lat: number | null | undefined,
  lng: number | null | undefined,
  fallbackAddress: string
): string {
  const dest = lat != null && lng != null ? `${lat},${lng}` : fallbackAddress.trim()

  if (!dest) {
    return ''
  }

  const url = new URL('https://google.com')
  url.pathname = '/maps/dir/'
  url.searchParams.set('api', '1')
  url.searchParams.set('destination', dest)
  url.searchParams.set('travelmode', 'driving')
  return url.toString()
}

const pickupMapUrl = computed(() => {
  const job = activeJob.value
  if (!job) {
    return ''
  }
  return buildMapsDirectionsUrl(
    job.pickup_lat,
    job.pickup_lng,
    [job.pickup_address, job.pickup_city, job.pickup_state].filter(Boolean).join(', ')
  )
})

const dropoffMapUrl = computed(() => {
  const job = activeJob.value
  if (!job) {
    return ''
  }
  return buildMapsDirectionsUrl(
    job.dropoff_lat,
    job.dropoff_lng,
    [job.dropoff_address, job.dropoff_city, job.dropoff_state].filter(Boolean).join(', ')
  )
})

async function advanceTripStage(nextStatus: 'arrived_pickup' | 'picked_up') {
  if (!activeJob.value || !uid.value) {
    return
  }
  isAdvancing.value = true
  try {
    const now = new Date().toISOString()
    const patch: {
      status: 'arrived_pickup' | 'picked_up'
      updated_at: string
      picked_up_at?: string
    } = {
      status: nextStatus,
      updated_at: now
    }
    if (nextStatus === 'picked_up') {
      patch.picked_up_at = now
    }

    const { error } = await supabase
      .from('delivery_jobs')
      .update(patch)
      .eq('id', activeJob.value.id)
      .eq('rider_id', uid.value)

    if (error) {
      throw error
    }

    if (nextStatus === 'picked_up' && activeJob.value.vertical === 'kitchen') {
      await supabase
        .from('kitchen_orders')
        .update({ status: 'out_for_delivery', updated_at: now })
        .eq('id', activeJob.value.source_order_id)
    }

    toast.add({
      title:
        nextStatus === 'arrived_pickup'
          ? 'Marked arrived at pickup location'
          : 'Parcel picked up! Heading to buyer drop-off.',
      color: 'success',
      icon: 'i-mdi-check-circle-outline'
    })
    await refresh()
  } catch (error) {
    toast.add({
      title: error instanceof Error ? error.message : 'Could not update trip status',
      color: 'error'
    })
  } finally {
    isAdvancing.value = false
  }
}

function openPinHandoverModal() {
  pinDigits.value = []
  showPinModal.value = true
}

async function handleVerifyBuyerPin() {
  if (!activeJob.value) {
    return
  }
  const cleanPin = pinDigits.value.join('')
  if (cleanPin.length !== 6) {
    toast.add({ title: 'Enter all 6 digits of the buyer delivery PIN', color: 'warning' })
    return
  }

  isVerifyingPin.value = true
  try {
    const { data, error } = await supabase.rpc('complete_delivery_with_pin', {
      p_job_id: activeJob.value.id,
      p_pin: cleanPin
    })

    if (error) {
      throw error
    }

    const earned = Number(
      (data as { earned?: number } | null)?.earned ?? activeJob.value.rider_payout_ngn
    )
    showPinModal.value = false

    toast.add({
      title: `Delivery verified! ${formatPrice(earned)} credited to your wallet.`,
      color: 'success',
      icon: 'i-mdi-check-decagram'
    })

    await navigateTo('/', { replace: true })
  } catch (error) {
    toast.add({
      title: error instanceof Error ? error.message : 'Incorrect 6-digit PIN',
      color: 'error',
      icon: 'i-mdi-alert-circle-outline'
    })
  } finally {
    isVerifyingPin.value = false
  }
}
</script>
<template>
  <div class="space-y-5">
    <div v-if="status === 'pending'" class="space-y-4">
      <USkeleton class="h-32 rounded-3xl" />
      <USkeleton class="h-64 rounded-3xl" />
    </div>

    <!-- No Active Trip State -->
    <div
      v-else-if="!activeJob"
      class="flex flex-col items-center justify-center gap-3 rounded-3xl border border-default bg-default p-10 text-center shadow-xs"
    >
      <span class="grid size-16 place-items-center rounded-3xl bg-primary/10 text-primary">
        <UIcon name="i-mdi-navigation-variant-outline" class="size-8" />
      </span>
      <h1 class="text-xl font-extrabold text-highlighted">No Active Delivery</h1>
      <p class="max-w-xs text-xs text-muted">
        Head over to the Live Radar to accept an incoming Kitchen or Retail Express dispatch.
      </p>
      <UButton
        to="/"
        size="lg"
        color="primary"
        icon="i-mdi-radar"
        label="Open Job Radar"
        class="mt-1 min-h-11 rounded-full px-6 font-extrabold"
      />
    </div>

    <!-- Active Trip Cockpit -->
    <template v-else>
      <!-- Trip Header & Earning Pill -->
      <section class="rounded-3xl bg-slate-950 p-5 text-white shadow-lg">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              <UBadge
                :color="activeJob.vertical === 'kitchen' ? 'warning' : 'primary'"
                variant="solid"
                size="xs"
                :label="activeJob.vertical === 'kitchen' ? 'HOT FOOD' : 'EXPRESS PARCEL'"
                class="font-extrabold"
              />
              <span class="font-mono text-xs text-slate-300">{{ activeJob.job_code }}</span>
            </div>
            <h1 class="mt-1.5 text-lg font-extrabold sm:text-xl">
              {{ activeJob.pickup_name }} → {{ activeJob.dropoff_city }}
            </h1>
          </div>

          <div class="text-right">
            <div class="text-[11px] text-slate-400">Trip Payout</div>
            <div class="text-xl font-extrabold text-emerald-400">
              {{ formatPrice(Number(activeJob.rider_payout_ngn)) }}
            </div>
          </div>
        </div>

        <!-- 4-Step Custody Progress Grid -->
        <div class="mt-4 grid grid-cols-2 gap-2">
          <div
            v-for="(step, idx) in tripSteps"
            :key="step.key"
            class="flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold"
            :class="
              idx <= currentStepIndex
                ? 'border-primary/50 bg-primary/20 text-white'
                : 'border-white/10 bg-white/5 text-slate-400'
            "
          >
            <UIcon :name="step.icon" class="size-4 shrink-0" />
            <span class="truncate">{{ step.label }}</span>
          </div>
        </div>
      </section>

      <!-- Step A: Pickup Store / Kitchen Card -->
      <section
        class="space-y-3.5 rounded-3xl border p-5 shadow-xs"
        :class="
          currentStepIndex <= 1 ? 'border-warning/50 bg-default' : 'border-default bg-default/75'
        "
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-extrabold tracking-wider text-warning uppercase">
            Step 1 • Pickup Location
          </span>
          <UBadge
            v-if="currentStepIndex >= 2"
            color="success"
            variant="subtle"
            size="xs"
            label="Picked Up"
          />
        </div>

        <div>
          <div class="text-base font-extrabold text-highlighted">{{ activeJob.pickup_name }}</div>
          <div class="text-xs text-muted">
            {{ activeJob.pickup_address }}, {{ activeJob.pickup_city }},
            {{ activeJob.pickup_state }}
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <UButton
            v-if="pickupMapUrl"
            :href="pickupMapUrl"
            target="_blank"
            rel="noopener noreferrer"
            size="md"
            color="warning"
            variant="soft"
            icon="i-mdi-google-maps"
            label="Navigate"
            class="min-h-11 justify-center rounded-2xl font-extrabold"
          />
          <UButton
            v-if="activeJob.pickup_phone"
            :href="`tel:${activeJob.pickup_phone}`"
            size="md"
            color="neutral"
            variant="outline"
            icon="i-mdi-phone-outline"
            label="Call Merchant"
            class="min-h-11 justify-center rounded-2xl font-bold"
          />
        </div>
      </section>

      <!-- Step B: Customer Drop-Off Card -->
      <section
        class="space-y-3.5 rounded-3xl border p-5 shadow-xs"
        :class="
          currentStepIndex === 2 ? 'border-success/50 bg-default' : 'border-default bg-default'
        "
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-extrabold tracking-wider text-success uppercase">
            Step 2 • Customer Drop-Off
          </span>
          <span v-if="activeJob.distance_km != null" class="text-xs font-bold text-info">
            ~{{ activeJob.distance_km }} km
          </span>
        </div>

        <div>
          <div class="text-base font-extrabold text-highlighted">{{ activeJob.dropoff_name }}</div>
          <div class="text-xs text-muted">
            {{ activeJob.dropoff_address }}, {{ activeJob.dropoff_city }},
            {{ activeJob.dropoff_state }}
          </div>
          <div
            v-if="activeJob.dropoff_notes"
            class="mt-2 rounded-xl bg-warning/10 px-3 py-2 text-xs text-warning italic"
          >
            Note: "{{ activeJob.dropoff_notes }}"
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <UButton
            v-if="dropoffMapUrl"
            :href="dropoffMapUrl"
            target="_blank"
            rel="noopener noreferrer"
            size="md"
            color="success"
            variant="soft"
            icon="i-mdi-google-maps"
            label="Navigate"
            class="min-h-11 justify-center rounded-2xl font-extrabold"
          />
          <UButton
            v-if="activeJob.dropoff_phone"
            :href="`tel:${activeJob.dropoff_phone}`"
            size="md"
            color="neutral"
            variant="outline"
            icon="i-mdi-phone-outline"
            label="Call Buyer"
            class="min-h-11 justify-center rounded-2xl font-bold"
          />
        </div>
      </section>

      <!-- Primary Stage Action CTA -->
      <div class="pt-1">
        <UButton
          v-if="activeJob.status === 'assigned'"
          block
          size="xl"
          color="warning"
          variant="solid"
          icon="i-mdi-storefront-check-outline"
          label="I Have Arrived at Pickup"
          class="min-h-13 rounded-2xl font-extrabold shadow-md"
          :loading="isAdvancing"
          @click="advanceTripStage('arrived_pickup')"
        />

        <UButton
          v-else-if="activeJob.status === 'arrived_pickup'"
          block
          size="xl"
          color="primary"
          variant="solid"
          icon="i-mdi-package-variant-closed-check"
          label="Confirm Parcel Picked Up"
          class="min-h-13 rounded-2xl font-extrabold shadow-md"
          :loading="isAdvancing"
          @click="advanceTripStage('picked_up')"
        />

        <UButton
          v-else-if="activeJob.status === 'picked_up'"
          block
          size="xl"
          color="success"
          variant="solid"
          icon="i-mdi-shield-check-outline"
          label="Enter Buyer 6-Digit PIN"
          class="min-h-13 rounded-2xl font-extrabold shadow-md"
          @click="openPinHandoverModal"
        />
      </div>
    </template>

    <!-- 6-Digit Buyer Handover PIN Modal -->
    <UModal
      v-model:open="showPinModal"
      title="Verify Buyer 6-Digit PIN"
      description="Ask the customer for their 6-digit Trove PIN to complete delivery and credit your wallet."
    >
      <template #body>
        <form class="space-y-4 text-center" @submit.prevent="handleVerifyBuyerPin">
          <div class="flex justify-center py-2">
            <UPinInput v-model="pinDigits" :length="6" otp type="number" size="xl" />
          </div>

          <div class="grid grid-cols-2 gap-2.5 pt-2">
            <UButton
              type="button"
              size="lg"
              color="neutral"
              variant="outline"
              label="Cancel"
              class="min-h-11 justify-center rounded-2xl font-bold"
              @click="showPinModal = false"
            />
            <UButton
              type="submit"
              size="lg"
              color="success"
              variant="solid"
              icon="i-mdi-check-decagram"
              label="Complete Trip"
              class="min-h-11 justify-center rounded-2xl font-extrabold"
              :loading="isVerifyingPin"
              :disabled="isVerifyingPin || pinDigits.join('').length !== 6"
            />
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
