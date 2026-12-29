import { Capacitor } from '@capacitor/core'

export default defineNuxtPlugin(() => {
  if (!Capacitor.isNativePlatform()) {
    return
  }

  const config = useRuntimeConfig()
  // oxlint-disable-next-line typescript/no-base-to-string
  const apiBase = String(config.public.apiBaseUrl || config.public.buyerUrl || '').replace(
    /\/$/,
    ''
  )

  if (!apiBase) {
    return
  }

  const originalFetch = globalThis.$fetch
  globalThis.$fetch = originalFetch.create({
    baseURL: apiBase
  })
})
