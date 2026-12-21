<script setup lang="ts">
definePageMeta({
  layout: false,
  middleware: ['reset-page-title']
})

const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const route = useRoute()

const mode = ref<'signin' | 'signup'>(route.query.tab === 'signup' ? 'signup' : 'signin')
const showPassword = ref(false)

const form = reactive({
  fullName: '',
  email: '',
  password: ''
})

const adminAuthSchema = createAdminAuthSchema(() => mode.value)

const loading = ref(false)
const googleLoading = ref(false)
const inlineError = ref('')

const redirectTarget = computed(() =>
  typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/admin')
    ? route.query.redirect
    : '/admin'
)

const bannerMessage = computed(() => {
  if (inlineError.value) {
    return inlineError.value
  }
  if (route.query.error === 'unauthorized') {
    return 'Access Denied: This email is not on the authorized Trove Staff allowlist. Contact a Super Admin to request access.'
  }
  if (route.query.error === 'session_replaced') {
    return 'You were signed out because your Admin account was opened on another device or browser.'
  }
  return ''
})

async function verifyAdminAndEnter(userId: string) {
  const { data: profile } = await supabase
    .from('profiles')
    .select('is_admin')
    .eq('id', userId)
    .maybeSingle()

  if (profile?.is_admin) {
    await navigateTo(redirectTarget.value, { replace: true })
    return
  }
  useCookie('trove_admin_pwd_ok').value = null
  await $fetch('/api/admin/reject-unauthorized', { method: 'POST' }).catch(() => {})
  await supabase.auth.signOut({ scope: 'local' })
  await navigateTo('/admin/login?error=unauthorized', { replace: true })
}

watch(
  user,
  async currentUser => {
    if (loading.value) {
      return
    }
    const uid = currentUser?.sub ?? currentUser?.id
    if (uid) {
      await verifyAdminAndEnter(uid)
    }
  },
  { immediate: true }
)

async function handleFormSubmit() {
  loading.value = true
  inlineError.value = ''

  try {
    if (mode.value === 'signup') {
      await $fetch('/api/admin/team/signup', {
        method: 'POST',
        body: {
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          password: form.password
        }
      })
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: form.email.trim(),
      password: form.password
    })

    if (error) {
      throw error
    }

    if (data.user?.id) {
      const { sessionId } = await $fetch<{ ok: boolean; sessionId: string }>(
        '/api/admin/team/claim-session',
        {
          method: 'POST'
        }
      )
      useCookie<string | null>('trove_admin_pwd_ok', {
        maxAge: 60 * 60 * 8,
        sameSite: 'lax'
      }).value = data.user?.id
      useCookie<string | null>('trove_admin_sid_client', {
        maxAge: 60 * 60 * 8,
        sameSite: 'lax'
      }).value = sessionId

      await verifyAdminAndEnter(data.user.id)
    }
  } catch (error: unknown) {
    const errObj = error as {
      statusCode?: number
      data?: { statusMessage?: string; message?: string }
      statusMessage?: string
      message?: string
    }

    const rawMsg =
      errObj?.data?.statusMessage ||
      errObj?.data?.message ||
      errObj?.statusMessage ||
      errObj?.message ||
      ''

    let msg = rawMsg || 'Authentication failed. Please check your details and try again.'

    if (errObj?.statusCode === 404 || rawMsg.includes('Page not found')) {
      msg = 'Admin registration service is temporarily unavailable. Please restart the server.'
    } else if (rawMsg.toLowerCase().includes('invalid login credentials')) {
      msg =
        'Incorrect email or password. If you have not activated your staff account yet, click "Staff Register".'
    }

    inlineError.value = msg
    notify({ message: msg, type: 'negative' })
  } finally {
    loading.value = false
  }
}

async function handleGoogleLogin() {
  googleLoading.value = true
  inlineError.value = ''
  try {
    const { origin } = globalThis.window.location
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${origin}/admin/login?redirect=${encodeURIComponent(redirectTarget.value)}`
      }
    })
    if (error) {
      throw error
    }
  } catch (error) {
    googleLoading.value = false
    notify({
      message: error instanceof Error ? error.message : 'Google sign-in failed',
      type: 'negative'
    })
  }
}

useSeoMeta({
  title: 'Admin Sign In — Trove Operations'
})
</script>

<template>
  <UApp>
    <main class="flex min-h-dvh items-center justify-center bg-muted/30 p-4">
      <div
        class="w-full max-w-md space-y-5 rounded-3xl border border-default bg-default p-6 shadow-xl sm:p-8"
      >
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <img src="/icons/light-logo.png" alt="Trove" class="h-8 w-auto dark:hidden" />
            <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-8 w-auto dark:block" />
            <UBadge color="primary" variant="subtle" size="xs" label="INTERNAL OPS" />
          </div>
          <DarkModeSwitch variant="soft" color="neutral" />
        </div>

        <div>
          <h1 class="text-2xl font-extrabold tracking-tight text-highlighted">
            {{ mode === 'signin' ? 'Admin Operations Sign In' : 'Activate Staff Account' }}
          </h1>
          <p class="mt-1 text-xs text-muted">
            {{
              mode === 'signin'
                ? 'Restricted to authorized Trove Support, Operations, and Super Admin personnel.'
                : 'Only emails pre-authorized by a Super Admin can register an Admin password.'
            }}
          </p>
        </div>

        <!-- Sign In / Register Switcher -->
        <div class="grid grid-cols-2 rounded-xl border border-default bg-elevated/40 p-1">
          <UButton
            type="button"
            block
            size="sm"
            :color="mode === 'signin' ? 'primary' : 'neutral'"
            :variant="mode === 'signin' ? 'solid' : 'ghost'"
            label="Sign In"
            class="rounded-lg font-semibold"
            @click="
              () => {
                mode = 'signin'
                inlineError = ''
              }
            "
          />
          <UButton
            type="button"
            block
            size="sm"
            :color="mode === 'signup' ? 'primary' : 'neutral'"
            :variant="mode === 'signup' ? 'solid' : 'ghost'"
            label="Staff Register"
            class="rounded-lg font-semibold"
            @click="
              () => {
                mode = 'signup'
                inlineError = ''
              }
            "
          />
        </div>

        <UAlert
          v-if="bannerMessage"
          color="error"
          variant="solid"
          icon="i-mdi-shield-alert-outline"
          title="Authorization Required"
          :description="bannerMessage"
        />

        <UForm :schema="adminAuthSchema" :state="form" class="space-y-4" @submit="handleFormSubmit">
          <UFormField v-if="mode === 'signup'" label="Full Name *" name="fullName">
            <UInput
              v-model="form.fullName"
              icon="i-mdi-account-outline"
              placeholder="Enter your full name"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Authorized Staff Email *" name="email">
            <UInput
              v-model="form.email"
              type="email"
              icon="i-mdi-email-outline"
              placeholder="staff@trove.cv"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Password *" name="password" hint="Minimum 6 characters">
            <UInput
              v-model="form.password"
              :type="showPassword ? 'text' : 'password'"
              icon="i-mdi-lock-outline"
              placeholder="••••••••"
              class="w-full"
            >
              <template #trailing>
                <UButton
                  type="button"
                  round
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  :icon="showPassword ? 'i-mdi-eye-off-outline' : 'i-mdi-eye-outline'"
                  @click="showPassword = !showPassword"
                />
              </template>
            </UInput>
          </UFormField>
          <div class="text-sm hover:text-error">
            <NuxtLink to="/admin/forgot-password">Forgot password?</NuxtLink>
          </div>
          <UButton
            type="submit"
            block
            size="lg"
            color="primary"
            variant="solid"
            icon="i-mdi-shield-check-outline"
            :label="mode === 'signin' ? 'Sign In to Admin Portal' : 'Activate & Enter Admin Portal'"
            class="rounded-full font-bold"
            :loading="loading"
          />
        </UForm>

        <USeparator label="OR" />

        <UButton
          block
          size="lg"
          color="neutral"
          variant="outline"
          icon="i-logos-google-icon"
          label="Continue with Staff Google Account"
          class="rounded-full font-semibold"
          :loading="googleLoading"
          @click="handleGoogleLogin"
        />
      </div>
    </main>
  </UApp>
</template>
