import { Share } from '@capacitor/share'
import { Capacitor } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { Geolocation } from '@capacitor/geolocation'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { PushNotifications } from '@capacitor/push-notifications'

export function useNativeBridge() {
  const isNative = computed(() => Capacitor.isNativePlatform())
  const platform = computed(() => Capacitor.getPlatform())

  async function getNativePosition(): Promise<{ lat: number; lng: number } | null> {
    try {
      if (isNative.value) {
        const perm = await Geolocation.requestPermissions()
        if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
          return null
        }
      }

      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10_000
      })

      return {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6))
      }
    } catch {
      return null
    }
  }

  async function triggerHaptic(style: 'light' | 'medium' | 'heavy' = 'medium') {
    if (!isNative.value) {
      return
    }
    const map = {
      light: ImpactStyle.Light,
      medium: ImpactStyle.Medium,
      heavy: ImpactStyle.Heavy
    }
    await Haptics.impact({ style: map[style] }).catch(() => {})
  }

  async function registerPushToken(onToken: (token: string) => Promise<void> | void) {
    const config = useRuntimeConfig()
    if (!isNative.value || config.public.enableNativePush !== 'true') {
      return
    }
    const perm = await PushNotifications.requestPermissions()
    if (perm.receive !== 'granted') {
      return
    }
    await PushNotifications.addListener('registration', token => {
      void onToken(token.value)
    })
    await PushNotifications.register()
  }

  function bindDeepLinkAuth(onCallbackUrl: (url: string) => Promise<void> | void) {
    if (!isNative.value) {
      return
    }
    void CapApp.addListener('appUrlOpen', event => {
      if (event.url.includes('auth/callback')) {
        void onCallbackUrl(event.url)
      }
    })
  }

  async function shareNativeContent(payload: {
    title: string
    text?: string
    url: string
    dialogTitle?: string
  }): Promise<boolean> {
    await triggerHaptic('light')

    if (isNative.value) {
      try {
        await Share.share({
          title: payload.title,
          text: payload.text,
          url: payload.url,
          dialogTitle: payload.dialogTitle || payload.title
        })
        return true
      } catch {
        return false
      }
    }

    if (import.meta.client && navigator.share) {
      try {
        await navigator.share({
          title: payload.title,
          text: payload.text,
          url: payload.url
        })
        return true
      } catch {
        return false
      }
    }

    if (import.meta.client && navigator.clipboard) {
      await navigator.clipboard.writeText(payload.url)
      notify({
        message: 'Link copied to clipboard!',
        type: 'positive',
        icon: 'i-mdi-content-copy'
      })
      return true
    }

    return false
  }

  return {
    isNative,
    platform,
    getNativePosition,
    triggerHaptic,
    registerPushToken,
    bindDeepLinkAuth,
    shareNativeContent
  }
}
