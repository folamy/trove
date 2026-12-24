<script setup lang="ts">
definePageMeta({
  layout: false,
  middleware: 'seller-auth'
})

const route = useRoute()
const userStore = useUserStore()
const { isLoading, isLoggedIn } = storeToRefs(userStore)
const { signInWithGoogle, signInWithEmail, signUpWithEmail } = userStore

const mode = ref<'signin' | 'signup'>(route.query.tab === 'signup' ? 'signup' : 'signin')
const showPassword = ref(false)
const rememberMe = ref(false)

watch(
  () => route.query.tab,
  tab => {
    if (tab === 'signup' || tab === 'signin') {
      mode.value = tab
    }
  }
)

const form = reactive({
  fullName: '',
  email: '',
  password: ''
})

const sellerAuthSchema = createSellerAuthSchema(() => mode.value)

const redirectTarget = computed(() =>
  typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/')
    ? route.query.redirect
    : '/store'
)

const benefits = [
  { icon: 'i-mdi-package-variant-closed', label: 'Manage products, rentals, and inventory' },
  { icon: 'i-mdi-trending-up', label: 'Grow your business and track sales' },
  { icon: 'i-mdi-shield-check-outline', label: 'Secure seller management' }
]

async function handleGoogleAuth() {
  await signInWithGoogle(redirectTarget.value)
}

async function handleEmailSubmit() {
  if (mode.value === 'signin') {
    await signInWithEmail(form.email.trim(), form.password)
    if (isLoggedIn.value) {
      await navigateTo(redirectTarget.value, { replace: true })
    }
  } else {
    await signUpWithEmail({
      fullName: form.fullName.trim(),
      email: form.email.trim(),
      password: form.password
    })

    if (isLoggedIn.value) {
      await navigateTo('/onboarding', { replace: true })
    }
  }
}
</script>
<template>
  <UApp>
    <PwaInstallBanner app-name="Trove e-Seller" />
    <div class="min-h-dvh bg-default text-default">
      <div class="grid min-h-dvh grid-cols-1 lg:grid-cols-12">
        <!-- Left Branding Panel -->
        <section
          class="relative order-last flex flex-col justify-between gap-8 bg-cover bg-center p-6 sm:p-10 lg:order-first lg:col-span-6 lg:p-14"
          style="background-image: url('/store/bg-1.png')"
        >
          <div class="pointer-events-none absolute inset-0 bg-default/85 backdrop-blur-[2px]" />

          <div class="relative z-10 flex h-full flex-col justify-between gap-8">
            <NuxtLink to="/" class="hidden items-center self-start lg:inline-flex">
              <img src="/icons/light-logo.png" alt="Trove Logo" class="h-11 w-auto dark:hidden" />
              <img
                src="/icons/dark-logo.png"
                alt="Trove Logo"
                class="hidden h-11 w-auto dark:block"
              />
            </NuxtLink>

            <div class="mx-auto w-full max-w-lg space-y-5">
              <UBadge
                color="primary"
                variant="solid"
                label="SELL ON TROVE"
                class="px-3 py-1 font-bold"
              />

              <h1
                class="text-4xl font-extrabold tracking-tight text-highlighted sm:text-5xl sm:leading-tight"
              >
                Your business.
                <span class="block text-primary">Your marketplace.</span>
              </h1>

              <p class="text-base leading-relaxed text-muted">
                Reach more customers, manage your store, and grow your business with Trove.
              </p>

              <div class="space-y-2.5 pt-1">
                <div
                  v-for="item in benefits"
                  :key="item.label"
                  class="flex items-center gap-2.5 text-sm font-bold text-highlighted"
                >
                  <UIcon name="i-mdi-check-circle" class="size-5 shrink-0 text-primary" />
                  <span>{{ item.label }}</span>
                </div>
              </div>

              <div
                class="mt-4 flex items-center gap-4 rounded-2xl bg-primary p-4 text-white shadow-md"
              >
                <img
                  src="/store/trove-bag.png"
                  alt="Trove Store"
                  class="size-20 shrink-0 rounded-xl bg-white/15 object-contain p-1.5"
                />
                <div>
                  <div class="text-base font-bold">Your store. Your success.</div>
                  <div class="mt-0.5 text-xs text-white/90">
                    Everything you need to sell and rent on Trove.
                  </div>
                </div>
              </div>
            </div>

            <div class="text-xs text-muted">
              © {{ new Date().getFullYear() }} Trove. All rights reserved.
            </div>
          </div>
        </section>
        <!-- Right Auth Form Panel -->
        <section
          class="order-first flex flex-col justify-between gap-6 bg-default p-5 sm:p-8 lg:order-last lg:col-span-6 lg:p-12"
        >
          <!-- Top Bar -->
          <header class="flex w-full items-center justify-between">
            <NuxtLink to="/" class="inline-flex items-center lg:invisible">
              <img src="/icons/light-logo.png" alt="Trove Logo" class="h-9 w-auto dark:hidden" />
              <img
                src="/icons/dark-logo.png"
                alt="Trove Logo"
                class="hidden h-9 w-auto dark:block"
              />
            </NuxtLink>

            <div class="flex items-center gap-2">
              <UBadge
                color="primary"
                variant="outline"
                label="Seller Center"
                class="px-3 py-1 font-bold"
              />
              <DarkModeSwitch
                variant="ghost"
                color="neutral"
                :ui="{
                  content: 'min-w-fit ring-0',
                  item: 'cursor-pointer',
                  base: 'size-9 p-0 flex items-center justify-center rounded-full cursor-pointer',
                  leading: 'static inset-auto p-0 flex items-center justify-center',
                  trailing: 'hidden',
                  value: 'hidden'
                }"
              />
            </div>
          </header>

          <!-- Centered Auth Card -->
          <div class="mx-auto w-full max-w-md space-y-5">
            <div>
              <h2 class="text-2xl font-extrabold text-highlighted">
                {{ mode === 'signin' ? 'Welcome back!' : 'Create a seller account' }}
              </h2>
              <p class="mt-1 text-xs text-muted">
                {{
                  mode === 'signin'
                    ? 'Manage products, rentals, inventory, and customer orders'
                    : 'Start selling and listing rentals on Trove'
                }}
              </p>
            </div>

            <!-- Sign In / Create Account Switcher -->
            <div class="grid grid-cols-2 rounded-xl border border-default bg-elevated/40 p-1">
              <UButton
                block
                size="md"
                :color="mode === 'signin' ? 'primary' : 'neutral'"
                :variant="mode === 'signin' ? 'solid' : 'ghost'"
                label="Sign In"
                class="rounded-lg font-semibold"
                @click="mode = 'signin'"
              />
              <UButton
                block
                size="md"
                :color="mode === 'signup' ? 'primary' : 'neutral'"
                :variant="mode === 'signup' ? 'solid' : 'ghost'"
                label="Create Account"
                class="rounded-lg font-semibold"
                @click="mode = 'signup'"
              />
            </div>

            <!-- Google OAuth Button -->
            <UButton
              block
              size="xl"
              color="neutral"
              variant="outline"
              icon="i-simple-icons-google"
              label="Continue with Google"
              class="rounded-full font-semibold"
              :loading="isLoading"
              @click="handleGoogleAuth"
            />

            <div class="flex items-center gap-3">
              <USeparator class="flex-1" />
              <span class="text-xs text-muted">or with email</span>
              <USeparator class="flex-1" />
            </div>

            <!-- Email & Password Form -->
            <UForm
              :schema="sellerAuthSchema"
              :state="form"
              class="space-y-3.5"
              @submit="handleEmailSubmit"
            >
              <UFormField v-if="mode === 'signup'" label="Full Name *" name="fullName">
                <UInput
                  v-model="form.fullName"
                  icon="i-mdi-account-outline"
                  placeholder="Enter your full name"
                  autocomplete="name"
                  size="xl"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Email Address *" name="email">
                <UInput
                  v-model="form.email"
                  type="email"
                  icon="i-mdi-email-outline"
                  placeholder="you@store.com"
                  autocomplete="email"
                  size="xl"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Password *" name="password" hint="Minimum 6 characters">
                <UInput
                  v-model="form.password"
                  :type="showPassword ? 'text' : 'password'"
                  icon="i-mdi-lock-outline"
                  placeholder="••••••••"
                  :autocomplete="mode === 'signin' ? 'current-password' : 'new-password'"
                  size="xl"
                  class="w-full"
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
                      @click="showPassword = !showPassword"
                    />
                  </template>
                </UInput>
              </UFormField>

              <div v-if="mode === 'signin'" class="flex items-center justify-between text-xs">
                <UCheckbox v-model="rememberMe" color="primary" label="Remember me" />
                <NuxtLink to="/" class="font-bold text-primary hover:underline">
                  Forgot password?
                </NuxtLink>
              </div>

              <UButton
                type="submit"
                block
                size="lg"
                color="primary"
                variant="solid"
                :label="mode === 'signin' ? 'Sign In' : 'Create Seller Account'"
                class="rounded-full font-bold"
                :loading="isLoading"
                :disabled="isLoading"
              />
            </UForm>

            <div class="flex items-center justify-center gap-1.5 text-xs text-muted">
              <UIcon name="i-mdi-shield-check-outline" class="size-4 text-primary" />
              <span>Secure seller access</span>
            </div>
          </div>

          <!-- Footer -->
          <footer class="flex flex-wrap items-center justify-between gap-4 text-xs text-muted">
            <span>© {{ new Date().getFullYear() }} Trove</span>
            <div class="flex items-center gap-4">
              <NuxtLink to="/" class="hover:text-primary">Privacy</NuxtLink>
              <NuxtLink to="/" class="hover:text-primary">Terms</NuxtLink>
              <NuxtLink to="/" class="hover:text-primary">Support</NuxtLink>
            </div>
          </footer>
        </section>
      </div>
    </div>
  </UApp>
</template>
