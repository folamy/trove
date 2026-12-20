type ProfileRow = Database['public']['Tables']['profiles']['Row']

export const useUserStore = defineStore('user-store', () => {
  const client = useSupabaseClient<Database>()
  const session = useSupabaseSession()
  // const user = useSupabaseUser()
  // @ts-ignore
  const user = computed(() => session.value?.user ?? undefined)

  const profile = useState<ProfileRow | undefined>('user-profile-state', () => undefined)
  const isLoading = ref(false)

  const isLoggedIn = computed(() => Boolean(session.value))
  const userId = computed(() => (user.value ? user.value.id : undefined))
  const userEmail = computed(() => (user.value ? user.value.email : ''))

  // Fetch the user's extended profile from public.profiles
  async function fetchProfile() {
    if (!userId.value) {
      profile.value = undefined
      return undefined
    }

    isLoading.value = true
    try {
      const { data, error } = await client
        .from('profiles')
        .select('*')
        .eq('id', userId.value)
        .maybeSingle()

      if (error) {
        throw error
      }
      profile.value = data as ProfileRow
      return data
    } catch (error) {
      console.error('Error fetching profile:', error)
      return undefined
    } finally {
      isLoading.value = false
    }
  }

  // Update profile fields
  async function updateProfile(updates: Partial<ProfileRow>) {
    const uid = userId.value
    if (!uid) {
      return false
    }

    isLoading.value = true
    try {
      const { data, error } = await client
        .from('profiles')
        .upsert({
          id: uid,
          email: userEmail.value,
          ...updates
        })
        .select()
        .single()

      if (error) {
        throw error
      }
      profile.value = data

      notify({
        message: 'Profile updated successfully',
        type: 'positive'
      })
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update profile'
      notify({ message, type: 'negative' })
      return false
    } finally {
      isLoading.value = false
    }
  }

  // Email + Password Sign In
  async function signInWithEmail(email: string, password: string) {
    isLoading.value = true
    try {
      const { error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password
      })

      if (error) {
        throw error
      }

      await fetchProfile()
      notify({
        message: 'Welcome back!',
        type: 'positive'
      })
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid login credentials'
      notify({ message, type: 'negative' })
      return false
    } finally {
      isLoading.value = false
    }
  }

  // Email + Password Sign Up
  async function signUpWithEmail(payload: {
    email: string
    password: string
    fullName: string
    role?: 'buyer' | 'seller'
  }) {
    isLoading.value = true
    try {
      const { data, error } = await client.auth.signUp({
        email: payload.email.trim(),
        password: payload.password,
        options: {
          data: {
            full_name: payload.fullName.trim(),
            role: payload.role ?? 'buyer'
          }
        }
      })

      if (error) {
        throw error
      }

      notify({
        message: data.session
          ? 'Account created successfully!'
          : 'Check your email to confirm your account.',
        type: 'positive'
      })
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Sign up failed'
      notify({ message, type: 'negative' })
      return false
    } finally {
      isLoading.value = false
    }
  }

  // Sign Out
  async function logOut(redirectTo = '/') {
    isLoading.value = true
    try {
      const { error } = await client.auth.signOut()
      if (error) {
        throw error
      }

      profile.value = undefined
      notify({
        message: 'You have been logged out',
        type: 'info'
      })
      await navigateTo(redirectTo)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error signing out'
      notify({ message, type: 'negative' })
    } finally {
      isLoading.value = false
    }
  }

  // Inside packages/shared/app/stores/user.ts
  async function signInWithGoogle(redirectPath = '/') {
    isLoading.value = true
    try {
      const { origin } = globalThis.window.location
      const callbackUrl = `${origin}/confirm?redirect=${encodeURIComponent(redirectPath)}`

      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: callbackUrl,
          queryParams: {
            access_type: 'offline',
            prompt: 'consent'
          }
        }
      })

      if (error) {
        throw error
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Google sign-in failed'
      notify({ message, type: 'negative' })
      isLoading.value = false
    }
  }

  // Automatically sync profile whenever auth user changes
  watch(
    // @ts-ignore
    () => userId,
    async newId => {
      if (newId) {
        await fetchProfile()
      } else {
        profile.value = undefined
      }
    },
    { immediate: true }
  )

  return {
    profile,
    isLoading,
    isLoggedIn,
    userId,
    user,
    userEmail,
    fetchProfile,
    updateProfile,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    logOut
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useUserStore, import.meta.hot))
}
