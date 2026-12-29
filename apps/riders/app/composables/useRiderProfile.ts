export interface RiderProfileRow {
  id: string
  full_name: string
  email: string | null
  phone: string
  avatar_url: string | null
  state: string
  city: string
  vehicle_type: 'bicycle' | 'motorcycle' | 'tricycle' | 'van'
  vehicle_model: string | null
  plate_number: string | null
  kyc_status: 'pending' | 'verified' | 'rejected' | 'suspended'
  kyc_id_type: string | null
  kyc_id_number: string | null
  kyc_id_doc_url: string | null
  kyc_selfie_url: string | null
  guarantor_name: string | null
  guarantor_phone: string | null
  kyc_rejection_reason: string | null
  verified_at: string | null
  is_online: boolean
  current_lat: number | null
  current_lng: number | null
  heading: number | null
  last_seen_at: string | null
  rating: number
  completed_trips: number
  payout_bank_name: string | null
  payout_bank_code: string | null
  payout_account_number: string | null
  payout_account_name: string | null
  created_at: string
  updated_at: string
  push_token?: string | null
}

export function useRiderProfile() {
  const supabase = useSupabaseClient()
  const user = useSupabaseUser()
  const toast = useToast()

  const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)
  const riderProfile = useState<RiderProfileRow | null>('trove-rider-profile', () => null)
  const isLoading = useState<boolean>('trove-rider-loading', () => false)
  const isTogglingShift = useState<boolean>('trove-rider-toggling-shift', () => false)

  const isVerified = computed(() => riderProfile.value?.kyc_status === 'verified')
  const isOnline = computed(() => Boolean(riderProfile.value?.is_online && isVerified.value))

  async function refresh() {
    if (!uid.value) {
      riderProfile.value = null
      return null
    }
    isLoading.value = true
    try {
      const { data, error } = await supabase
        .from('riders')
        .select('*')
        .eq('id', uid.value)
        .maybeSingle()

      if (error) {
        console.error('Error fetching rider profile:', error.message)
        return null
      }
      riderProfile.value = (data as RiderProfileRow | null) ?? null
      return riderProfile.value
    } finally {
      isLoading.value = false
    }
  }

  async function updateRiderProfile(patch: Partial<RiderProfileRow>) {
    if (!uid.value) {
      return false
    }
    const { error } = await supabase
      .from('riders')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', uid.value)

    if (error) {
      toast.add({ title: error.message, color: 'error', icon: 'i-mdi-alert-circle-outline' })
      return false
    }
    await refresh()
    return true
  }

  async function toggleOnlineShift(nextOnline: boolean) {
    if (!uid.value || !riderProfile.value) {
      return
    }
    if (nextOnline && riderProfile.value.kyc_status !== 'verified') {
      toast.add({
        title: 'Complete KYC verification before going online',
        color: 'warning',
        icon: 'i-mdi-shield-alert-outline'
      })
      return
    }

    isTogglingShift.value = true
    try {
      const ok = await updateRiderProfile({
        is_online: nextOnline,
        last_seen_at: new Date().toISOString()
      })
      if (ok) {
        toast.add({
          title: nextOnline
            ? 'You are Online — receiving live dispatch jobs'
            : 'Shift paused — you are Offline',
          color: nextOnline ? 'success' : 'neutral',
          icon: nextOnline ? 'i-mdi-moped-outline' : 'i-mdi-pause-circle-outline'
        })
      }
    } finally {
      isTogglingShift.value = false
    }
  }

  async function pushGpsCoordinates(lat: number, lng: number, heading?: number | null) {
    if (!uid.value || !riderProfile.value?.is_online) {
      return
    }
    const now = new Date().toISOString()
    await supabase
      .from('riders')
      .update({
        current_lat: Number(lat.toFixed(6)),
        current_lng: Number(lng.toFixed(6)),
        heading: heading ?? null,
        last_seen_at: now
      })
      .eq('id', uid.value)
  }

  return {
    uid,
    riderProfile,
    isLoading,
    isTogglingShift,
    isVerified,
    isOnline,
    refresh,
    updateRiderProfile,
    toggleOnlineShift,
    pushGpsCoordinates
  }
}
