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

const securityHighlights = [
  {
    icon: 'i-mdi-shield-lock-outline',
    title: 'Single-Session Staff Guard',
    caption: 'Automatic device session enforcement & allowlist verification'
  },
  {
    icon: 'i-mdi-check-decagram-outline',
    title: 'KYC, Payouts & Escrow Control',
    caption: 'Review merchant verifications, bank disbursements & commission rules'
  },
  {
    icon: 'i-mdi-gavel',
    title: 'Dispute & Rider Governance',
    caption: 'Resolve buyer-seller escalations and monitor live ecosystem operations'
  }
]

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
    <div class="min-h-dvh bg-default text-default">
      <div class="grid min-h-dvh grid-cols-1 lg:grid-cols-12">
        <!-- Left Dark Security & Ops Panel -->
        <section
          class="relative order-last flex flex-col justify-between gap-8 bg-slate-950 bg-cover bg-center p-6 text-white sm:p-10 lg:order-first lg:col-span-6 lg:p-14"
          style="background-image: url('/store/bg2.png')"
        >
          <div
            class="pointer-events-none absolute inset-0 bg-linear-to-br from-slate-950/82 via-slate-950/75 to-slate-900/82 backdrop-blur-[1px]"
          />

          <div class="relative z-10 flex h-full flex-col justify-between gap-8">
            <div class="hidden items-center gap-2.5 lg:flex">
              <img src="/icons/dark-logo.png" alt="Trove" class="h-10 w-auto" />
              <UBadge
                color="primary"
                variant="subtle"
                size="sm"
                label="OPS COMMAND"
                class="font-extrabold tracking-wider"
              />
            </div>

            <div class="mx-auto w-full max-w-lg space-y-6">
              <UBadge
                color="warning"
                variant="subtle"
                size="md"
                icon="i-mdi-shield-key-outline"
                label="AUTHORIZED PERSONNEL ONLY"
                class="rounded-full px-3.5 py-1 text-xs font-extrabold tracking-wider"
              />

              <h2
                class="font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl sm:leading-tight"
              >
                Trove Internal
                <span class="mt-1 block text-primary">Operations Console.</span>
              </h2>

              <p class="text-sm leading-relaxed text-slate-200 sm:text-base">
                Central governance for merchant KYC approvals, escrow payouts, sponsored ad audits,
                and marketplace trust & safety.
              </p>

              <div class="space-y-3 pt-1">
                <div
                  v-for="item in securityHighlights"
                  :key="item.title"
                  class="flex items-start gap-3.5 rounded-2xl border border-white/15 bg-slate-950/55 p-3.5 backdrop-blur-xs"
                >
                  <span
                    class="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/20 text-primary"
                  >
                    <UIcon :name="item.icon" class="size-5" />
                  </span>
                  <div>
                    <div class="text-sm font-extrabold text-white">{{ item.title }}</div>
                    <div class="text-xs text-slate-300">{{ item.caption }}</div>
                  </div>
                </div>
              </div>
            </div>

            <div class="flex items-center justify-between text-xs text-slate-300">
              <span>© {{ new Date().getFullYear() }} Trove Internal Operations</span>
              <span class="font-mono text-[11px] text-slate-400">SESSION MONITORED</span>
            </div>
          </div>
        </section>

        <!-- Right Auth Form Panel -->
        <section
          class="order-first flex flex-col justify-between gap-6 bg-default p-5 sm:p-8 lg:order-last lg:col-span-6 lg:p-12"
        >
          <!-- Top Bar -->
          <header class="flex w-full items-center justify-between">
            <div class="flex items-center gap-2 lg:invisible">
              <img src="/icons/light-logo.png" alt="Trove" class="h-9 w-auto dark:hidden" />
              <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-9 w-auto dark:block" />
            </div>

            <div class="flex items-center gap-2">
              <UBadge
                color="primary"
                variant="subtle"
                size="md"
                icon="i-mdi-shield-account-outline"
                label="Internal Ops"
                class="rounded-full px-3.5 py-1 font-extrabold"
              />
              <DarkModeSwitch variant="ghost" color="neutral" size="md" />
            </div>
          </header>

          <!-- Centered Auth Card -->
          <div class="mx-auto w-full max-w-md space-y-5">
            <div>
              <h1 class="text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl">
                {{ mode === 'signin' ? 'Admin Operations Sign In' : 'Activate Staff Account' }}
              </h1>
              <p class="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
                {{
                  mode === 'signin'
                    ? 'Restricted to authorized Trove Support, Operations, and Super Admin personnel.'
                    : 'Only emails pre-authorized by a Super Admin can register an Admin password.'
                }}
              </p>
            </div>

            <!-- Sign In / Register Switcher -->
            <div
              class="grid grid-cols-2 gap-1 rounded-2xl border border-default bg-elevated/50 p-1"
            >
              <UButton
                type="button"
                block
                size="lg"
                :color="mode === 'signin' ? 'primary' : 'neutral'"
                :variant="mode === 'signin' ? 'solid' : 'ghost'"
                label="Sign In"
                class="min-h-11 rounded-xl font-extrabold"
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
                size="lg"
                :color="mode === 'signup' ? 'primary' : 'neutral'"
                :variant="mode === 'signup' ? 'solid' : 'ghost'"
                label="Staff Register"
                class="min-h-11 rounded-xl font-extrabold"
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
            <UForm
              :schema="adminAuthSchema"
              :state="form"
              class="space-y-4"
              @submit="handleFormSubmit"
            >
              <UFormField v-if="mode === 'signup'" label="Full Name *" name="fullName">
                <UInput
                  v-model="form.fullName"
                  size="xl"
                  icon="i-mdi-account-outline"
                  placeholder="Enter your full name"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Authorized Staff Email *" name="email">
                <UInput
                  v-model="form.email"
                  size="xl"
                  type="email"
                  icon="i-mdi-email-outline"
                  placeholder="staff@trove.cv"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Password *" name="password" hint="Minimum 6 characters">
                <UInput
                  v-model="form.password"
                  size="xl"
                  :type="showPassword ? 'text' : 'password'"
                  icon="i-mdi-lock-outline"
                  placeholder="••••••••"
                  class="w-full"
                >
                  <template #trailing>
                    <UButton
                      type="button"
                      round
                      size="md"
                      color="neutral"
                      variant="ghost"
                      :icon="showPassword ? 'i-mdi-eye-off-outline' : 'i-mdi-eye-outline'"
                      aria-label="Toggle password visibility"
                      @click="showPassword = !showPassword"
                    />
                  </template>
                </UInput>
              </UFormField>

              <div class="flex justify-end text-xs">
                <NuxtLink
                  to="/admin/forgot-password"
                  class="font-bold text-primary hover:underline"
                >
                  Forgot password?
                </NuxtLink>
              </div>

              <UButton
                type="submit"
                block
                size="xl"
                color="primary"
                variant="solid"
                icon="i-mdi-shield-check-outline"
                :label="
                  mode === 'signin' ? 'Sign In to Admin Portal' : 'Activate & Enter Admin Portal'
                "
                class="min-h-12 rounded-2xl font-extrabold"
                :loading="loading"
              />
            </UForm>

            <div class="flex items-center gap-3">
              <USeparator class="flex-1" />
              <span class="text-xs font-medium text-muted">or staff SSO</span>
              <USeparator class="flex-1" />
            </div>

            <UButton
              block
              size="xl"
              color="neutral"
              variant="outline"
              icon="i-logos-google-icon"
              label="Continue with Staff Google Account"
              class="min-h-12 rounded-2xl font-bold"
              :loading="googleLoading"
              @click="handleGoogleLogin"
            />
          </div>

          <footer class="flex items-center justify-between text-xs text-muted">
            <span>Trove Operations Security</span>
            <span>Need access? Contact a Super Admin</span>
          </footer>
        </section>
      </div>
    </div>
  </UApp>
</template>
