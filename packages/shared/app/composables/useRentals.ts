export type RentalListingRow = Database['public']['Tables']['rental_listings']['Row']
export type RentalBookingRow = Database['public']['Tables']['rental_bookings']['Row']

export interface RentalListingWithHost extends RentalListingRow {
  sellers: {
    id: string
    business_name: string
    slug: string
    logo_url: string | null
    is_verified: boolean | null
    state: string | null
  } | null
}
export interface ExtensionHistoryEntry {
  previous_start_at?: string
  previous_end_at: string
  new_end_at: string
  extra_amount: number
  tx_ref?: string
  paid_at: string
}

const RENTAL_SELECT = `
  *,
  sellers (
    id,
    business_name,
    slug,
    logo_url,
    is_verified,
    state
  )
` as const

export function useRentals(filters?: { category?: Ref<string>; search?: Ref<string> }) {
  const client = useSupabaseClient<Database>()

  return useAsyncData<RentalListingWithHost[]>(
    () => `rentals-${filters?.category?.value ?? 'all'}-${filters?.search?.value ?? ''}`,
    async () => {
      let query = client
        .from('rental_listings')
        .select(RENTAL_SELECT)
        .eq('published', true)
        .order('created_at', { ascending: false })

      const cat = filters?.category?.value
      if (cat && cat !== 'all') {
        query = query.eq('category', cat)
      }

      const term = filters?.search?.value?.trim()
      if (term) {
        query = query.or(`title.ilike.%${term}%,city.ilike.%${term}%,state.ilike.%${term}%`)
      }

      const { data, error } = await query
      if (error) {
        console.error('Error fetching rentals:', error.message)
        return []
      }
      return (data as unknown as RentalListingWithHost[]) ?? []
    },
    {
      default: () => [],
      watch: [() => filters?.category?.value, () => filters?.search?.value]
    }
  )
}

export async function fetchBlockedBookings(listingId: string) {
  const client = useSupabaseClient<Database>()
  const { data, error } = await client.rpc('get_rental_booked_slots', {
    p_listing_id: listingId
  })

  if (error) {
    console.error('Error fetching booked slots:', error.message)
    return []
  }
  return data ?? []
}

export function useUserActiveRentalIds() {
  const client = useSupabaseClient<Database>()
  const user = useSupabaseUser()
  const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)

  return useAsyncData<string[]>(
    () => `user-active-rentals-${uid.value ?? 'guest'}`,
    async () => {
      if (!uid.value) {
        return []
      }
      const { data, error } = await client
        .from('rental_bookings')
        .select('listing_id')
        .eq('renter_id', uid.value)
        .in('status', ['pending', 'confirmed', 'active'])

      if (error || !data) {
        return []
      }
      return [...new Set(data.map(r => r.listing_id))]
    },
    {
      default: () => [],
      watch: [uid]
    }
  )
}

export function useRentalCountdown(tickMs = 1000) {
  const nowMs = ref(Date.now())
  let timer: ReturnType<typeof setInterval> | null = null

  onMounted(() => {
    timer = setInterval(() => {
      nowMs.value = Date.now()
    }, tickMs)
  })

  onBeforeUnmount(() => {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  })

  function isElapsed(endIso: string): boolean {
    return nowMs.value >= new Date(endIso).getTime()
  }

  function formatRemainingTime(endIso: string, suffix = 'remaining until drop-off'): string {
    const diffMs = new Date(endIso).getTime() - nowMs.value
    if (diffMs <= 0) {
      return 'Drop-off time reached'
    }

    const totalMins = Math.floor(diffMs / 60_000)
    const days = Math.floor(totalMins / (60 * 24))
    const hours = Math.floor((totalMins % (60 * 24)) / 60)
    const mins = totalMins % 60

    const dayLabel = `${days} ${days === 1 ? 'day' : 'days'}`
    const hourLabel = `${hours} ${hours === 1 ? 'hour' : 'hours'}`
    const minLabel = `${mins} ${mins === 1 ? 'minute' : 'minutes'}`

    return suffix
      ? `${dayLabel}-${hourLabel}-${minLabel} ${suffix}`
      : `${dayLabel}-${hourLabel}-${minLabel}`
  }

  return {
    nowMs,
    isElapsed,
    formatRemainingTime
  }
}

export function getExtensionHistory(raw: unknown): ExtensionHistoryEntry[] {
  if (!Array.isArray(raw)) {
    return []
  }
  return raw.filter((item): item is ExtensionHistoryEntry =>
    Boolean(item && typeof item === 'object' && 'previous_end_at' in item && 'new_end_at' in item)
  )
}
