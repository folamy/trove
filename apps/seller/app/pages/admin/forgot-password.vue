<script setup lang="ts">
definePageMeta({
  layout: false,
  middleware: ['reset-page-title']
})

const supabase = useSupabaseClient<Database>()

const form = reactive({
  email: ''
})

const sending = ref(false)
const sent = ref(false)
const errorMsg = ref('')

async function handleSendResetLink() {
  sending.value = true
  errorMsg.value = ''

  try {
    const redirectTo = `${globalThis.window.location.origin}/admin/reset-password`
    const { ok } = await $fetch<{ ok: boolean }>('/api/admin/team/forgot-password', {
      method: 'POST',
      body: { email: form.email.toLowerCase().trim() }
    })

    if (ok) {
      sent.value = true
      notify({
        message: 'Password reset link sent if the staff email is registered.',
        type: 'positive'
      })
    }
  } catch (error) {
    errorMsg.value = error instanceof Error ? error.message : 'Unable to send password reset email.'
  } finally {
    sending.value = false
  }
}

useSeoMeta({
  title: 'Reset Admin Password — Trove Operations'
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
            <UBadge color="primary" variant="subtle" size="xs" label="PASSWORD RECOVERY" />
          </div>
          <DarkModeSwitch variant="soft" color="neutral" />
        </div>

        <div>
          <h1 class="text-2xl font-extrabold tracking-tight text-highlighted">
            Forgot Admin Password
          </h1>
          <p class="mt-1 text-xs text-muted">
            Enter your authorized staff email and we will send a secure link to set a new password.
          </p>
        </div>

        <UAlert
          v-if="errorMsg"
          color="error"
          variant="solid"
          icon="i-mdi-alert-circle-outline"
          :description="errorMsg"
        />

        <div
          v-if="sent"
          class="space-y-4 rounded-2xl border border-success/40 bg-success/10 p-5 text-center"
        >
          <UIcon name="i-mdi-email-check-outline" class="mx-auto size-10 text-success" />
          <div class="space-y-1">
            <h2 class="text-base font-bold text-highlighted">Check Your Inbox</h2>
            <p class="text-xs text-muted">
              If <strong>{{ form.email.trim() }}</strong> is an active Trove staff account, a
              password reset link has been sent.
            </p>
          </div>

          <UButton
            to="/admin/login"
            block
            color="primary"
            variant="solid"
            label="Return to Admin Sign In"
            class="rounded-full font-bold"
          />
        </div>

        <UForm
          v-else
          :schema="adminForgotPasswordSchema"
          :state="form"
          class="space-y-4"
          @submit="handleSendResetLink"
        >
          <UFormField label="Authorized Staff Email *" name="email">
            <UInput
              v-model="form.email"
              type="email"
              icon="i-mdi-email-outline"
              placeholder="staff@trove.cv"
              class="w-full"
            />
          </UFormField>

          <UButton
            type="submit"
            block
            size="lg"
            color="primary"
            variant="solid"
            icon="i-mdi-email-fast-outline"
            label="Send Password Reset Link"
            class="rounded-full font-bold"
            :loading="sending"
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
