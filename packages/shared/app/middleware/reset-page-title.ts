export default defineNuxtRouteMiddleware((to, from) => {
  // Only reset when navigating to a different path (ignores hash/query-only updates if desired)
  if (to.path !== from.path) {
    const { resetPageTitle } = usePageTitle()
    resetPageTitle(to)
  }
})
