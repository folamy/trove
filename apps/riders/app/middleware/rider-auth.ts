export default defineNuxtRouteMiddleware(async to => {
  const supabase = useSupabaseClient()
  const user = useSupabaseUser()

  if (!user.value) {
    const { data } = await supabase.auth.getSession()
    if (!data.session?.user) {
      return navigateTo('/login', { replace: true })
    }
  }

  const { riderProfile, refresh } = useRiderProfile()
  if (!riderProfile.value) {
    await refresh()
  }

  if (!riderProfile.value && to.path !== '/onboarding') {
    return navigateTo('/onboarding', { replace: true })
  }

  if (riderProfile.value && to.path === '/onboarding') {
    return navigateTo('/', { replace: true })
  }
})
