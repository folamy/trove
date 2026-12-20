export default defineNuxtRouteMiddleware(to => {
  const user = useSupabaseUser()

  if (!user.value) {
    return navigateTo({
      path: '/users',
      query: { redirect: to.fullPath }
    })
  }
})
