<script setup lang="ts">
definePageMeta({
  layout: false,
  middleware: ['reset-page-title']
})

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
              icon="i-mdi-key-variant"
              label="PASSWORD RECOVERY"
              class="font-extrabold tracking-wider"
            />
          </div>
          <DarkModeSwitch variant="ghost" color="neutral" size="md" />
        </div>

        <div class="space-y-5 p-6 sm:p-8">
          <div>
            <h1 class="text-2xl font-extrabold tracking-tight text-highlighted">
              Forgot Admin Password
            </h1>
            <p class="mt-1 text-xs leading-relaxed text-muted">
              Enter your authorized staff email and we will send a secure link to set a new
              password.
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
            <span
              class="mx-auto grid size-12 place-items-center rounded-2xl bg-success/15 text-success"
            >
              <UIcon name="i-mdi-email-check-outline" class="size-7" />
            </span>
            <div class="space-y-1">
              <h2 class="text-base font-extrabold text-highlighted">Check Your Inbox</h2>
              <p class="text-xs leading-relaxed text-muted">
                If <strong class="text-highlighted">{{ form.email.trim() }}</strong> is an active
                Trove staff account, a password reset link has been sent.
              </p>
            </div>

            <UButton
              to="/admin/login"
              block
              size="lg"
              color="primary"
              variant="solid"
              label="Return to Admin Sign In"
              class="min-h-12 rounded-2xl font-extrabold"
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
                size="xl"
                type="email"
                icon="i-mdi-email-outline"
                placeholder="staff@trove.cv"
                class="w-full"
              />
            </UFormField>

            <UButton
              type="submit"
              block
              size="xl"
              color="primary"
              variant="solid"
              icon="i-mdi-email-fast-outline"
              label="Send Password Reset Link"
              class="min-h-12 rounded-2xl font-extrabold"
              :loading="sending"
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
