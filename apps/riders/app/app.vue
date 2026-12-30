<script setup lang="ts">
import { Capacitor } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { Browser } from '@capacitor/browser'

const supabase = useSupabaseClient()
const { isNative, bindDeepLinkAuth, triggerHaptic } = useNativeBridge()
const handledUrls = new Set<string>()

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

    // 1. Handle PKCE ?code= if returned by Supabase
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

    // 2. Handle Implicit #access_token= & #refresh_token=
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

    // 3. Handle Resend OTP ?token_hash=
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

onMounted(async () => {
  if (!isNative.value) {
    return
  }
  bindDeepLinkAuth(processAuthDeepLink)
  const launch = await CapApp.getLaunchUrl().catch(() => null)
  if (launch?.url) {
    await processAuthDeepLink(launch.url)
  }
})
</script>

<template>
  <UApp>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
