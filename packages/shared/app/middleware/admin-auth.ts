export default defineNuxtRouteMiddleware(async () => {
  const supabase = useSupabaseClient<Database>()
  const user = useSupabaseUser()
  const uid = user.value?.sub ?? user.value?.id

  if (!uid) {
    return navigateTo('/login?redirect=/admin')
  }

  const { data } = await supabase.from('profiles').select('is_admin').eq('id', uid).maybeSingle()

  if (!data?.is_admin) {
    return navigateTo('/store')
  }
})
