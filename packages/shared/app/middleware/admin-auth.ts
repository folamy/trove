export default defineNuxtRouteMiddleware(async to => {
  const user = useSupabaseUser()
  const uid = user.value?.sub ?? user.value?.id

  if (!uid) {
    return navigateTo({
      path: '/admin/login',
      query: { redirect: to.fullPath }
    })
  }

  const supabase = useSupabaseClient<Database>()
  const { data: profile } = await supabase
    .from('profiles')
    .select('is_admin')
    .eq('id', uid)
    .maybeSingle()

  if (!profile?.is_admin) {
    return navigateTo('/admin/login')
  }
})
