import { Capacitor } from '@capacitor/core'

const PRODUCTION_API_ORIGIN = 'https://vercel.app'

export function useApiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`

  if (import.meta.client) {
    const isNative = Capacitor.isNativePlatform()
    const origin = globalThis.window?.location?.origin ?? ''
    const isCapacitorWebView =
      isNative ||
      origin.startsWith('capacitor://') ||
      origin.startsWith('ionic://') ||
      origin === 'https://localhost'

    if (isCapacitorWebView) {
      const config = useRuntimeConfig()
      const pub = config.public as Record<string, unknown>
      // oxlint-disable-next-line typescript/no-base-to-string
      const configured = String(pub.apiBaseUrl || pub.buyerUrl || '').replace(/\/$/, '')
      const base =
        configured && !configured.includes('localhost') && !configured.includes('127.0.0.1')
          ? configured
          : PRODUCTION_API_ORIGIN

      return `${base}${cleanPath}`
    }
  }

  return cleanPath
}
