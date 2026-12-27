<script setup lang="ts">
definePageMeta({
  layout: false,
  middleware: [
    to => {
      const token = typeof to.query.token === 'string' ? to.query.token.trim() : ''
      if (!token) {
        return navigateTo('/admin/forgot-password', { replace: true })
      }
    },
    'reset-page-title'
  ]
})

const route = useRoute()
const token = computed(() =>
  typeof route.query.token === 'string' ? route.query.token.trim() : ''
)

const form = reactive({
  newPassword: '',
  confirmPassword: ''
})

const showPassword = ref(false)
const saving = ref(false)
const errorMsg = ref('')

async function handleUpdatePassword() {
  errorMsg.value = ''

  if (!token.value) {
    await navigateTo('/admin/forgot-password', { replace: true })
    return
  }

  saving.value = true
  try {
    await $fetch('/api/admin/team/reset-password', {
      method: 'POST',
      body: {
        token: token.value,
        newPassword: form.newPassword,
        confirmPassword: form.confirmPassword
      }
    })

    useCookie('trove_admin_pwd_ok').value = null
    useCookie('trove_admin_sid_client').value = null
    notify({ message: 'Admin password updated! Sign in with your new password.', type: 'positive' })
    await navigateTo('/admin/login', { replace: true })
  } catch (error: unknown) {
    const errObj = error as {
      data?: { statusMessage?: string; message?: string }
      statusMessage?: string
      message?: string
    }
    errorMsg.value =
      errObj?.data?.statusMessage ||
      errObj?.data?.message ||
      errObj?.statusMessage ||
      errObj?.message ||
      'Could not update Admin password.'
  } finally {
    saving.value = false
  }
}

useSeoMeta({
  title: 'Set New Admin Password — Trove Operations'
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
              color="primary"
              variant="subtle"
              size="xs"
              icon="i-mdi-shield-lock-outline"
              label="SECURITY UPDATE"
              class="font-extrabold tracking-wider"
            />
          </div>
          <DarkModeSwitch variant="ghost" color="neutral" size="md" />
        </div>

        <div class="space-y-5 p-6 sm:p-8">
          <div>
            <h1 class="text-2xl font-extrabold tracking-tight text-highlighted">
              Set New Admin Password
            </h1>
            <p class="mt-1 text-xs leading-relaxed text-muted">
              Choose a strong password (minimum 8 characters) to secure your Trove Admin account.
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
            :schema="adminResetPasswordSchema"
            :state="form"
            class="space-y-4"
            @submit="handleUpdatePassword"
          >
            <UFormField label="New Admin Password *" name="newPassword" hint="Minimum 8 characters">
              <UInput
                v-model="form.newPassword"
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

            <UFormField label="Confirm New Password *" name="confirmPassword">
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
              label="Save Password & Enter Portal"
              class="min-h-12 rounded-2xl font-extrabold"
              :loading="saving"
            />

            <div class="border-t border-default pt-4 text-center">
              <NuxtLink
                to="/admin/login"
                class="inline-flex items-center gap-1.5 text-xs font-bold text-muted hover:text-primary"
              >
                <UIcon name="i-mdi-arrow-left" class="size-4" />
                <span>Back to Admin Sign In</span>
              </NuxtLink>
            </div>
          </UForm>
        </div>
      </div>
    </main>
  </UApp>
</template>
