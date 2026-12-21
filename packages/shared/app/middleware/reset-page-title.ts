export default defineNuxtRouteMiddleware(() => {
  const { resetPageTitle } = usePageTitle()
  resetPageTitle()
})
