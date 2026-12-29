export default defineNuxtRouteMiddleware(async to => {
  const user = useSupabaseUser()
  if (!user.value) {
    return navigateTo('/login', { replace: true })
  }

  const { riderProfile, refresh } = useRiderProfile()
  if (!riderProfile.value) {
    await refresh()
  }

  // New riders without a profile row must complete onboarding first
  if (!riderProfile.value && to.path !== '/onboarding') {
    return navigateTo('/onboarding', { replace: true })
  }

  // Existing / verified riders cannot revisit onboarding or re-register
  if (riderProfile.value && to.path === '/onboarding') {
    return navigateTo('/', { replace: true })
  }
})
