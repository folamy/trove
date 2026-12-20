export default defineNuxtPlugin(() => {
  const { isOnline, reportNetworkError, clearNetworkError, retryConnection } = useNetworkStatus()

  isOnline.value = navigator.onLine

  globalThis.window.addEventListener('offline', () => {
    isOnline.value = false
  })

  globalThis.window.addEventListener('online', async () => {
    isOnline.value = true
    await retryConnection()
  })

  // Wrap global fetch to detect Supabase / API network drops cleanly
  const originalFetch = globalThis.window.fetch.bind(globalThis.window)
  globalThis.window.fetch = async (...args) => {
    const reqUrl =
      typeof args[0] === 'string' ? args[0] : args[0] instanceof Request ? args[0].url : ''
    const isBackendCall = reqUrl.includes('supabase.co') || reqUrl.startsWith('/api/')

    try {
      const response = await originalFetch(...args)
      if (isBackendCall) {
        if (response.status >= 502 && response.status <= 504) {
          reportNetworkError('Trove servers are temporarily unreachable. Please retry.')
        } else if (response.ok) {
          clearNetworkError()
        }
      }
      return response
    } catch (error) {
      if (isBackendCall) {
        isOnline.value = navigator.onLine
        reportNetworkError(
          navigator.onLine
            ? 'Connection to server interrupted. Please check your network and retry.'
            : 'You are currently offline.'
        )
      }
      throw error
    }
  }
})
