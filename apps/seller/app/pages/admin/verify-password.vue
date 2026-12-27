<script setup lang="ts">
definePageMeta({
  layout: false,
  middleware: ['reset-page-title']
})

const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const route = useRoute()
const verifyPasswordSchema = createAdminVerifyPasswordSchema(() => isNewStaffSetup.value)
const pwdVerified = useCookie<string | null>('trove_admin_pwd_ok', {
  maxAge: 60 * 60 * 8,
  sameSite: 'lax'
})

const uid = computed<string | null>(() => user.value?.sub ?? user.value?.id ?? null)
const userEmail = computed(() => String(user.value?.email || ''))

const redirectTarget = computed(() =>
  typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/admin')
    ? route.query.redirect
    : '/admin'
)

const { data: adminProfile, status } = await useAsyncData(
  () => `admin-pwd-check-${uid.value ?? 'anon'}`,
  async () => {
    if (!uid.value) {
      return null
    }
    const { data } = await supabase
      .from('profiles')
      .select('is_admin, full_name, admin_password_set')
      .eq('id', uid.value)
      .maybeSingle()
    return data
  },
  { watch: [uid] }
)

const isNewStaffSetup = computed(() => !adminProfile.value?.admin_password_set)

const form = reactive({
  fullName: '',
  password: '',
  confirmPassword: ''
})

watch(
  [adminProfile, user],
  ([p, u]) => {
    if (!form.fullName) {
      form.fullName =
        p?.full_name ||
        (u?.user_metadata?.full_name as string | undefined) ||
        (u?.user_metadata?.name as string | undefined) ||
        ''
    }
  },
  { immediate: true }
)

const submitting = ref(false)
const showPassword = ref(false)
const errorMsg = ref('')

async function handleVerifyOrSetup() {
  if (!uid.value || !userEmail.value) {
    await navigateTo('/admin/login', { replace: true })
    return
  }

  errorMsg.value = ''

  if (isNewStaffSetup.value) {
    if (form.fullName.trim().length < 2) {
      errorMsg.value = 'Please enter your desired display name (at least 2 characters).'
      return
    }

    submitting.value = true
    try {
      await $fetch('/api/admin/team/setup-password', {
        method: 'POST',
        body: {
          fullName: form.fullName.trim(),
          password: form.password
        }
      })

      pwdVerified.value = uid.value
      notify({ message: 'Admin profile & password configured!', type: 'positive' })
      await navigateTo(redirectTarget.value, { replace: true })
    } catch (error: unknown) {
      const errObj = error as { data?: { statusMessage?: string }; message?: string }
      errorMsg.value =
        errObj?.data?.statusMessage || errObj?.message || 'Could not save admin password.'
    } finally {
      submitting.value = false
    }
    return
  }

  if (!form.password) {
    errorMsg.value = 'Enter your Admin password to continue.'
    return
  }

  submitting.value = true
  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: userEmail.value,
      password: form.password
    })

    if (error) {
      throw new Error('Incorrect Admin password. Please try again.')
    }

    pwdVerified.value = uid.value
    const { sessionId } = await $fetch<{ ok: boolean; sessionId: string }>(
      '/api/admin/team/claim-session',
      {
        method: 'POST'
      }
    )

    useCookie<string | null>('trove_admin_pwd_ok', {
      maxAge: 60 * 60 * 8,
      sameSite: 'lax'
    }).value = uid.value

    useCookie<string | null>('trove_admin_sid_client', {
      maxAge: 60 * 60 * 8,
      sameSite: 'lax'
    }).value = sessionId

    await navigateTo(redirectTarget.value, { replace: true })
  } catch (error) {
    errorMsg.value = error instanceof Error ? error.message : 'Password verification failed.'
  } finally {
    submitting.value = false
  }
}

async function handleCancelAndSignOut() {
  pwdVerified.value = null
  await supabase.auth.signOut({ scope: 'local' })
  await navigateTo('/admin/login', { replace: true })
}

useSeoMeta({
  title: () =>
    isNewStaffSetup.value ? 'Complete Staff Setup — Trove Admin' : 'Verify Admin Password — Trove'
})
</script>

<template>
  <UApp>
    <main
      class="relative flex min-h-dvh items-center justify-center bg-slate-950 bg-cover bg-center p-4"
      style="background-image: url('/store/bg-1.png')"
    >
      <div
        class="pointer-events-none absolute inset-0 bg-linear-to-br from-slate-950/85 via-slate-950/80 to-slate-900/85 backdrop-blur-[2px]"
      />

      <div
        class="relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-default bg-default shadow-2xl"
      >
        <!-- Dark Security Header Strip -->
        <div class="flex items-center justify-between bg-slate-950 px-6 py-4 text-white">
          <div class="flex items-center gap-2.5">
            <img src="/icons/dark-logo.png" alt="Trove" class="h-8 w-auto" />
            <UBadge
              color="warning"
              variant="subtle"
              size="xs"
              icon="i-mdi-shield-lock-outline"
              label="2FA SECURITY CHECK"
              class="font-extrabold tracking-wider"
            />
          </div>
          <DarkModeSwitch variant="ghost" color="neutral" size="md" />
        </div>

        <div class="space-y-5 p-6 sm:p-8">
          <div v-if="status === 'pending'" class="space-y-3">
            <USkeleton class="h-8 w-3/4 rounded-xl" />
            <USkeleton class="h-24 w-full rounded-2xl" />
          </div>

          <template v-else>
            <div>
              <h1 class="text-2xl font-extrabold tracking-tight text-highlighted">
                {{ isNewStaffSetup ? 'Complete Your Staff Profile' : 'Verify Your Admin Password' }}
              </h1>
              <p class="mt-1 text-xs leading-relaxed text-muted">
                {{
                  isNewStaffSetup
                    ? `Signed in as ${userEmail}. Confirm your display name and create a dedicated Admin password.`
                    : `Google sign-in confirmed for ${userEmail}. Enter your Admin password to unlock the Operations Portal.`
                }}
              </p>
            </div>

            <UAlert
              v-if="errorMsg"
              color="error"
              variant="solid"
              icon="i-mdi-shield-alert-outline"
              :description="errorMsg"
            />

            <UForm
              :schema="verifyPasswordSchema"
              :state="form"
              class="space-y-4"
              @submit="handleVerifyOrSetup"
            >
              <UFormField v-if="isNewStaffSetup" name="fullName" label="Display Name (Editable) *">
                <UInput
                  v-model="form.fullName"
                  size="xl"
                  icon="i-mdi-account-edit-outline"
                  placeholder="Your full name"
                  class="w-full"
                />
              </UFormField>

              <UFormField
                name="password"
                :label="isNewStaffSetup ? 'Create Admin Password *' : 'Admin Password *'"
                :hint="isNewStaffSetup ? 'Minimum 8 characters' : undefined"
              >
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

              <UFormField
                v-if="isNewStaffSetup"
                name="confirmPassword"
                label="Confirm Admin Password *"
              >
                <UInput
                  v-model="form.confirmPassword"
                  size="xl"
                  :type="showPassword ? 'text' : 'password'"
                  icon="i-mdi-lock-check-outline"
                  placeholder="••••••••"
                  class="w-full"
                />
              </UFormField>

              <UButton
                type="submit"
                block
                size="xl"
                color="primary"
                variant="solid"
                icon="i-mdi-shield-check-outline"
                :label="isNewStaffSetup ? 'Save & Enter Admin Portal' : 'Unlock Admin Portal'"
                class="min-h-12 rounded-2xl font-extrabold"
                :loading="submitting"
              />
            </UForm>

            <div class="flex items-center justify-between border-t border-default pt-4 text-xs">
              <NuxtLink to="/admin/forgot-password" class="font-bold text-primary hover:underline">
                Forgot password?
              </NuxtLink>

              <button
                type="button"
                class="font-semibold text-muted hover:text-error hover:underline"
                @click="handleCancelAndSignOut"
              >
                Sign out & switch account
              </button>
            </div>
          </template>
        </div>
      </div>
    </main>
  </UApp>
</template>
