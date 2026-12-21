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
    <main class="flex min-h-dvh items-center justify-center bg-muted/30 p-4">
      <div
        class="w-full max-w-md space-y-5 rounded-3xl border border-default bg-default p-6 shadow-xl sm:p-8"
      >
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <img src="/icons/light-logo.png" alt="Trove" class="h-8 w-auto dark:hidden" />
            <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-8 w-auto dark:block" />
            <UBadge color="primary" variant="subtle" size="xs" label="SECURITY UPDATE" />
          </div>
          <DarkModeSwitch variant="soft" color="neutral" />
        </div>

        <div>
          <h1 class="text-2xl font-extrabold tracking-tight text-highlighted">
            Set New Admin Password
          </h1>
          <p class="mt-1 text-xs text-muted">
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

          <UFormField label="Confirm New Password *" name="confirmPassword">
            <UInput
              v-model="form.confirmPassword"
              :type="showPassword ? 'text' : 'password'"
              icon="i-mdi-lock-check-outline"
              placeholder="••••••••"
              class="w-full"
            />
          </UFormField>

          <UButton
            type="submit"
            block
            size="lg"
            color="primary"
            variant="solid"
            icon="i-mdi-shield-check-outline"
            label="Save Password & Enter Portal"
            class="rounded-full font-bold"
            :loading="saving"
          />

          <div class="pt-1 text-center">
            <NuxtLink
              to="/admin/login"
              class="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-primary"
            >
              <UIcon name="i-mdi-arrow-left" class="size-3.5" />
              <span>Back to Admin Sign In</span>
            </NuxtLink>
          </div>
        </UForm>
      </div>
    </main>
  </UApp>
</template>
