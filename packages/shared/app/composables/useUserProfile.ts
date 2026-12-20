export function useUserProfile() {
  const supabase = useSupabaseClient<Database>()
  const user = useSupabaseUser()

  const userId = computed(() => user.value?.sub ?? user.value?.id ?? null)

  const {
    data: profile,
    status,
    error,
    refresh
  } = useAsyncData<Profile | null>(
    'shared-user-profile',
    async () => {
      let uid = userId.value
      if (!uid) {
        const { data } = await supabase.auth.getUser()
        uid = data.user?.id ?? null
      }
      if (!uid) {
        return null
      }

      const { data, error: fetchError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', uid)
        .maybeSingle()

      if (fetchError) {
        console.error('Error fetching user profile:', fetchError.message)
        return null
      }
      return data
    },
    {
      default: () => null,
      watch: [userId]
    }
  )

  const isSaving = ref(false)

  async function updateProfile(updates: ProfileUpdate): Promise<boolean> {
    let uid = userId.value
    if (!uid) {
      const { data } = await supabase.auth.getUser()
      uid = data.user?.id ?? null
    }
    if (!uid) {
      return false
    }

    isSaving.value = true
    try {
      const { data, error: updateError } = await supabase
        .from('profiles')
        .upsert(
          {
            id: uid,
            ...updates,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'id' }
        )
        .select()
        .single()

      if (updateError) {
        throw updateError
      }

      profile.value = data
      notify({ message: 'Profile updated successfully', type: 'positive' })
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update profile'
      notify({ message, type: 'negative' })
      return false
    } finally {
      isSaving.value = false
    }
  }

  return {
    profile,
    status,
    error,
    refresh,
    isSaving,
    updateProfile
  }
}
