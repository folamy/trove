<script setup lang="ts">
import { Browser } from '@capacitor/browser'

definePageMeta({
  layout: false
})

const supabase = useSupabaseClient()
const user = useSupabaseUser()
const { isNative, bindDeepLinkAuth, triggerHaptic } = useNativeBridge()

const authMode = ref<'signin' | 'signup'>('signin')
const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const showPassword = ref(false)
const isSubmitting = ref(false)
const isGoogleLoading = ref(false)

const resetOpen = ref(false)
const resetEmail = ref('')
const isSendingReset = ref(false)

const updatePasswordOpen = ref(false)
const newPassword = ref('')
const confirmNewPassword = ref('')
const isUpdatingPassword = ref(false)

const fleetHighlights = [
  { icon: 'i-mdi-cash-fast', label: '85% Trip Payouts' },
  { icon: 'i-mdi-shield-key-outline', label: '6-Digit PIN Safety' },
  { icon: 'i-mdi-bank-transfer-out', label: 'Fast NUBAN Cashout' }
] as const

watch(
  user,
  async u => {
    if (u && !updatePasswordOpen.value) {
      await navigateTo('/', { replace: true })
    }
  },
  { immediate: true }
)

onMounted(() => {
  // Listen for Supabase PASSWORD_RECOVERY event when rider clicks Resend recovery link
  const {
    data: { subscription }
  } = supabase.auth.onAuthStateChange(event => {
    if (event === 'PASSWORD_RECOVERY') {
      updatePasswordOpen.value = true
    }
  })

  onBeforeUnmount(() => {
    subscription.unsubscribe()
  })

  bindDeepLinkAuth(async callbackUrl => {
    try {
      const parsed = new URL(callbackUrl)
      const code = parsed.searchParams.get('code')
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code)
        if (error) {
          throw error
        }
        globalThis.window.history.replaceState({}, '', '/')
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

        if (linkType === 'recovery') {
          updatePasswordOpen.value = true
          return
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

// Inside handleGoogleLogin():
async function handleGoogleLogin() {
  if (isGoogleLoading.value) {
    return
  }
  isGoogleLoading.value = true
  try {
    await triggerHaptic('light')
    const redirectTo = isNative.value
      ? 'ng.trove.riders://auth/callback'
      : import.meta.client
        ? `${globalThis.window.location.origin}/`
        : undefined

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: isNative.value
      }
    })
    if (error) {
      throw error
    }
    if (isNative.value && data?.url) {
      await Browser.open({ url: data.url })
    }
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not launch Google sign-in',
      type: 'negative'
    })
    isGoogleLoading.value = false
  }
}

async function handleEmailAuth() {
  const cleanEmail = email.value.trim().toLowerCase()
  if (!cleanEmail || !password.value) {
    notify({ message: 'Enter your email and password', type: 'warning' })
    return
  }

  if (authMode.value === 'signup') {
    if (password.value.length < 6) {
      notify({ message: 'Password must be at least 6 characters long', type: 'warning' })
      return
    }
    if (password.value !== confirmPassword.value) {
      notify({ message: 'Passwords do not match', type: 'warning' })
      return
    }
  }

  isSubmitting.value = true
  try {
    if (authMode.value === 'signup') {
      const redirectTo = isNative.value
        ? 'ng.trove.riders://auth/callback'
        : import.meta.client
          ? `${globalThis.window.location.origin}/onboarding`
          : undefined

      await $fetch('/api/riders/signup', {
        method: 'POST',
        body: {
          email: cleanEmail,
          password: password.value,
          redirectTo
        }
      })

      await triggerHaptic('medium')
      notify({
        message: 'Verification email sent! Check your inbox to confirm and continue.',
        type: 'positive'
      })
      authMode.value = 'signin'
      confirmPassword.value = ''
      return
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: password.value
    })
    if (error) {
      throw error
    }
    await triggerHaptic('medium')
    await navigateTo('/', { replace: true })
  } catch (error) {
    await triggerHaptic('light')
    const fetchMessage =
      (error as { data?: { statusMessage?: string }; statusMessage?: string } | null)?.data
        ?.statusMessage ?? (error as { statusMessage?: string } | null)?.statusMessage

    notify({
      message:
        fetchMessage ||
        (error instanceof Error
          ? error.message
          : authMode.value === 'signup'
            ? 'Could not create rider account'
            : 'Invalid login credentials'),
      type: 'negative'
    })
  } finally {
    isSubmitting.value = false
  }
}

function openResetModal() {
  resetEmail.value = email.value.trim()
  resetOpen.value = true
}

async function handlePasswordReset() {
  if (!resetEmail.value.trim()) {
    notify({ message: 'Enter your registered rider email', type: 'warning' })
    return
  }

  isSendingReset.value = true
  try {
    const redirectTo = isNative.value
      ? 'ng.trove.riders://auth/callback'
      : import.meta.client
        ? `${globalThis.window.location.origin}/reset-password`
        : undefined

    await $fetch('/api/riders/reset-password', {
      method: 'POST',
      body: {
        email: resetEmail.value.trim().toLowerCase(),
        redirectTo
      }
    })

    resetOpen.value = false
    notify({
      message: 'Password reset link sent — check your email inbox.',
      type: 'positive'
    })
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not send reset link',
      type: 'negative'
    })
  } finally {
    isSendingReset.value = false
  }
}

async function handleSaveNewPassword() {
  if (newPassword.value.length < 6) {
    notify({ message: 'New password must be at least 6 characters long', type: 'warning' })
    return
  }
  if (newPassword.value !== confirmNewPassword.value) {
    notify({ message: 'Passwords do not match', type: 'warning' })
    return
  }

  isUpdatingPassword.value = true
  try {
    const { error } = await supabase.auth.updateUser({ password: newPassword.value })
    if (error) {
      throw error
    }
    await triggerHaptic('heavy')
    updatePasswordOpen.value = false
    newPassword.value = ''
    confirmNewPassword.value = ''
    notify({ message: 'Password updated! Welcome back.', type: 'positive' })
    await navigateTo('/', { replace: true })
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not update password',
      type: 'negative'
    })
  } finally {
    isUpdatingPassword.value = false
  }
}
</script>
<template>
  <UApp>
    <main
      class="relative flex min-h-dvh flex-col justify-between overflow-hidden bg-slate-950 text-white"
    >
      <!-- Full-Bleed Background Visual + Multi-Stop Dark Vignette -->
      <img
        src="/images/lagos-3.jpeg"
        alt="Trove Logistics Dispatch"
        class="pointer-events-none absolute inset-0 size-full scale-105 object-cover object-center opacity-40"
      />
      <div
        class="pointer-events-none absolute inset-0 bg-linear-to-b from-slate-950/85 via-slate-950/70 to-slate-950"
      />
      <div
        class="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full bg-primary/25 blur-3xl test"
      />

      <!-- Top Brand Bar -->
      <header
        class="relative z-10 mx-auto flex w-full max-w-md items-center justify-between px-5 pt-5 sm:px-6 sm:pt-7"
      >
        <div class="flex items-center gap-2.5">
          <span
            class="grid size-11 place-items-center rounded-2xl text-white shadow-lg shadow-primary/30"
          >
            <img src="/assets/logo/logo1.png" class="size-10" />
          </span>
          <div>
            <div class="text-base font-extrabold tracking-tight text-white">Trove Riders</div>
            <div class="text-[11px] font-semibold text-slate-300">Dispatch & Fleet App</div>
          </div>
        </div>

        <UBadge
          color="success"
          variant="subtle"
          size="xs"
          icon="i-mdi-shield-check-outline"
          label="NIGERIA FLEET"
          class="rounded-full px-3 py-1 font-extrabold"
        />
      </header>

      <!-- Hero Copy & Bottom-Sheet Auth Card -->
      <div
        class="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col justify-end gap-5 px-4 pt-8 pb-6 sm:justify-center sm:px-6"
      >
        <div class="space-y-2 px-1 text-left sm:text-center">
          <UBadge
            color="primary"
            variant="solid"
            size="xs"
            label="KITCHEN • RETAIL EXPRESS • HEAVY LOADS"
            class="rounded-full px-3 py-0.5 font-extrabold tracking-wide"
          />
          <h1
            class="font-display text-3xl leading-tight font-extrabold tracking-tight text-white sm:text-4xl"
          >
            Ride Smart. Earn Every Trip.
          </h1>
          <p class="text-xs leading-relaxed text-slate-300 sm:text-sm">
            Accept live hot-meal and express parcel dispatches in your city with transparent per-km
            earnings and instant NUBAN withdrawals.
          </p>

          <!-- 3 Fleet Value Pills -->
          <div class="flex flex-wrap gap-1.5 pt-1 sm:justify-center">
            <span
              v-for="item in fleetHighlights"
              :key="item.label"
              class="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold text-slate-100 backdrop-blur-md"
            >
              <UIcon :name="item.icon" class="size-3.5 text-primary" />
              <span>{{ item.label }}</span>
            </span>
          </div>
        </div>

        <!-- Elevated Glass Sign-In / Sign-Up Card -->
        <section
          class="space-y-5 rounded-3xl border border-white/15 bg-slate-900/85 p-5 shadow-2xl backdrop-blur-2xl sm:p-7"
        >
          <!-- Mode Switcher Pill -->
          <div class="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-white/5 p-1">
            <button
              type="button"
              class="min-h-10 cursor-pointer rounded-xl text-xs font-extrabold transition"
              :class="
                authMode === 'signin'
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              "
              @click="authMode = 'signin'"
            >
              Sign In
            </button>
            <button
              type="button"
              class="min-h-10 cursor-pointer rounded-xl text-xs font-extrabold transition"
              :class="
                authMode === 'signup'
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              "
              @click="authMode = 'signup'"
            >
              Create Account
            </button>
          </div>

          <UButton
            block
            size="xl"
            variant="solid "
            icon="i-logos-google-icon"
            label="Continue with Google"
            class="min-h-13 rounded-2xl font-extrabold text-slate-900 shadow-lg hover:bg-slate-100 bg-secondary text-white"
            :loading="isGoogleLoading"
            @click="handleGoogleLogin"
          />

          <div
            class="flex items-center gap-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase"
          >
            <div class="h-px flex-1 bg-white/15" />
            <span>
              {{ authMode === 'signup' ? 'or register with email' : 'or sign in with email' }}
            </span>
            <div class="h-px flex-1 bg-white/15" />
          </div>

          <form class="space-y-3.5" @submit.prevent="handleEmailAuth">
            <UInput
              v-model="email"
              size="xl"
              type="email"
              placeholder="rider@trove.ng"
              icon="i-mdi-email-outline"
              class="w-full"
              :ui="{
                base: 'min-h-13 rounded-2xl bg-white/10 text-base text-white placeholder:text-slate-400 ring-white/20 focus:ring-primary'
              }"
            />

            <UInput
              v-model="password"
              size="xl"
              :type="showPassword ? 'text' : 'password'"
              :placeholder="authMode === 'signup' ? 'Create password (min 6 chars)' : 'Password'"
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
                  size="xl"
                  color="neutral"
                  variant="ghost"
                  :icon="showPassword ? 'i-mdi-eye-off-outline' : 'i-mdi-eye-outline'"
                  aria-label="Toggle password visibility"
                  class="hover:bg-slate-400 hover:text-default"
                  @click="showPassword = !showPassword"
                />
              </template>
            </UInput>

            <UInput
              v-if="authMode === 'signup'"
              v-model="confirmPassword"
              size="xl"
              :type="showPassword ? 'text' : 'password'"
              placeholder="Confirm password"
              icon="i-mdi-lock-check-outline"
              class="w-full"
              :ui="{
                base: 'min-h-13 rounded-2xl bg-white/10 text-base text-white placeholder:text-slate-400 ring-white/20 focus:ring-primary'
              }"
            />

            <div v-if="authMode === 'signin'" class="flex justify-end">
              <button
                type="button"
                class="cursor-pointer text-xs font-bold text-primary hover:underline"
                @click="openResetModal"
              >
                Forgot password?
              </button>
            </div>

            <UButton
              type="submit"
              block
              size="xl"
              color="primary"
              variant="solid"
              :icon="authMode === 'signup' ? 'i-mdi-account-plus-outline' : 'i-mdi-login'"
              :label="authMode === 'signup' ? 'Create Rider Account' : 'Sign In to Dispatch'"
              class="min-h-13 rounded-2xl font-extrabold shadow-lg shadow-primary/25"
              :loading="isSubmitting"
            />
          </form>
        </section>
      </div>
      <footer class="relative z-10 pb-5 text-center text-[11px] text-slate-400">
        New riders complete a 3-step KYC setup right after signing in
      </footer>

      <!-- Forgot Password Modal -->
      <UModal
        v-model:open="resetOpen"
        title="Reset Rider Password"
        description="Enter your registered email address and we will send you a password reset link."
      >
        <template #body>
          <form class="space-y-4" @submit.prevent="handlePasswordReset">
            <UFormField label="Email Address *">
              <UInput
                v-model="resetEmail"
                size="lg"
                type="email"
                placeholder="rider@trove.ng"
                icon="i-mdi-email-outline"
                class="w-full"
              />
            </UFormField>

            <div class="grid grid-cols-2 gap-2.5">
              <UButton
                type="button"
                size="lg"
                color="neutral"
                variant="outline"
                label="Cancel"
                class="min-h-11 justify-center rounded-2xl font-bold"
                @click="resetOpen = false"
              />
              <UButton
                type="submit"
                size="lg"
                color="primary"
                variant="solid"
                label="Send Reset Link"
                class="min-h-11 justify-center rounded-2xl font-extrabold"
                :loading="isSendingReset"
              />
            </div>
          </form>
        </template>
      </UModal>

      <!-- Set New Password Modal (Triggered from Resend Recovery Link) -->
      <UModal
        v-model:open="updatePasswordOpen"
        title="Set New Rider Password"
        description="Choose a new password for your Trove Riders account."
      >
        <template #body>
          <form class="space-y-4" @submit.prevent="handleSaveNewPassword">
            <UFormField label="New Password (Min 6 characters) *">
              <UInput
                v-model="newPassword"
                size="lg"
                type="password"
                placeholder="Enter new password"
                icon="i-mdi-lock-outline"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Confirm New Password *">
              <UInput
                v-model="confirmNewPassword"
                size="lg"
                type="password"
                placeholder="Re-enter new password"
                icon="i-mdi-lock-check-outline"
                class="w-full"
              />
            </UFormField>

            <UButton
              type="submit"
              block
              size="lg"
              color="primary"
              variant="solid"
              icon="i-mdi-check-decagram"
              label="Update Password & Sign In"
              class="min-h-12 rounded-2xl font-extrabold"
              :loading="isUpdatingPassword"
            />
          </form>
        </template>
      </UModal>
    </main>
  </UApp>
</template>
