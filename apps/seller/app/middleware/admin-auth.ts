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
    .select('is_admin, active_admin_session_id')
    .eq('id', uid)
    .maybeSingle()

  if (!profile?.is_admin) {
    return navigateTo('/admin/login?error=unauthorized')
  }

  const pwdVerified = useCookie<string | null>('trove_admin_pwd_ok')
  const localSid = useCookie<string | null>('trove_admin_sid_client')

  if (pwdVerified.value !== uid || !localSid.value) {
    return navigateTo({
      path: '/admin/verify-password',
      query: { redirect: to.fullPath }
    })
  }

  // Kick out older device/browser if a newer login replaced active_admin_session_id
  if (profile.active_admin_session_id && profile.active_admin_session_id !== localSid.value) {
    pwdVerified.value = null
    localSid.value = null
    await supabase.auth.signOut({ scope: 'local' })
    return navigateTo('/admin/login?error=session_replaced')
  }
})
