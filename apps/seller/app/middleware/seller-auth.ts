export default defineNuxtRouteMiddleware(async to => {
  const supabase = useSupabaseClient()
  const {
    data: { user }
  } = await supabase.auth.getUser()

  if (!user) {
    if (to.path === '/login' || to.path === '/confirm') {
      return
    }
    return navigateTo({
      path: '/login',
      query: to.fullPath !== '/' ? { redirect: to.fullPath } : undefined
    })
  }

  const { data: seller } = await supabase
    .from('sellers')
    .select('id')
    .eq('id', user.id)
    .maybeSingle()

  if (!seller) {
    if (to.path === '/onboarding') {
      return
    }
    return navigateTo('/onboarding')
  }

  if (to.path === '/login' || to.path === '/onboarding') {
    return navigateTo('/')
  }
})
