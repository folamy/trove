<script setup lang="ts">
definePageMeta({
  layout: false
})

const supabase = useSupabaseClient()
const user = useSupabaseUser()
const { isNative, bindDeepLinkAuth } = useNativeBridge()

const email = ref('')
const password = ref('')
const isSubmitting = ref(false)
const isGoogleLoading = ref(false)

watch(
  user,
  async u => {
    if (u) {
      await navigateTo('/', { replace: true })
    }
  },
  { immediate: true }
)

onMounted(() => {
  bindDeepLinkAuth(async callbackUrl => {
    try {
      const parsed = new URL(callbackUrl)
      const code = parsed.searchParams.get('code')
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code)
        if (error) {
          throw error
        }
        await navigateTo('/', { replace: true })
        return
      }

      // Implicit hash fallback (#access_token=...&refresh_token=...)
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
        await navigateTo('/', { replace: true })
      }
    } catch (error) {
      notify({
        message: error instanceof Error ? error.message : 'Could not complete mobile sign-in',
        type: 'negative'
      })
    } finally {
      isGoogleLoading.value = false
    }
  })
})

async function handleGoogleLogin() {
  isGoogleLoading.value = true
  try {
    const redirectTo = isNative.value
      ? 'ng.trove.riders://auth/callback'
      : import.meta.client
        ? `${globalThis.window.location.origin}/`
        : undefined

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo }
    })
    if (error) {
      throw error
    }
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not launch Google sign-in',
      type: 'negative'
    })
    isGoogleLoading.value = false
  }
}

async function handleEmailLogin() {
  if (!email.value.trim() || !password.value) {
    notify({ message: 'Enter your email and password', type: 'warning' })
    return
  }

  isSubmitting.value = true
  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.value.trim(),
      password: password.value
    })
    if (error) {
      throw error
    }
    await navigateTo('/', { replace: true })
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Invalid login credentials',
      type: 'negative'
    })
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <UApp>
    <main class="flex min-h-dvh flex-col justify-between bg-slate-950 p-5 text-white sm:p-8">
      <div class="mx-auto flex w-full max-w-md items-center justify-between">
        <div class="flex items-center gap-2.5">
          <span class="grid size-10 place-items-center rounded-2xl bg-primary text-white">
            <UIcon name="i-mdi-moped-outline" class="size-6" />
          </span>
          <span class="text-base font-extrabold tracking-tight">Trove Riders</span>
        </div>
        <UBadge
          color="primary"
          variant="subtle"
          size="xs"
          label="NIGERIA FLEET"
          class="font-bold"
        />
      </div>

      <div
        class="mx-auto my-auto w-full max-w-md space-y-6 rounded-3xl border border-white/15 bg-white/5 p-6 shadow-2xl backdrop-blur-xl sm:p-8"
      >
        <div class="space-y-1.5 text-center">
          <h1 class="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            Deliver & Earn on Your Schedule
          </h1>
          <p class="text-xs leading-relaxed text-slate-300 sm:text-sm">
            Instant Kitchen & Retail Express dispatches across Nigeria with transparent per-km
            payouts and fast NUBAN withdrawals.
          </p>
        </div>

        <UButton
          block
          size="xl"
          color="primary"
          variant="solid"
          icon="i-logos-google-icon"
          label="Continue with Google"
          class="min-h-13 rounded-full font-extrabold"
          :loading="isGoogleLoading"
          @click="handleGoogleLogin"
        />

        <div class="flex items-center gap-3 text-xs text-slate-400">
          <div class="h-px flex-1 bg-white/15" />
          <span>or sign in with email</span>
          <div class="h-px flex-1 bg-white/15" />
        </div>

        <form class="space-y-3.5" @submit.prevent="handleEmailLogin">
          <UInput
            v-model="email"
            size="lg"
            type="email"
            placeholder="rider@trove.ng"
            icon="i-mdi-email-outline"
            class="w-full"
          />
          <UInput
            v-model="password"
            size="lg"
            type="password"
            placeholder="Password"
            icon="i-mdi-lock-outline"
            class="w-full"
          />
          <UButton
            type="submit"
            block
            size="lg"
            color="neutral"
            variant="outline"
            label="Sign In"
            class="min-h-12 rounded-full border-white/25 font-extrabold text-white hover:bg-white/10"
            :loading="isSubmitting"
          />
        </form>
      </div>

      <footer class="text-center text-xs text-slate-400">
        6-Digit PIN Handover Protection • Powered by Trove Logistics
      </footer>
    </main>
  </UApp>
</template>
