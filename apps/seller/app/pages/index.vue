<script setup lang="ts">
definePageMeta({
  layout: false
})

useSeoMeta({
  title: 'Sell on Trove — Launch & Grow Your Online Store',
  description:
    'Your products deserve to be seen. Trove gives you the tools to showcase your products, manage your business and reach more customers.'
})

const user = useSupabaseUser()
const route = useRoute()

const mobileDrawerOpen = ref(false)
const activeSection = ref<string>(route.hash || '#why-trove')

const LOGIN_ROUTE = '/login'
const REGISTER_ROUTE = '/login?tab=signup'

watch(
  () => route.hash,
  hash => {
    if (hash) {
      activeSection.value = hash
    }
  }
)

watchEffect(() => {
  if (user.value) {
    navigateTo('/store')
  }
})

const features = [
  {
    icon: 'i-mdi-package-variant-closed',
    title: 'Manage your products',
    description:
      'Add, edit and organise your products with an easy-to-use inventory management system.',
    badgeBg: 'bg-primary text-white'
  },
  {
    icon: 'i-mdi-shopping-outline',
    title: 'Manage every order',
    description: 'Keep track of incoming orders, fulfilment and deliveries from one central place.',
    badgeBg: 'bg-cyan-600 text-white'
  },
  {
    icon: 'i-mdi-chart-areaspline',
    title: 'Understand your growth',
    description: 'Monitor your sales, revenue and business performance with useful insights.',
    badgeBg: 'bg-indigo-600 text-white'
  },
  {
    icon: 'i-mdi-account-group-outline',
    title: 'Know your customers',
    description: 'Build relationships with customers and keep track of your growing audience.',
    badgeBg: 'bg-teal-600 text-white'
  }
]

const steps = [
  {
    number: '01',
    icon: 'i-mdi-account-plus-outline',
    title: 'Create your account',
    description: 'Register for free and get access to your seller workspace.'
  },
  {
    number: '02',
    icon: 'i-mdi-storefront-outline',
    title: 'Set up your store',
    description: 'Give your store an identity and add your business information.'
  },
  {
    number: '03',
    icon: 'i-mdi-cart-plus',
    title: 'List your products',
    description: 'Upload product images, descriptions, prices and stock.'
  },
  {
    number: '04',
    icon: 'i-mdi-trending-up',
    title: 'Start selling',
    description: 'Manage orders, serve customers and grow your business.'
  }
]

const navigation = [
  { label: 'Why Trove', href: '#why-trove' },
  { label: 'Features', href: '#features' },
  { label: 'How it works', href: '#how-it-works' }
]
</script>
<template>
  <UApp>
    <PwaInstallBanner app-name="Trove e-Seller" />
    <div class="min-h-dvh overflow-x-clip bg-default text-default">
      <!-- Frosted Sticky Header -->
      <header class="sticky top-0 z-40 h-16 border-b border-default bg-default/75 backdrop-blur-md">
        <div class="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4">
          <NuxtLink to="/" class="inline-flex shrink-0 items-center gap-2">
            <img src="/icons/light-logo.png" alt="Trove" class="h-11 w-auto dark:hidden" />
            <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-11 w-auto dark:block" />
            <UBadge color="primary" variant="subtle" class="font-extrabold tracking-wider">
              SELLER
            </UBadge>
          </NuxtLink>

          <!-- Desktop Navigation -->
          <div class="hidden items-center gap-2 md:flex">
            <UButton
              v-for="item in navigation"
              :key="item.label"
              :href="item.href"
              :color="activeSection === item.href ? 'accent' : 'neutral'"
              :variant="activeSection === item.href ? 'solid' : 'ghost'"
              :label="item.label"
              class="rounded-full font-semibold"
              @click="activeSection = item.href"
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

            <UButton
              color="neutral"
              variant="ghost"
              label="Sign in"
              :to="LOGIN_ROUTE"
              class="rounded-full"
            />

            <UButton
              color="primary"
              variant="solid"
              label="Start selling"
              :to="REGISTER_ROUTE"
              class="rounded-full px-5 font-bold"
            />
          </div>

          <!-- Mobile Controls -->
          <div class="flex items-center gap-1 md:hidden">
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

            <UButton
              color="neutral"
              variant="ghost"
              icon="i-mdi-menu"
              aria-label="Open menu"
              @click="mobileDrawerOpen = true"
            />
          </div>
        </div>
      </header>

      <!-- Mobile Navigation Slideover -->
      <USlideover v-model:open="mobileDrawerOpen" title="Trove Seller" side="right">
        <template #body>
          <div class="flex h-full flex-col justify-between gap-6">
            <nav class="flex flex-col gap-1">
              <a
                v-for="item in navigation"
                :key="item.label"
                :href="item.href"
                class="rounded-xl px-3 py-2.5 text-sm font-semibold text-highlighted transition hover:bg-muted"
                @click="
                  () => {
                    activeSection = item.href
                    mobileDrawerOpen = false
                  }
                "
              >
                {{ item.label }}
              </a>
            </nav>

            <div class="flex flex-col gap-2.5 border-t border-default pt-4">
              <UButton
                block
                color="primary"
                variant="outline"
                label="Sign in"
                :to="LOGIN_ROUTE"
                class="rounded-full"
                @click="mobileDrawerOpen = false"
              />
              <UButton
                block
                color="primary"
                variant="solid"
                label="Start selling"
                :to="REGISTER_ROUTE"
                class="rounded-full font-bold"
                @click="mobileDrawerOpen = false"
              />
            </div>
          </div>
        </template>
      </USlideover>
      <main>
        <!-- HERO SECTION -->
        <section
          class="relative bg-cover bg-center px-4 py-10 sm:py-16"
          style="background-image: url('/store/bg2.png')"
        >
          <div class="pointer-events-none absolute inset-0 bg-default/70 backdrop-blur-[2px]" />

          <div
            class="relative z-10 mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 lg:grid-cols-12"
          >
            <!-- Left Hero Copy (6 cols) -->
            <div class="space-y-5 lg:col-span-6">
              <UBadge
                color="primary"
                variant="outline"
                icon="i-mdi-creation"
                label="YOUR BUSINESS. YOUR NEXT CHAPTER."
                class="px-3.5 py-1 text-xs font-bold tracking-wider"
              />

              <h1
                class="text-4xl font-extrabold tracking-tight text-highlighted sm:text-5xl sm:leading-tight"
              >
                Turn what you sell into something
                <span class="text-primary">bigger.</span>
              </h1>

              <p class="text-base leading-relaxed text-default">
                Your products deserve to be seen. Trove gives you the tools to showcase your
                products, manage your business and reach more customers — all in one place.
              </p>

              <div class="flex flex-wrap items-center gap-3 pt-1">
                <UButton
                  size="lg"
                  color="primary"
                  variant="solid"
                  label="Start selling for free"
                  trailing-icon="i-mdi-arrow-right"
                  :to="REGISTER_ROUTE"
                  class="rounded-full px-6 font-bold"
                />

                <UButton
                  size="lg"
                  color="neutral"
                  variant="ghost"
                  icon="i-mdi-play-circle-outline"
                  label="Explore features"
                  href="#features"
                  class="rounded-full"
                />
              </div>

              <div class="flex flex-wrap items-center gap-4 pt-1 text-xs text-muted">
                <div class="flex items-center gap-1.5">
                  <UIcon name="i-mdi-check-circle" class="size-4 text-success" />
                  <span>Easy store setup</span>
                </div>
                <div class="flex items-center gap-1.5">
                  <UIcon name="i-mdi-check-circle" class="size-4 text-success" />
                  <span>Simple seller tools</span>
                </div>
              </div>
            </div>

            <!-- Right Dashboard Preview Card (6 cols) -->
            <div class="lg:col-span-6">
              <div class="relative mx-auto max-w-md pb-8">
                <div
                  class="overflow-hidden rounded-2xl border border-default bg-default/85 shadow-lg backdrop-blur-md"
                >
                  <div class="flex items-center justify-between border-b border-default px-4 py-3">
                    <div class="flex items-center gap-3">
                      <span
                        class="grid size-9 place-items-center rounded-full bg-primary text-white"
                      >
                        <UIcon name="i-mdi-storefront-outline" class="size-5" />
                      </span>
                      <div>
                        <div class="text-sm font-bold text-highlighted">Seller overview</div>
                        <div class="text-xs text-muted">Your store at a glance</div>
                      </div>
                    </div>
                    <UIcon name="i-mdi-dots-horizontal" class="size-5 text-muted" />
                  </div>

                  <div class="space-y-4 p-4">
                    <div>
                      <div class="text-xs text-muted">Total revenue</div>
                      <div class="mt-0.5 text-2xl font-extrabold text-highlighted">
                        {{ usePriceFormatter(2468050) }}
                      </div>
                      <div class="mt-1 flex items-center gap-1 text-xs font-semibold text-success">
                        <UIcon name="i-mdi-trending-up" class="size-4" />
                        <span>12.8% this month</span>
                      </div>
                    </div>

                    <div class="grid grid-cols-2 gap-3">
                      <div class="rounded-xl bg-primary/10 p-3">
                        <UIcon name="i-mdi-shopping-outline" class="size-5 text-primary" />
                        <div class="mt-1 text-lg font-bold text-highlighted">1,284</div>
                        <div class="text-xs text-muted">Orders</div>
                      </div>

                      <div class="rounded-xl bg-accent/10 p-3">
                        <UIcon name="i-mdi-package-variant-closed" class="size-5 text-accent" />
                        <div class="mt-1 text-lg font-bold text-highlighted">356</div>
                        <div class="text-xs text-muted">Products</div>
                      </div>
                    </div>

                    <div class="space-y-2.5 pt-1">
                      <div class="flex items-center justify-between text-xs">
                        <span class="font-bold text-highlighted">Recent activity</span>
                        <span class="font-medium text-primary">View all</span>
                      </div>

                      <div class="flex items-center gap-3">
                        <span
                          class="grid size-8 shrink-0 place-items-center rounded-full bg-success/15 text-success"
                        >
                          <UIcon name="i-mdi-check" class="size-4" />
                        </span>
                        <div class="min-w-0 flex-1">
                          <div class="truncate text-xs font-semibold text-highlighted"
                            >New order received</div
                          >
                          <div class="truncate text-[11px] text-muted">iPhone 17 Pro</div>
                        </div>
                        <span class="text-xs font-bold text-success">{{
                          usePriceFormatter(109900)
                        }}</span>
                      </div>

                      <USeparator />

                      <div class="flex items-center gap-3">
                        <span
                          class="grid size-8 shrink-0 place-items-center rounded-full bg-info/15 text-info"
                        >
                          <UIcon name="i-mdi-account-plus-outline" class="size-4" />
                        </span>
                        <div class="min-w-0 flex-1">
                          <div class="truncate text-xs font-semibold text-highlighted"
                            >New customer</div
                          >
                          <div class="truncate text-[11px] text-muted">Sarah Williams</div>
                        </div>
                        <span class="text-[11px] text-muted">Just now</span>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Floating Performance Pill -->
                <div
                  class="mt-3 flex items-center gap-3 rounded-2xl border border-default bg-default px-4 py-2.5 shadow-lg sm:absolute sm:right-4 sm:bottom-0 sm:mt-0"
                >
                  <span
                    class="grid size-9 shrink-0 place-items-center rounded-full bg-success/15 text-success"
                  >
                    <UIcon name="i-mdi-trending-up" class="size-5" />
                  </span>
                  <div>
                    <div class="text-[11px] text-muted">Store performance</div>
                    <div class="text-xs font-bold text-highlighted">Growing every day!</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <!-- Benefits Strip -->
        <section id="why-trove" class="mx-auto max-w-6xl px-4 py-12 text-center">
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div class="space-y-1.5 rounded-2xl border border-default bg-default p-5">
              <UIcon name="i-mdi-view-dashboard-outline" class="size-8 text-primary" />
              <h3 class="text-base font-bold text-highlighted">Everything in one place</h3>
              <p class="text-xs text-muted">One workspace for your entire business.</p>
            </div>

            <div class="space-y-1.5 rounded-2xl border border-default bg-default p-5">
              <UIcon name="i-mdi-cellphone-link" class="size-8 text-primary" />
              <h3 class="text-base font-bold text-highlighted">Work from anywhere</h3>
              <p class="text-xs text-muted">Manage your store on desktop, tablet or mobile.</p>
            </div>

            <div class="space-y-1.5 rounded-2xl border border-default bg-default p-5">
              <UIcon name="i-mdi-chart-line" class="size-8 text-primary" />
              <h3 class="text-base font-bold text-highlighted">Make smarter decisions</h3>
              <p class="text-xs text-muted">Get a clearer view of your business performance.</p>
            </div>
          </div>
        </section>

        <USeparator />

        <!-- Features -->
        <section id="features" class="mx-auto max-w-6xl px-4 py-14">
          <div class="mb-8 text-center">
            <UBadge
              color="primary"
              variant="outline"
              label="EVERYTHING YOU NEED"
              class="px-3.5 py-1 text-xs font-bold tracking-wider"
            />
            <h2 class="mt-2 text-2xl font-extrabold text-highlighted sm:text-3xl">
              Built to make selling simpler.
            </h2>
            <p class="mt-1 text-sm text-muted">
              Powerful tools without the complicated experience.
            </p>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div
              v-for="feature in features"
              :key="feature.title"
              class="flex flex-col justify-between rounded-2xl border border-default bg-default p-5 transition hover:-translate-y-1 hover:shadow-md"
            >
              <div>
                <span class="grid size-11 place-items-center rounded-xl" :class="feature.badgeBg">
                  <UIcon :name="feature.icon" class="size-6" />
                </span>

                <h3 class="mt-4 text-base font-bold text-highlighted">{{ feature.title }}</h3>
                <p class="mt-1.5 text-sm leading-relaxed text-muted">
                  {{ feature.description }}
                </p>
              </div>

              <div class="pt-4">
                <UButton
                  size="xs"
                  color="primary"
                  variant="ghost"
                  label="Learn more"
                  trailing-icon="i-mdi-arrow-right"
                  :to="REGISTER_ROUTE"
                  class="px-0 font-semibold"
                />
              </div>
            </div>
          </div>
        </section>

        <!-- How It Works -->
        <section id="how-it-works" class="mx-auto max-w-6xl px-4 py-14">
          <div class="mb-8 text-center">
            <UBadge
              color="primary"
              variant="outline"
              label="GETTING STARTED"
              class="px-3.5 py-1 text-xs font-bold tracking-wider"
            />
            <h2 class="mt-2 text-2xl font-extrabold text-highlighted sm:text-3xl">
              From idea to your first sale.
            </h2>
            <p class="mt-1 text-sm text-muted"> Four simple steps to get your business moving. </p>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div
              v-for="step in steps"
              :key="step.number"
              class="rounded-2xl border border-default bg-default p-5"
            >
              <div class="flex items-center justify-between">
                <span
                  class="grid size-12 place-items-center rounded-full bg-primary/10 text-primary"
                >
                  <UIcon :name="step.icon" class="size-6" />
                </span>
                <span class="text-sm font-extrabold text-primary">{{ step.number }}</span>
              </div>

              <h3 class="mt-4 text-base font-bold text-highlighted">{{ step.title }}</h3>
              <p class="mt-1.5 text-sm text-muted">{{ step.description }}</p>
            </div>
          </div>
        </section>
        <!-- CTA Banner -->
        <section class="mx-auto max-w-6xl px-4 pb-14">
          <div
            class="rounded-3xl bg-slate-800 p-8 text-center text-white sm:p-12 dark:bg-slate-900"
          >
            <UIcon name="i-mdi-storefront-outline" class="mx-auto size-11 text-primary" />
            <h2 class="mt-3 text-2xl font-extrabold sm:text-3xl">Your next sale starts here.</h2>
            <p class="mx-auto mt-2 max-w-xl text-sm text-slate-300 sm:text-base">
              Take your business to the next level. Start building your store with Trove today.
            </p>

            <UButton
              size="lg"
              color="primary"
              variant="solid"
              label="Create your seller account"
              trailing-icon="i-mdi-arrow-right"
              :to="REGISTER_ROUTE"
              class="mt-5 rounded-full px-6 font-bold"
            />

            <p class="mt-3 text-xs text-slate-300">
              Already have an account?
              <NuxtLink :to="LOGIN_ROUTE" class="font-bold text-white underline">
                Sign in
              </NuxtLink>
            </p>
          </div>
        </section>
      </main>

      <USeparator />

      <!-- Footer -->
      <footer class="bg-default px-4 py-10">
        <div class="mx-auto max-w-6xl">
          <div class="grid grid-cols-2 gap-8 md:grid-cols-12">
            <div class="col-span-2 space-y-3 md:col-span-5">
              <img src="/icons/light-logo.png" alt="Trove" class="h-12 w-auto dark:hidden" />
              <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-12 w-auto dark:block" />
              <p class="text-sm text-muted">
                A better way to showcase, manage and grow your online business.
              </p>
            </div>

            <div class="space-y-2 text-sm md:col-span-2">
              <div class="font-bold text-highlighted">Platform</div>
              <div class="flex flex-col gap-1.5 text-muted">
                <a href="#features" class="hover:text-primary">Features</a>
                <a href="#how-it-works" class="hover:text-primary">How it works</a>
                <NuxtLink :to="REGISTER_ROUTE" class="hover:text-primary">Get started</NuxtLink>
              </div>
            </div>

            <div class="space-y-2 text-sm md:col-span-2">
              <div class="font-bold text-highlighted">Account</div>
              <div class="flex flex-col gap-1.5 text-muted">
                <NuxtLink :to="LOGIN_ROUTE" class="hover:text-primary">Sign in</NuxtLink>
                <NuxtLink :to="REGISTER_ROUTE" class="hover:text-primary">Register</NuxtLink>
                <NuxtLink to="/store/settings" class="hover:text-primary">Settings</NuxtLink>
              </div>
            </div>

            <div class="space-y-2 text-sm md:col-span-3">
              <div class="font-bold text-highlighted">Support</div>
              <div class="flex flex-col gap-1.5 text-muted">
                <NuxtLink to="/store" class="hover:text-primary">Seller Dashboard</NuxtLink>
                <a href="mailto:support@trove.com" class="hover:text-primary">Contact us</a>
              </div>
            </div>
          </div>

          <USeparator class="my-6" />

          <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <div>© {{ new Date().getFullYear() }} Trove. All rights reserved.</div>
            <div class="flex items-center gap-1">
              <UButton color="neutral" variant="ghost" icon="i-mdi-facebook" size="sm" />
              <UButton color="neutral" variant="ghost" icon="i-mdi-instagram" size="sm" />
              <UButton color="neutral" variant="ghost" icon="i-mdi-web" size="sm" />
            </div>
          </div>
        </div>
      </footer>
    </div>
  </UApp>
</template>
