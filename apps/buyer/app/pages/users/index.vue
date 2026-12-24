<script setup lang="ts">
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

const redirectTarget = computed(() =>
  typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/')
    ? route.query.redirect
    : '/users/profile'
)

const serviceLinks = [
  {
    to: '/shop',
    icon: '/assets/trove-shop-icon.png',
    title: 'Shop products',
    caption: 'Great finds'
  },
  {
    to: '/rentals',
    icon: '/assets/trove-rent-icon.png',
    title: 'Rent services',
    caption: 'Cars & homes'
  },
  {
    to: '/jobs',
    icon: '/assets/trove-jobs-icon.png',
    title: 'Find jobs',
    caption: 'Open roles'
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
  title: 'Log in',
  caption: 'Log in to your dashboard'
})

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})
</script>

<template>
  <UApp>
    <main class="flex min-h-dvh items-center justify-center bg-default p-2 sm:p-4">
      <div
        class="grid w-full max-w-6xl grid-cols-1 overflow-hidden rounded-3xl border border-default bg-default shadow-xl lg:grid-cols-12"
      >
        <!-- Story Panel (2nd on mobile/tablet, Left on desktop) -->
        <section
          class="order-last flex flex-col justify-between gap-4 bg-linear-to-br from-orange-50 via-orange-100/70 to-orange-200/80 p-5 sm:p-8 lg:order-first lg:col-span-7 dark:from-stone-900 dark:via-orange-950/50 dark:to-orange-900/40"
        >
          <header class="hidden items-center justify-between lg:flex">
            <NuxtLink to="/" class="inline-flex items-center">
              <img src="/icons/light-logo.png" alt="Trove" class="h-9 w-auto dark:hidden" />
              <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-9 w-auto dark:block" />
            </NuxtLink>
            <DarkModeSwitch variant="soft" color="neutral" />
          </header>

          <div class="max-w-xl space-y-2">
            <UBadge
              color="primary"
              variant="outline"
              class="text-xs font-extrabold tracking-widest text-primary uppercase"
            >
              One platform. More possibilities.
            </UBadge>
            <h1 class="text-3xl font-extrabold tracking-tight text-highlighted sm:text-4xl">
              More than shopping.<br />
              <span class="text-primary">A complete lifestyle platform.</span>
            </h1>
            <p class="max-w-md text-sm leading-relaxed text-muted">
              Shop what you love, rent what you need, and discover your next opportunity — all in
              one place.
            </p>
          </div>

          <div class="grid grid-cols-3 gap-2">
            <NuxtLink
              v-for="item in serviceLinks"
              :key="item.to"
              :to="item.to"
              class="flex items-center gap-2 rounded-xl border border-primary/15 bg-white/80 p-2.5 transition hover:border-primary/40 hover:bg-white dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
            >
              <img :src="item.icon" alt="" class="size-6 shrink-0 object-contain" />
              <div class="min-w-0 flex-1">
                <div class="truncate text-xs font-bold text-highlighted">{{ item.title }}</div>
                <div class="hidden truncate text-[11px] text-muted sm:block">{{
                  item.caption
                }}</div>
              </div>
              <UIcon
                name="i-mdi-arrow-right"
                class="hidden size-4 shrink-0 text-primary sm:block"
              />
            </NuxtLink>
          </div>

          <div class="flex justify-center">
            <img
              src="/assets/trove-marketplace-hero.png"
              alt="A shopper exploring products, rental homes and career opportunities"
              class="max-h-56 w-full object-contain object-bottom mix-blend-multiply dark:mix-blend-normal"
            />
          </div>

          <footer class="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted">
            <span class="inline-flex items-center gap-1.5">
              <UIcon name="i-mdi-shield-check-outline" class="size-4 text-primary" />
              A marketplace for everyday life
            </span>
            <span class="inline-flex items-center gap-1.5">
              <UIcon name="i-mdi-lightning-bolt-outline" class="size-4 text-primary" />
              Discover more with Trove
            </span>
          </footer>
        </section>

        <!-- Login Panel (1st on mobile/tablet at 85dvh, Right on desktop) -->
        <section
          class="order-first flex min-h-[95dvh] flex-col justify-between p-5 sm:p-8 lg:order-last lg:col-span-5 lg:min-h-0"
        >
          <header class="flex items-center justify-between lg:hidden">
            <NuxtLink to="/" class="inline-flex items-center">
              <img src="/icons/light-logo.png" alt="Trove" class="h-9 w-auto dark:hidden" />
              <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-9 w-auto dark:block" />
            </NuxtLink>
            <DarkModeSwitch variant="soft" color="neutral" />
          </header>

          <div class="mx-auto my-auto w-full max-w-sm py-6 text-center">
            <div
              class="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-primary/10"
            >
              <img src="/assets/trove-mark-transparent.png" alt="" class="size-11 object-contain" />
            </div>

            <p class="mb-1 text-[11px] font-extrabold tracking-widest text-primary uppercase">
              Your next discovery starts here
            </p>
            <h2 class="text-3xl font-extrabold tracking-tight text-highlighted">
              Welcome to Trove
            </h2>
            <p class="mt-1.5 mb-6 text-sm text-muted">
              Sign in with Google to continue exploring.
            </p>

            <UButton
              block
              size="xl"
              color="primary"
              variant="outline"
              icon="i-logos-google-icon"
              label="Continue with Google"
              class="rounded-full font-semibold"
              :loading="isLoading"
              @click="signInWithGoogle(redirectTarget)"
            />

            <div class="mt-5 flex items-center justify-center gap-1.5 text-xs text-muted">
              <UIcon name="i-mdi-lock-outline" class="size-4 text-primary" />
              <span>Your account is protected with secure sign-in.</span>
            </div>

            <p class="mx-auto mt-3 max-w-xs text-xs leading-relaxed text-dimmed">
              By continuing, you agree to Trove’s
              <NuxtLink to="/" class="font-medium text-primary hover:underline">
                Terms of Service
              </NuxtLink>
              and
              <NuxtLink to="/" class="font-medium text-primary hover:underline">
                Privacy Policy </NuxtLink
              >.
            </p>
          </div>

          <footer class="flex flex-col items-center gap-1.5 pt-2 text-xs text-muted">
            <nav aria-label="Footer navigation" class="flex flex-wrap justify-center gap-4">
              <NuxtLink to="/" class="hover:text-highlighted">About</NuxtLink>
              <NuxtLink to="/" class="hover:text-highlighted">Support</NuxtLink>
              <NuxtLink to="/" class="hover:text-highlighted">Privacy</NuxtLink>
              <NuxtLink to="/" class="hover:text-highlighted">Terms</NuxtLink>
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
