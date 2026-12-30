<script setup lang="ts">
import { Browser } from '@capacitor/browser'

definePageMeta({
  layout: false,
  middleware: [
    to => {
      const user = useSupabaseUser()
      if (user.value) {
        const target =
          typeof to.query.redirect === 'string' && to.query.redirect.startsWith('/')
            ? to.query.redirect
            : '/users/profile'
        return navigateTo(target, { replace: true })
      }
    },
    'reset-page-title'
  ]
})

const { pageTitle, setPageTitle } = usePageTitle()
const user = useSupabaseUser()
const userStore = useUserStore()
const { isLoading } = storeToRefs(userStore)
const { signInWithGoogle } = userStore
const route = useRoute()

const supabase = useSupabaseClient()
const { isNative, triggerHaptic } = useNativeBridge()
const isNativeGoogleLoading = ref(false)

const redirectTarget = computed(() =>
  typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/')
    ? route.query.redirect
    : '/users/profile'
)

const serviceLinks = [
  {
    to: '/retail',
    icon: 'i-mdi-shopping-outline',
    iconBg: 'bg-primary/10 text-primary',
    title: 'Retail Shop',
    caption: 'Verified stores & escrow'
  },
  {
    to: '/kitchen',
    icon: 'i-mdi-silverware-fork-knife',
    iconBg: 'bg-warning/15 text-warning',
    title: 'Kitchen',
    caption: 'Hot meals & catering'
  },
  {
    to: '/rentals',
    icon: 'i-mdi-car-key',
    iconBg: 'bg-accent/15 text-accent',
    title: 'Rentals',
    caption: 'Cars, stays & gear'
  },
  {
    to: '/jobs',
    icon: 'i-mdi-briefcase-outline',
    iconBg: 'bg-secondary/10 text-secondary',
    title: 'Job Board',
    caption: 'Open roles & gigs'
  }
]

watch(
  user,
  async currentUser => {
    if (currentUser) {
      await navigateTo(redirectTarget.value, { replace: true })
    }
  },
  { immediate: true }
)

setPageTitle({
  title: 'Sign In',
  caption: 'Sign in to your Trove account'
})

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

async function handleContinueWithGoogle() {
  if (!isNative.value) {
    await signInWithGoogle(redirectTarget.value)
    return
  }

  isNativeGoogleLoading.value = true
  try {
    await triggerHaptic('light')
    sessionStorage.setItem('trove_buyer_oauth_redirect', redirectTarget.value)

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: 'ng.trove.buyer://auth/callback',
        skipBrowserRedirect: true
      }
    })
    if (error) {
      throw error
    }
    if (data?.url) {
      await Browser.open({ url: data.url })
    }
  } catch (error) {
    isNativeGoogleLoading.value = false
    notify({
      message: error instanceof Error ? error.message : 'Could not launch Google sign-in',
      type: 'negative'
    })
  }
}
</script>
<template>
  <UApp>
    <main class="flex min-h-dvh items-center justify-center bg-default p-3 sm:p-6">
      <div
        class="grid w-full max-w-6xl grid-cols-1 overflow-hidden rounded-3xl border border-default bg-default shadow-xl lg:grid-cols-12"
      >
        <!-- Story Panel (Left on desktop, 2nd on mobile) -->
        <section
          class="order-last flex flex-col justify-between gap-6 bg-linear-to-br from-primary/10 via-elevated/60 to-secondary/10 p-6 sm:p-9 lg:order-first lg:col-span-7"
        >
          <header class="hidden items-center justify-between lg:flex">
            <NuxtLink to="/" class="inline-flex items-center">
              <img src="/icons/light-logo.png" alt="Trove" class="h-10 w-auto dark:hidden" />
              <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-10 w-auto dark:block" />
            </NuxtLink>
            <DarkModeSwitch variant="soft" color="neutral" />
          </header>

          <div class="max-w-xl space-y-2.5">
            <UBadge
              color="primary"
              variant="subtle"
              size="md"
              class="rounded-full px-3.5 text-xs font-extrabold tracking-widest uppercase"
            >
              One account. Four ecosystems.
            </UBadge>
            <h1
              class="font-display text-3xl font-extrabold tracking-tight text-highlighted sm:text-4xl"
            >
              More than shopping.<br />
              <span class="text-primary">A complete lifestyle platform.</span>
            </h1>
            <p class="max-w-md text-sm leading-relaxed text-muted">
              Shop verified stores, order hot meals, rent vehicles & stays, and apply for your next
              role across Nigeria — all in one place.
            </p>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <NuxtLink
              v-for="item in serviceLinks"
              :key="item.to"
              :to="item.to"
              class="group flex items-center gap-3 rounded-2xl border border-default bg-default/90 p-3.5 shadow-2xs transition hover:-translate-y-0.5 hover:border-primary/50"
            >
              <span
                class="grid size-10 shrink-0 place-items-center rounded-xl"
                :class="item.iconBg"
              >
                <UIcon :name="item.icon" class="size-5" />
              </span>
              <div class="min-w-0 flex-1">
                <div class="truncate text-xs font-extrabold text-highlighted sm:text-sm">
                  {{ item.title }}
                </div>
                <div class="truncate text-[11px] text-muted">{{ item.caption }}</div>
              </div>
              <UIcon
                name="i-mdi-arrow-right"
                class="hidden size-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-primary sm:block"
              />
            </NuxtLink>
          </div>

          <div class="flex justify-center">
            <img
              src="/assets/trove-marketplace-hero.png"
              alt="Explore products, hot meals, rentals and career opportunities on Trove"
              class="max-h-52 w-full object-contain object-bottom mix-blend-multiply dark:mix-blend-normal"
            />
          </div>

          <footer
            class="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs font-semibold text-muted"
          >
            <span class="inline-flex items-center gap-1.5">
              <UIcon name="i-mdi-shield-lock-outline" class="size-4 text-primary" />
              6-Digit PIN Escrow Protection
            </span>
            <span class="inline-flex items-center gap-1.5">
              <UIcon name="i-mdi-check-decagram" class="size-4 text-primary" />
              Verified Merchants & Hosts
            </span>
          </footer>
        </section>

        <!-- Login Panel (1st on mobile, Right on desktop) -->
        <section
          class="order-first flex min-h-[85dvh] flex-col justify-between p-6 sm:p-9 lg:order-last lg:col-span-5 lg:min-h-0"
        >
          <header class="flex items-center justify-between lg:hidden">
            <NuxtLink to="/" class="inline-flex items-center">
              <img src="/icons/light-logo.png" alt="Trove" class="h-9 w-auto dark:hidden" />
              <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-9 w-auto dark:block" />
            </NuxtLink>
            <DarkModeSwitch variant="soft" color="neutral" />
          </header>

          <div class="mx-auto my-auto w-full max-w-sm py-8 text-center">
            <div
              class="mx-auto mb-5 flex size-16 items-center justify-center rounded-3xl bg-primary/10"
            >
              <img
                src="/assets/trove-mark-transparent.png"
                alt="Trove"
                class="size-11 object-contain"
              />
            </div>

            <p class="mb-1 text-[11px] font-extrabold tracking-widest text-primary uppercase">
              Your next discovery starts here
            </p>
            <h2 class="text-3xl font-extrabold tracking-tight text-highlighted">
              Welcome to Trove
            </h2>
            <p class="mt-1.5 mb-7 text-sm text-muted">
              Sign in with Google to access your orders, bag, and saved items.
            </p>

            <UButton
              block
              size="xl"
              color="primary"
              variant="outline"
              icon="i-logos-google-icon"
              label="Continue with Google"
              class="min-h-13 rounded-full font-extrabold shadow-2xs"
              :loading="isLoading || isNativeGoogleLoading"
              @click="handleContinueWithGoogle"
            />

            <div
              class="mt-6 flex items-center justify-center gap-1.5 text-xs font-medium text-muted"
            >
              <UIcon name="i-mdi-lock-outline" class="size-4 text-primary" />
              <span>Protected with instant OAuth sign-in</span>
            </div>

            <p class="mx-auto mt-3 max-w-xs text-xs leading-relaxed text-dimmed">
              By continuing, you agree to Trove’s
              <NuxtLink to="/" class="font-semibold text-primary hover:underline">
                Terms of Service
              </NuxtLink>
              and
              <NuxtLink to="/" class="font-semibold text-primary hover:underline">
                Privacy Policy </NuxtLink
              >.
            </p>
          </div>

          <footer class="flex flex-col items-center gap-2 pt-2 text-xs text-muted">
            <nav
              aria-label="Footer navigation"
              class="flex flex-wrap justify-center gap-4 font-medium"
            >
              <NuxtLink to="/" class="hover:text-highlighted">Home</NuxtLink>
              <NuxtLink to="/retail" class="hover:text-highlighted">Retail</NuxtLink>
              <NuxtLink to="/kitchen" class="hover:text-highlighted">Kitchen</NuxtLink>
              <NuxtLink to="/rentals" class="hover:text-highlighted">Rentals</NuxtLink>
            </nav>
            <small class="text-dimmed"
              >© {{ new Date().getFullYear() }} Trove. All rights reserved.</small
            >
          </footer>
        </section>
      </div>
    </main>
  </UApp>
</template>
