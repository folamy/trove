<script setup lang="ts">
definePageMeta({
  middleware: 'rider-auth'
})

const supabase = useSupabaseClient()
const toast = useToast()
const { uid, riderProfile, isVerified, isOnline, toggleOnlineShift, isTogglingShift } =
  useRiderProfile()
const formatPrice = (price: number) => usePriceFormatter(price)

const claimingJobId = ref<string | null>(null)

// Explicit safe column list — never select delivery_pin on the client
const SAFE_JOB_COLUMNS =
  'id, job_code, vertical, source_order_id, seller_id, buyer_id, rider_id, pickup_name, pickup_phone, pickup_state, pickup_city, pickup_address, pickup_lat, pickup_lng, dropoff_name, dropoff_phone, dropoff_state, dropoff_city, dropoff_address, dropoff_lat, dropoff_lng, dropoff_notes, distance_km, delivery_speed, delivery_fee_ngn, rider_payout_ngn, status, assigned_at, picked_up_at, created_at'

const {
  data: radarData,
  status,
  refresh
} = await useAsyncData(
  () => `rider-radar-${uid.value ?? 'none'}-${riderProfile.value?.state ?? ''}`,
  async () => {
    if (!uid.value || !riderProfile.value) {
      return { activeJob: null, openJobs: [] }
    }

    const [activeRes, openRes] = await Promise.all([
      supabase
        .from('delivery_jobs')
        .select(SAFE_JOB_COLUMNS)
        .eq('rider_id', uid.value)
        .in('status', ['assigned', 'arrived_pickup', 'picked_up'])
        .order('assigned_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('delivery_jobs')
        .select(SAFE_JOB_COLUMNS)
        .eq('status', 'open')
        .ilike('pickup_state', riderProfile.value.state.trim())
        .order('created_at', { ascending: false })
        .limit(30)
    ])

    return {
      activeJob: activeRes.data ?? null,
      openJobs: openRes.data ?? []
    }
  },
  {
    default: () => ({ activeJob: null, openJobs: [] }),
    watch: [uid, () => riderProfile.value?.state]
  }
)

async function handleClaimJob(jobId: string) {
  if (radarData.value.activeJob) {
    toast.add({
      title: 'Complete your current active trip before accepting a new one',
      color: 'warning'
    })
    await navigateTo('/trip')
    return
  }

  claimingJobId.value = jobId
  try {
    const { error } = await supabase.rpc('claim_delivery_job', { p_job_id: jobId })
    if (error) {
      throw error
    }
    toast.add({
      title: 'Job accepted! Head to pickup location.',
      color: 'success',
      icon: 'i-mdi-moped-outline'
    })
    await navigateTo('/trip')
  } catch (error) {
    toast.add({
      title: error instanceof Error ? error.message : 'Could not accept job',
      color: 'error',
      icon: 'i-mdi-alert-circle-outline'
    })
    await refresh()
  } finally {
    claimingJobId.value = null
  }
}

let radarChannel: ReturnType<typeof supabase.channel> | null = null

onMounted(() => {
  if (!riderProfile.value?.state) {
    return
  }
  radarChannel = supabase
    .channel(`rider-jobs-radar-${riderProfile.value.state}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'delivery_jobs' }, payload => {
      if (payload.eventType === 'INSERT' && isOnline.value) {
        toast.add({
          title: 'New delivery request nearby!',
          color: 'primary',
          icon: 'i-mdi-bell-ring-outline'
        })
      }
      refresh()
    })
    .subscribe()
})

onBeforeUnmount(() => {
  if (radarChannel) {
    supabase.removeChannel(radarChannel)
  }
})
</script>
<template>
  <div class="space-y-5">
    <!-- Active Trip Banner -->
    <NuxtLink
      v-if="radarData.activeJob"
      to="/trip"
      class="flex items-center justify-between gap-3 rounded-3xl bg-primary p-4 text-white shadow-lg transition hover:opacity-95 sm:p-5"
    >
      <div class="flex min-w-0 items-center gap-3.5">
        <span class="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/20">
          <UIcon name="i-mdi-navigation-variant" class="size-6 animate-pulse" />
        </span>
        <div class="min-w-0">
          <div class="text-[11px] font-extrabold tracking-wider uppercase opacity-90">
            Active Trip In Progress • {{ radarData.activeJob.job_code }}
          </div>
          <div class="truncate text-base font-extrabold">
            {{ radarData.activeJob.pickup_name }} → {{ radarData.activeJob.dropoff_city }}
          </div>
        </div>
      </div>
      <UIcon name="i-mdi-chevron-right" class="size-6 shrink-0" />
    </NuxtLink>

    <!-- KYC Verification Status Banner -->
    <div
      v-if="!isVerified"
      class="space-y-3 rounded-3xl border border-warning/40 bg-warning/10 p-5 text-sm"
    >
      <div class="flex items-center gap-2.5 font-extrabold text-warning">
        <UIcon name="i-mdi-shield-account-outline" class="size-6 shrink-0" />
        <span>
          {{
            riderProfile?.kyc_status === 'rejected'
              ? 'KYC Verification Rejected'
              : 'Account Under KYC Compliance Review'
          }}
        </span>
      </div>
      <p class="text-xs leading-relaxed text-muted">
        {{
          riderProfile?.kyc_rejection_reason ||
          'Our operations team is verifying your Government ID, plate number, and selfie. You will be able to go Online and accept deliveries as soon as your profile is approved.'
        }}
      </p>
      <UButton
        to="/profile"
        size="md"
        color="warning"
        variant="solid"
        label="Review Profile & KYC"
        class="min-h-10 rounded-full px-5 font-extrabold"
      />
    </div>

    <!-- Offline Shift Prompt -->
    <div
      v-else-if="!isOnline"
      class="flex flex-col items-center justify-center gap-3 rounded-3xl border border-default bg-default p-8 text-center shadow-xs"
    >
      <span class="grid size-16 place-items-center rounded-3xl bg-primary/10 text-primary">
        <UIcon name="i-mdi-moped-outline" class="size-9" />
      </span>
      <h2 class="text-xl font-extrabold text-highlighted">You are currently Offline</h2>
      <p class="max-w-xs text-xs text-muted">
        Go Online to start receiving live Kitchen & Retail Express delivery requests in
        <strong>{{ riderProfile?.state }}</strong>.
      </p>
      <UButton
        size="xl"
        color="success"
        variant="solid"
        icon="i-mdi-power"
        label="Go Online Now"
        class="mt-1 min-h-12 rounded-full px-8 font-extrabold"
        :loading="isTogglingShift"
        @click="toggleOnlineShift(true)"
      />
    </div>

    <!-- Live Dispatch Feed Header -->
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-lg font-extrabold text-highlighted sm:text-xl">
          Available Jobs ({{ radarData.openJobs.length }})
        </h1>
        <p class="text-xs text-muted">{{ riderProfile?.state }} Dispatch Pool</p>
      </div>

      <UButton
        round
        size="md"
        color="neutral"
        variant="outline"
        icon="i-mdi-refresh"
        aria-label="Refresh job radar"
        class="min-h-10 min-w-10 justify-center"
        :loading="status === 'pending'"
        @click="refresh()"
      />
    </div>

    <!-- Open Jobs List -->
    <div v-if="status === 'pending'" class="space-y-3">
      <USkeleton v-for="n in 3" :key="n" class="h-44 rounded-3xl" />
    </div>

    <div
      v-else-if="radarData.openJobs.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-3xl border border-default bg-default px-4 py-14 text-center shadow-xs"
    >
      <UIcon name="i-mdi-radar" class="size-11 animate-pulse text-primary" />
      <h3 class="text-base font-extrabold text-highlighted">Scanning for nearby dispatches...</h3>
      <p class="max-w-xs text-xs text-muted">
        Stay Online — new hot meal and express package orders in {{ riderProfile?.state }} will pop
        up here automatically.
      </p>
    </div>

    <div v-else class="space-y-4">
      <article
        v-for="job in radarData.openJobs"
        :key="job.id"
        class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-5"
      >
        <div class="flex items-start justify-between gap-3 border-b border-default pb-3">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <UBadge
                :color="job.vertical === 'kitchen' ? 'warning' : 'primary'"
                variant="solid"
                size="xs"
                :icon="
                  job.vertical === 'kitchen'
                    ? 'i-mdi-silverware-fork-knife'
                    : 'i-mdi-package-variant-closed'
                "
                :label="job.vertical === 'kitchen' ? 'HOT FOOD' : 'EXPRESS PARCEL'"
                class="font-extrabold"
              />
              <UBadge
                v-if="job.distance_km != null"
                color="info"
                variant="subtle"
                size="xs"
                :label="`${job.distance_km} km`"
                class="font-bold"
              />
              <span class="font-mono text-[11px] text-muted">{{ job.job_code }}</span>
            </div>
          </div>

          <div class="text-right">
            <div class="text-[11px] font-semibold text-muted">Your Earning</div>
            <div class="text-xl font-extrabold text-success">
              {{ formatPrice(Number(job.rider_payout_ngn)) }}
            </div>
          </div>
        </div>

        <!-- Route Visualization -->
        <div class="space-y-3 text-xs">
          <div class="flex items-start gap-3">
            <span
              class="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-warning/15 text-warning"
            >
              <UIcon name="i-mdi-storefront-outline" class="size-3.5" />
            </span>
            <div class="min-w-0 flex-1">
              <div class="font-extrabold text-highlighted">Pickup: {{ job.pickup_name }}</div>
              <div class="text-muted">{{ job.pickup_address }}, {{ job.pickup_city }}</div>
            </div>
          </div>

          <div class="flex items-start gap-3">
            <span
              class="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-success/15 text-success"
            >
              <UIcon name="i-mdi-map-marker-check-outline" class="size-3.5" />
            </span>
            <div class="min-w-0 flex-1">
              <div class="font-extrabold text-highlighted">Drop-off: {{ job.dropoff_city }}</div>
              <div class="text-muted">{{ job.dropoff_address }}</div>
            </div>
          </div>
        </div>

        <UButton
          block
          size="xl"
          color="primary"
          variant="solid"
          icon="i-mdi-check-bold"
          label="Accept Delivery Job"
          class="min-h-12 rounded-2xl font-extrabold shadow-xs"
          :loading="claimingJobId === job.id"
          :disabled="!isOnline || claimingJobId !== null"
          @click="handleClaimJob(job.id)"
        />
      </article>
    </div>
  </div>
</template>
