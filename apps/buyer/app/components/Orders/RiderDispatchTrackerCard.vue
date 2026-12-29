<script setup lang="ts">
const {
  vertical,
  sourceOrderId,
  sourceItemId = 'all'
} = defineProps<{
  vertical: 'kitchen' | 'retail'
  sourceOrderId: string
  sourceItemId?: string | null
}>()

const supabase = useSupabaseClient<Database>()

interface AssignedRiderInfo {
  full_name: string
  phone: string
  vehicle_type: string
  vehicle_model: string | null
  plate_number: string | null
  rating: number
  current_lat: number | null
  current_lng: number | null
}

interface DeliveryJobTrackingRow {
  id: string
  job_code: string
  status: string
  required_vehicle: string
  distance_km: number | null
  picked_up_at: string | null
  delivered_at: string | null
  riders: AssignedRiderInfo | null
}

const { data: job, refresh } = await useAsyncData<DeliveryJobTrackingRow | null>(
  () => `buyer-rider-track-${vertical}-${sourceOrderId}-${sourceItemId ?? 'all'}`,
  async () => {
    let query = supabase
      .from('delivery_jobs')
      .select(
        'id, job_code, status, required_vehicle, distance_km, picked_up_at, delivered_at, riders(full_name, phone, vehicle_type, vehicle_model, plate_number, rating, current_lat, current_lng)'
      )
      .eq('vertical', vertical)
      .eq('source_order_id', sourceOrderId)

    if (sourceItemId) {
      query = query.eq('source_item_id', sourceItemId)
    }

    const { data } = await query.order('created_at', { ascending: false }).limit(1).maybeSingle()
    return (data as unknown as DeliveryJobTrackingRow | null) ?? null
  },
  { default: () => null }
)

const statusBadge = computed(() => {
  switch (job.value?.status) {
    case 'open': {
      return { label: 'Assigning Nearby Trove Rider...', color: 'warning' as const }
    }
    case 'assigned': {
      return { label: 'Rider Heading to Store Pickup', color: 'info' as const }
    }
    case 'arrived_pickup': {
      return { label: 'Rider at Store for Pickup', color: 'info' as const }
    }
    case 'picked_up': {
      return { label: 'Out for Delivery to You', color: 'primary' as const }
    }
    case 'delivered': {
      return { label: 'Delivered & PIN Verified', color: 'success' as const }
    }
    default: {
      return null
    }
  }
})

const riderLiveMapUrl = computed(() => {
  const r = job.value?.riders
  if (!r || r.current_lat == null || r.current_lng == null) {
    return ''
  }
  const url = new URL('https://google.com')
  url.pathname = '/maps/search/'
  url.searchParams.set('api', '1')
  url.searchParams.set('query', `${r.current_lat},${r.current_lng}`)
  return url.toString()
})

let trackChannel: ReturnType<typeof supabase.channel> | null = null

onMounted(() => {
  trackChannel = supabase
    .channel(`buyer-track-${vertical}-${sourceOrderId}-${sourceItemId ?? 'all'}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'delivery_jobs',
        filter: `source_order_id=eq.${sourceOrderId}`
      },
      () => {
        refresh()
      }
    )
    .subscribe()
})

onBeforeUnmount(() => {
  if (trackChannel) {
    supabase.removeChannel(trackChannel)
  }
})
</script>

<template>
  <div
    v-if="job && job.status !== 'cancelled' && statusBadge"
    class="space-y-3 rounded-2xl border border-primary/25 bg-primary/5 p-3.5 text-xs sm:p-4"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <span class="grid size-8 place-items-center rounded-xl bg-primary text-white">
          <UIcon name="i-mdi-moped-outline" class="size-4.5" />
        </span>
        <div>
          <div class="font-extrabold text-highlighted">Trove Rider Dispatch</div>
          <div class="font-mono text-[11px] text-muted">{{ job.job_code }}</div>
        </div>
      </div>

      <UBadge :color="statusBadge.color" variant="solid" size="xs" class="font-extrabold">
        {{ statusBadge.label }}
      </UBadge>
    </div>

    <!-- Assigned Rider Details -->
    <div
      v-if="job.riders"
      class="flex flex-col justify-between gap-3 rounded-xl border border-default bg-default p-3 sm:flex-row sm:items-center"
    >
      <div class="space-y-0.5">
        <div class="flex items-center gap-1.5 text-sm font-extrabold text-highlighted">
          <span>{{ job.riders.full_name }}</span>
          <span class="text-xs font-bold text-amber-500">
            ★ {{ Number(job.riders.rating ?? 5).toFixed(1) }}
          </span>
        </div>
        <div class="text-[11px] text-muted uppercase">
          {{ job.riders.vehicle_type }}
          <template v-if="job.riders.vehicle_model"> • {{ job.riders.vehicle_model }}</template>
          <template v-if="job.riders.plate_number">
            • <strong class="text-highlighted">{{ job.riders.plate_number }}</strong>
          </template>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UButton
          v-if="riderLiveMapUrl && job.status !== 'delivered'"
          :href="riderLiveMapUrl"
          target="_blank"
          rel="noopener noreferrer"
          size="xs"
          color="info"
          variant="soft"
          icon="i-mdi-map-marker-radius-outline"
          label="Live Location"
          class="min-h-8 rounded-full px-3 font-bold"
        />
        <UButton
          v-if="job.riders.phone"
          :href="`tel:${job.riders.phone}`"
          size="xs"
          color="primary"
          variant="solid"
          icon="i-mdi-phone-outline"
          label="Call Rider"
          class="min-h-8 rounded-full px-3.5 font-extrabold"
        />
      </div>
    </div>
  </div>
</template>
