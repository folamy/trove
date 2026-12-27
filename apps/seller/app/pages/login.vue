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
  {
    icon: 'i-mdi-shopping-outline',
    title: 'Retail Storefront',
    caption: 'List products with variants, discounts & 6-digit PIN escrow'
  },
  {
    icon: 'i-mdi-silverware-fork-knife',
    title: 'Trove Kitchen & Catering',
    caption: 'Manage live prep orders, swallow/protein add-ons & rider dispatch'
  },
  {
    icon: 'i-mdi-car-key',
    title: 'Fleet & Property Rentals',
    caption: 'Automate bookings, security deposits & extension approvals'
  }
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
        <!-- Left Dark Executive Showcase Panel -->
        <section
          class="relative order-last flex flex-col justify-between gap-8 bg-slate-950 bg-cover bg-center p-6 text-white sm:p-10 lg:order-first lg:col-span-6 lg:p-14"
          style="background-image: url('/store/bg-1.png')"
        >
          <div
            class="pointer-events-none absolute inset-0 bg-linear-to-br from-slate-950/92 via-slate-950/88 to-slate-900/92 backdrop-blur-[2px]"
          />

          <div class="relative z-10 flex h-full flex-col justify-between gap-8">
            <NuxtLink to="/" class="hidden items-center self-start lg:inline-flex">
              <img src="/icons/dark-logo.png" alt="Trove Logo" class="h-11 w-auto" />
            </NuxtLink>

            <div class="mx-auto w-full max-w-lg space-y-6">
              <UBadge
                color="primary"
                variant="solid"
                size="md"
                label="MERCHANT • KITCHEN • FLEET PORTAL"
                class="rounded-full px-3.5 py-1 text-xs font-extrabold tracking-wider"
              />

              <h1
                class="font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl sm:leading-tight"
              >
                One workspace.
                <span class="mt-1 block text-primary">Three ways to grow.</span>
              </h1>

              <p class="text-sm leading-relaxed text-slate-300 sm:text-base">
                Sell retail goods, run a cloud kitchen or catering brand, and manage rental fleets
                from one unified Trove dashboard.
              </p>

              <div class="space-y-3 pt-1">
                <div
                  v-for="item in benefits"
                  :key="item.title"
                  class="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/5 p-3.5"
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

              <div
                class="flex items-center gap-4 rounded-3xl border border-primary/30 bg-primary/15 p-4 shadow-lg"
              >
                <img
                  src="/store/trove-bag.png"
                  alt="Trove Store"
                  class="size-18 shrink-0 rounded-2xl bg-white/10 object-contain p-1.5"
                />
                <div>
                  <div class="text-sm font-extrabold text-white">Fast Bank Settlements</div>
                  <div class="mt-0.5 text-xs text-slate-300">
                    PIN-verified escrow unlocks payouts straight to your Nigerian bank account.
                  </div>
                </div>
              </div>
            </div>

            <div class="text-xs text-slate-400">
              © {{ new Date().getFullYear() }} Trove Ecosystem. All rights reserved.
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
                variant="subtle"
                size="md"
                label="Seller Center"
                class="rounded-full px-3.5 py-1 font-extrabold"
              />
              <DarkModeSwitch variant="ghost" color="neutral" size="md" />
            </div>
          </header>

          <!-- Centered Auth Card -->
          <div class="mx-auto w-full max-w-md space-y-5">
            <div>
              <h2 class="text-2xl font-extrabold text-highlighted sm:text-3xl">
                {{ mode === 'signin' ? 'Welcome back!' : 'Open your merchant account' }}
              </h2>
              <p class="mt-1 text-xs text-muted sm:text-sm">
                {{
                  mode === 'signin'
                    ? 'Sign in to manage orders, live kitchen prep, rentals & payouts'
                    : 'Create your free account and launch your storefront in 2 minutes'
                }}
              </p>
            </div>

            <!-- Sign In / Create Account Switcher -->
            <div
              class="grid grid-cols-2 gap-1 rounded-2xl border border-default bg-elevated/50 p-1"
            >
              <UButton
                block
                size="lg"
                :color="mode === 'signin' ? 'primary' : 'neutral'"
                :variant="mode === 'signin' ? 'solid' : 'ghost'"
                label="Sign In"
                class="min-h-11 rounded-xl font-extrabold"
                @click="mode = 'signin'"
              />
              <UButton
                block
                size="lg"
                :color="mode === 'signup' ? 'primary' : 'neutral'"
                :variant="mode === 'signup' ? 'solid' : 'ghost'"
                label="Create Account"
                class="min-h-11 rounded-xl font-extrabold"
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
              class="min-h-12 rounded-2xl font-bold"
              :loading="isLoading"
              @click="handleGoogleAuth"
            />

            <div class="flex items-center gap-3">
              <USeparator class="flex-1" />
              <span class="text-xs font-medium text-muted">or continue with email</span>
              <USeparator class="flex-1" />
            </div>
            <!-- Email & Password Form -->
            <UForm
              :schema="sellerAuthSchema"
              :state="form"
              class="space-y-4"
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

              <div v-if="mode === 'signin'" class="flex items-center justify-between text-xs">
                <UCheckbox v-model="rememberMe" color="primary" label="Remember me" />
                <NuxtLink to="/" class="font-bold text-primary hover:underline">
                  Forgot password?
                </NuxtLink>
              </div>

              <UButton
                type="submit"
                block
                size="xl"
                color="primary"
                variant="solid"
                :label="mode === 'signin' ? 'Sign In to Workspace' : 'Create Merchant Account'"
                class="min-h-12 rounded-2xl font-extrabold"
                :loading="isLoading"
                :disabled="isLoading"
              />
            </UForm>

            <div class="flex items-center justify-center gap-1.5 text-xs text-muted">
              <UIcon name="i-mdi-shield-check-outline" class="size-4 text-primary" />
              <span>256-bit encrypted merchant authentication</span>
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
