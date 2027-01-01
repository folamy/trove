<script setup lang="ts">
import { Capacitor } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { Browser } from '@capacitor/browser'

const supabase = useSupabaseClient()
const router = useRouter()
const { isNative, bindDeepLinkAuth, triggerHaptic } = useNativeBridge()
const handledUrls = new Set<string>()

const isAjaxBusy = ref(false)
let activeRequests = 0

if (import.meta.client) {
  const nuxtApp = useNuxtApp()
  nuxtApp.hook('app:mounted', () => {
    const baseFetch = globalThis.$fetch
    globalThis.$fetch = Object.assign(
      async <T = unknown>(
        request: Parameters<typeof baseFetch>[0],
        opts?: Parameters<typeof baseFetch>[1]
      ) => {
        const method = String(opts?.method ?? 'GET').toUpperCase()
        const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)
        if (isMutation) {
          activeRequests += 1
          isAjaxBusy.value = true
        }
        try {
          return await baseFetch<T>(request, opts)
        } finally {
          if (isMutation) {
            activeRequests = Math.max(0, activeRequests - 1)
            if (activeRequests === 0) {
              isAjaxBusy.value = false
            }
          }
        }
      },
      baseFetch
    )
  })
}

async function processAuthDeepLink(callbackUrl: string) {
  if (!callbackUrl.includes('auth/callback') || handledUrls.has(callbackUrl)) {
    return
  }
  handledUrls.add(callbackUrl)

  if (Capacitor.getPlatform() === 'ios') {
    await Browser.close().catch(() => {})
  }

  try {
    const parsed = new URL(callbackUrl)

    const code = parsed.searchParams.get('code')
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (error) {
        const { data: existing } = await supabase.auth.getSession()
        if (!existing.session) {
          throw error
        }
      }
      await triggerHaptic('medium')
      await navigateTo('/', { replace: true })
      return
    }

    const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''))
    const accessToken = hashParams.get('access_token')
    const refreshToken = hashParams.get('refresh_token')
    const linkType = hashParams.get('type')

    if (accessToken && refreshToken) {
      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken
      })
      if (error) {
        throw error
      }
      await triggerHaptic('medium')
      await navigateTo(linkType === 'recovery' ? '/reset-password' : '/', { replace: true })
      return
    }

    const tokenHash = parsed.searchParams.get('token_hash')
    const otpType = parsed.searchParams.get('type') as 'signup' | 'recovery' | null
    if (tokenHash && otpType) {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: otpType
      })
      if (error) {
        throw error
      }
      await triggerHaptic('medium')
      await navigateTo(otpType === 'recovery' ? '/reset-password' : '/', { replace: true })
    }
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not complete sign-in',
      type: 'negative'
    })
  }
}

useHardwareBackButton({
  rootTabs: ['/', '/trip', '/earnings', '/profile', '/login', '/onboarding']
})

onMounted(async () => {
  if (!isNative.value) {
    return
  }

  void CapApp.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack && globalThis.window.history.length > 1) {
      router.back()
    } else {
      void CapApp.exitApp()
    }
  })

  bindDeepLinkAuth(processAuthDeepLink)
  const launch = await CapApp.getLaunchUrl().catch(() => null)
  if (launch?.url) {
    await processAuthDeepLink(launch.url)
  }
})
</script>

<template>
  <UApp>
    <NuxtLoadingIndicator color="#f97316" :height="3" />
    <div v-if="isAjaxBusy" class="fixed inset-x-0 top-0 z-50 h-0.75 animate-pulse bg-primary" />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
