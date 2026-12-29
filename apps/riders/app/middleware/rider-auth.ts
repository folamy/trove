export default defineNuxtRouteMiddleware(async to => {
  const user = useSupabaseUser()
  if (!user.value) {
    return navigateTo('/login', { replace: true })
  }

  const { riderProfile, refresh } = useRiderProfile()
  if (!riderProfile.value) {
    await refresh()
  }

  // Force new riders without a profile row to complete onboarding first
  if (!riderProfile.value && to.path !== '/onboarding') {
    return navigateTo('/onboarding', { replace: true })
  }
})
