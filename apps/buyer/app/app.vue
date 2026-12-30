<script setup lang="ts">
import { Capacitor } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { Browser } from '@capacitor/browser'

useHead({
  titleTemplate: titleChunk => (titleChunk ? `${titleChunk} | Trove e-Market` : 'Trove e-Market')
})

const supabase = useSupabaseClient()
const { isNative, bindDeepLinkAuth, triggerHaptic } = useNativeBridge()
const handledUrls = new Set<string>()

async function processBuyerAuthDeepLink(callbackUrl: string) {
  if (!callbackUrl.includes('auth/callback') || handledUrls.has(callbackUrl)) {
    return
  }
  handledUrls.add(callbackUrl)

  if (Capacitor.getPlatform() === 'ios') {
    await Browser.close().catch(() => {})
  }

  try {
    const parsed = new URL(callbackUrl)
    const nextPath = sessionStorage.getItem('trove_buyer_oauth_redirect') || '/users/profile'
    sessionStorage.removeItem('trove_buyer_oauth_redirect')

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
      await navigateTo(nextPath, { replace: true })
      return
    }

    const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''))
    const accessToken = hashParams.get('access_token')
    const refreshToken = hashParams.get('refresh_token')

    if (accessToken && refreshToken) {
      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken
      })
      if (error) {
        throw error
      }
      await triggerHaptic('medium')
      await navigateTo(nextPath, { replace: true })
    }
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not complete sign-in',
      type: 'negative'
    })
  }
}

onMounted(async () => {
  if (!isNative.value) {
    return
  }
  bindDeepLinkAuth(processBuyerAuthDeepLink)
  const launch = await CapApp.getLaunchUrl().catch(() => null)
  if (launch?.url) {
    await processBuyerAuthDeepLink(launch.url)
  }
})
</script>

<template>
  <UApp>
    <NuxtPwaManifest />
    <NetworkStatusBanner />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
