export function useNetworkStatus() {
  const isOnline = useState<boolean>('trove-network-online', () => true)
  const hasServerError = useState<boolean>('trove-supabase-unreachable', () => false)
  const lastErrorMessage = useState<string>('trove-network-error-msg', () => '')
  const retrying = useState<boolean>('trove-network-retrying', () => false)

  function reportNetworkError(
    message = 'Unable to reach Trove servers. Check your internet connection.'
  ) {
    hasServerError.value = true
    lastErrorMessage.value = message
  }

  function clearNetworkError() {
    hasServerError.value = false
    lastErrorMessage.value = ''
  }

  async function retryConnection() {
    retrying.value = true
    try {
      if (import.meta.client && !navigator.onLine) {
        isOnline.value = false
        return
      }
      isOnline.value = true
      clearNetworkError()
      await refreshNuxtData()
    } finally {
      retrying.value = false
    }
  }

  const showBanner = computed(() => !isOnline.value || hasServerError.value)

  return {
    isOnline,
    hasServerError,
    lastErrorMessage,
    retrying,
    showBanner,
    reportNetworkError,
    clearNetworkError,
    retryConnection
  }
}
