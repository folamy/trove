<script setup lang="ts">
definePageMeta({
  layout: false
})

const supabase = useSupabaseClient()
const route = useRoute()
const user = useSupabaseUser()
const { triggerHaptic } = useNativeBridge()

const newPassword = ref('')
const confirmNewPassword = ref('')
const showPassword = ref(false)
const isVerifyingLink = ref(true)
const linkError = ref('')
const isUpdating = ref(false)

onMounted(async () => {
  const tokenHash = typeof route.query.token_hash === 'string' ? route.query.token_hash : ''
  const code = typeof route.query.code === 'string' ? route.query.code : ''

  try {
    if (tokenHash) {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: 'recovery'
      })
      if (error) {
        throw error
      }
      return
    }

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (error) {
        throw error
      }
      return
    }

    // Fallback: parse #access_token & #refresh_token if present in hash
    const hashParams = new URLSearchParams(globalThis.window.location.hash.replace(/^#/, ''))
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
      return
    }

    const { data } = await supabase.auth.getSession()
    if (!data.session) {
      linkError.value = 'Recovery link is missing or expired. Please request a new reset link.'
    }
  } catch (error) {
    linkError.value =
      error instanceof Error
        ? error.message
        : 'Recovery link is invalid or expired. Please request a new reset link.'
  } finally {
    isVerifyingLink.value = false
  }
})

async function handleSaveNewPassword() {
  if (newPassword.value.length < 6) {
    notify({ message: 'New password must be at least 6 characters long', type: 'warning' })
    return
  }
  if (newPassword.value !== confirmNewPassword.value) {
    notify({ message: 'Passwords do not match', type: 'warning' })
    return
  }

  isUpdating.value = true
  try {
    const { error } = await supabase.auth.updateUser({ password: newPassword.value })
    if (error) {
      throw error
    }
    await triggerHaptic('heavy')
    notify({ message: 'Password updated! Welcome back to Trove Riders.', type: 'positive' })
    await navigateTo('/', { replace: true })
  } catch (error) {
    await triggerHaptic('light')
    notify({
      message: error instanceof Error ? error.message : 'Recovery link expired. Request a new one.',
      type: 'negative'
    })
  } finally {
    isUpdating.value = false
  }
}
</script>

<template>
  <UApp>
    <main class="flex min-h-dvh flex-col items-center justify-center bg-slate-950 p-5 text-white">
      <section
        class="w-full max-w-md space-y-5 rounded-3xl border border-white/15 bg-slate-900/90 p-6 shadow-2xl sm:p-8"
      >
        <div class="space-y-1.5 text-center">
          <span
            class="mx-auto grid size-12 place-items-center rounded-2xl bg-primary/15 text-primary"
          >
            <UIcon name="i-mdi-lock-reset" class="size-6" />
          </span>
          <h1 class="font-display text-2xl font-extrabold text-white">Set New Rider Password</h1>
          <p class="text-xs text-slate-300">
            {{
              isVerifyingLink
                ? 'Verifying your recovery link...'
                : linkError
                  ? linkError
                  : 'Choose a new password for your Trove Riders account.'
            }}
          </p>
        </div>

        <div v-if="isVerifyingLink" class="flex justify-center py-6">
          <UIcon name="i-mdi-loading" class="size-8 animate-spin text-primary" />
        </div>

        <div v-else-if="linkError" class="space-y-3">
          <UButton
            to="/login"
            block
            size="lg"
            color="primary"
            variant="solid"
            label="Back to Sign In"
            class="min-h-12 rounded-2xl font-extrabold"
          />
        </div>

        <form v-else class="space-y-3.5" @submit.prevent="handleSaveNewPassword">
          <UInput
            v-model="newPassword"
            size="xl"
            :type="showPassword ? 'text' : 'password'"
            placeholder="New password (min 6 chars)"
            icon="i-mdi-lock-outline"
            class="w-full"
            :ui="{
              base: 'min-h-13 rounded-2xl bg-white/10 text-base text-white placeholder:text-slate-400 ring-white/20 focus:ring-primary'
            }"
          >
            <template #trailing>
              <UButton
                type="button"
                round
                size="sm"
                color="neutral"
                variant="ghost"
                :icon="showPassword ? 'i-mdi-eye-off-outline' : 'i-mdi-eye-outline'"
                aria-label="Toggle password visibility"
                class="text-slate-300 hover:bg-white/10 hover:text-white"
                @click="showPassword = !showPassword"
              />
            </template>
          </UInput>

          <UInput
            v-model="confirmNewPassword"
            size="xl"
            :type="showPassword ? 'text' : 'password'"
            placeholder="Confirm new password"
            icon="i-mdi-lock-check-outline"
            class="w-full"
            :ui="{
              base: 'min-h-13 rounded-2xl bg-white/10 text-base text-white placeholder:text-slate-400 ring-white/20 focus:ring-primary'
            }"
          />

          <UButton
            type="submit"
            block
            size="xl"
            color="primary"
            variant="solid"
            icon="i-mdi-check-decagram"
            label="Update Password & Continue"
            class="min-h-13 rounded-2xl font-extrabold"
            :loading="isUpdating"
          />
        </form>
      </section>
    </main>
  </UApp>
</template>
