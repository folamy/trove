<script setup lang="ts">
definePageMeta({
  layout: false
})

useSeoMeta({
  title: 'Sell, Cook & Rent on Trove — Merchant & Kitchen Center',
  description:
    'Launch your retail store, cloud kitchen & catering brand, or rental fleet on Trove. Manage orders, live prep tickets, and instant bank payouts.'
})

const user = useSupabaseUser()
const route = useRoute()

const buyerUrl = computed(() => String(useRuntimeConfig().public.buyerUrl || '').replace(/\/$/, ''))

const mobileDrawerOpen = ref(false)
const activeSection = ref<string>(route.hash || '#verticals')
const previewVertical = ref<'retail' | 'kitchen' | 'rentals'>('retail')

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

const verticalPillars = [
  {
    key: 'retail' as const,
    icon: 'i-mdi-shopping-outline',
    title: 'Retail Storefront',
    subtitle: 'Physical & digital products',
    description:
      'Showcase products with color/size variants, flash discounts, and 6-digit handover PIN escrow.',
    accent: 'text-primary bg-primary/15'
  },
  {
    key: 'kitchen' as const,
    icon: 'i-mdi-silverware-fork-knife',
    title: 'Trove Kitchen & Catering',
    subtitle: 'Instant meals & event platters',
    description:
      'Run a live prep board with swallow/protein add-ons, packaging tiers, and road-km Trove Rider dispatch.',
    accent: 'text-warning bg-warning/15'
  },
  {
    key: 'rentals' as const,
    icon: 'i-mdi-car-key',
    title: 'Fleet & Property Rentals',
    subtitle: 'Cars, bikes, stays & gear',
    description:
      'Automate hourly or daily bookings, refundable security deposits, live timers, and trip extensions.',
    accent: 'text-accent bg-accent/15'
  }
]

const features = [
  {
    icon: 'i-mdi-shield-check-outline',
    title: 'PIN-Protected Escrow',
    description:
      'Buyers pay upfront; funds unlock automatically the moment your 6-digit handover PIN is verified.',
    badgeBg: 'bg-primary text-white'
  },
  {
    icon: 'i-mdi-moped-outline',
    title: 'Built-In Rider Dispatch',
    description:
      'Automatic road-distance delivery quotes and real-time Trove Rider handoff for hot meals and parcels.',
    badgeBg: 'bg-warning text-white'
  },
  {
    icon: 'i-mdi-chart-areaspline',
    title: 'Multi-Vertical Analytics',
    description:
      'Track daily sales, top-selling dishes or products, and revenue trends across every vertical you enable.',
    badgeBg: 'bg-indigo-600 text-white'
  },
  {
    icon: 'i-mdi-bank-transfer-out',
    title: 'Fast NGN Bank Payouts',
    description:
      'Withdraw your settled earnings directly to any Nigerian bank account with full ledger transparency.',
    badgeBg: 'bg-success text-white'
  }
]

const steps = [
  {
    number: '01',
    icon: 'i-mdi-account-plus-outline',
    title: 'Create free account',
    description: 'Sign up with Google or email in seconds—zero setup fees.'
  },
  {
    number: '02',
    icon: 'i-mdi-storefront-outline',
    title: 'Pick your verticals',
    description: 'Enable Retail, Kitchen, Rentals, or all three under one brand.'
  },
  {
    number: '03',
    icon: 'i-mdi-plus-box-multiple-outline',
    title: 'Publish your catalog',
    description: 'Add products, dishes with custom add-ons, or rental listings.'
  },
  {
    number: '04',
    icon: 'i-mdi-cash-fast',
    title: 'Fulfill & get paid',
    description: 'Confirm handover PINs and withdraw earnings straight to your bank.'
  }
]

const navigation = [
  { label: 'Verticals', href: '#verticals' },
  { label: 'Features', href: '#features' },
  { label: 'How it works', href: '#how-it-works' }
]
let sectionObserver: IntersectionObserver | null = null

onMounted(() => {
  const sectionIds = ['verticals', 'features', 'how-it-works']
  const elements = sectionIds
    .map(id => document.getElementById(id))
    .filter((el): el is HTMLElement => el !== null)

  if (!elements.length) {
    return
  }

  sectionObserver = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          activeSection.value = `#${entry.target.id}`
        }
      }
    },
    {
      rootMargin: '-20% 0px -55% 0px',
      threshold: 0
    }
  )

  for (const el of elements) {
    sectionObserver.observe(el)
  }
})

onBeforeUnmount(() => {
  sectionObserver?.disconnect()
})
</script>
<template>
  <UApp>
    <PwaInstallBanner app-name="Trove e-Seller" />
    <div class="min-h-dvh overflow-x-clip bg-default text-default">
      <!-- Frosted Sticky Header -->
      <header class="sticky top-0 z-40 h-16 border-b border-default bg-default/85 backdrop-blur-md">
        <div class="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4">
          <NuxtLink to="/" class="inline-flex shrink-0 items-center gap-2.5">
            <img src="/icons/light-logo.png" alt="Trove" class="h-10 w-auto dark:hidden" />
            <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-10 w-auto dark:block" />
            <UBadge
              color="primary"
              variant="subtle"
              size="sm"
              class="rounded-full px-3 font-extrabold tracking-wider"
            >
              MERCHANT
            </UBadge>
          </NuxtLink>

          <!-- Desktop Navigation -->
          <div class="hidden items-center gap-2 md:flex">
            <UButton
              v-for="item in navigation"
              :key="item.label"
              :href="item.href"
              size="md"
              :color="activeSection === item.href ? 'primary' : 'neutral'"
              :variant="activeSection === item.href ? 'soft' : 'ghost'"
              :label="item.label"
              class="min-h-10 rounded-full px-4 font-bold"
              @click="activeSection = item.href"
            />

            <DarkModeSwitch variant="ghost" color="neutral" size="md" />

            <UButton
              size="md"
              color="neutral"
              variant="ghost"
              label="Sign in"
              :to="LOGIN_ROUTE"
              class="min-h-10 rounded-full px-4 font-bold"
            />

            <UButton
              size="md"
              color="primary"
              variant="solid"
              label="Start selling"
              :to="REGISTER_ROUTE"
              class="min-h-10 rounded-full px-5 font-extrabold"
            />
          </div>

          <!-- Mobile Controls -->
          <div class="flex items-center gap-1.5 md:hidden">
            <DarkModeSwitch variant="ghost" color="neutral" size="md" />

            <UButton
              size="md"
              color="neutral"
              variant="outline"
              icon="i-mdi-menu"
              aria-label="Open menu"
              class="min-h-10 min-w-10 justify-center rounded-xl"
              @click="mobileDrawerOpen = true"
            />
          </div>
        </div>
      </header>

      <!-- Mobile Navigation Slideover -->
      <USlideover v-model:open="mobileDrawerOpen" title="Trove Merchant Center" side="right">
        <template #body>
          <div class="flex h-full flex-col justify-between gap-6">
            <nav class="flex flex-col gap-2">
              <a
                v-for="item in navigation"
                :key="item.label"
                :href="item.href"
                class="flex min-h-12 items-center rounded-2xl border border-default bg-elevated/40 px-4 py-3 text-base font-bold text-highlighted transition hover:bg-muted"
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

            <div class="flex flex-col gap-3 border-t border-default pt-4">
              <UButton
                block
                size="lg"
                color="primary"
                variant="outline"
                label="Sign in to Workspace"
                :to="LOGIN_ROUTE"
                class="min-h-12 rounded-2xl font-bold"
                @click="mobileDrawerOpen = false"
              />
              <UButton
                block
                size="lg"
                color="primary"
                variant="solid"
                label="Create Free Merchant Account"
                :to="REGISTER_ROUTE"
                class="min-h-12 rounded-2xl font-extrabold"
                @click="mobileDrawerOpen = false"
              />
            </div>
          </div>
        </template>
      </USlideover>
      <main>
        <!-- HERO SECTION -->
        <section
          class="relative bg-slate-950 bg-cover bg-center px-4 py-12 text-white sm:py-16 lg:py-20"
          style="background-image: url('/store/bg2.png')"
        >
          <div
            class="pointer-events-none absolute inset-0 bg-linear-to-br from-slate-950/75 via-slate-950/65 to-slate-900/75 backdrop-blur-[1px]"
          />

          <div
            class="relative z-10 mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-12"
          >
            <!-- Left Hero Copy (6 cols) -->
            <div class="space-y-6 lg:col-span-6">
              <UBadge
                color="primary"
                variant="solid"
                size="md"
                icon="i-mdi-creation"
                label="RETAIL • KITCHEN • RENTALS"
                class="rounded-full px-4 py-1 text-xs font-extrabold tracking-wider"
              />

              <h1
                class="font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl lg:leading-[1.1]"
              >
                Turn what you offer into something
                <span class="text-primary">bigger.</span>
              </h1>

              <p class="max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
                Open an online retail store, run a cloud kitchen & catering brand, or list your
                rental fleet—backed by PIN escrow, Trove Riders, and fast bank payouts.
              </p>

              <div class="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
                <UButton
                  size="xl"
                  color="primary"
                  variant="solid"
                  label="Start selling for free"
                  trailing-icon="i-mdi-arrow-right"
                  :to="REGISTER_ROUTE"
                  class="min-h-12 justify-center rounded-2xl px-7 font-extrabold"
                />

                <UButton
                  size="xl"
                  color="neutral"
                  variant="ghost"
                  icon="i-mdi-compass-outline"
                  label="Explore features"
                  href="#features"
                  class="min-h-12 justify-center rounded-2xl border border-white/25 bg-white/10 px-6 font-bold text-white hover:bg-white/20"
                />
              </div>

              <div class="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-300">
                <div class="flex items-center gap-1.5">
                  <UIcon name="i-mdi-check-circle" class="size-4 text-emerald-400" />
                  <span>2-minute store setup</span>
                </div>
                <div class="flex items-center gap-1.5">
                  <UIcon name="i-mdi-check-circle" class="size-4 text-emerald-400" />
                  <span>Direct Nigerian bank payouts</span>
                </div>
              </div>
            </div>

            <!-- Right Interactive Workspace Preview Card (6 cols) -->
            <div class="lg:col-span-6">
              <div class="relative mx-auto max-w-md pb-6">
                <div
                  class="overflow-hidden rounded-3xl border border-white/15 bg-slate-900/95 text-white shadow-2xl backdrop-blur-md"
                >
                  <!-- Interactive Vertical Preview Tabs -->
                  <div class="grid grid-cols-3 gap-1 border-b border-white/10 bg-slate-950/60 p-2">
                    <button
                      type="button"
                      class="min-h-9 rounded-xl text-xs font-extrabold transition"
                      :class="
                        previewVertical === 'retail'
                          ? 'bg-primary text-white'
                          : 'text-slate-400 hover:text-white'
                      "
                      @click="previewVertical = 'retail'"
                    >
                      Retail
                    </button>
                    <button
                      type="button"
                      class="min-h-9 rounded-xl text-xs font-extrabold transition"
                      :class="
                        previewVertical === 'kitchen'
                          ? 'bg-warning text-white'
                          : 'text-slate-400 hover:text-white'
                      "
                      @click="previewVertical = 'kitchen'"
                    >
                      Kitchen
                    </button>
                    <button
                      type="button"
                      class="min-h-9 rounded-xl text-xs font-extrabold transition"
                      :class="
                        previewVertical === 'rentals'
                          ? 'bg-accent text-white'
                          : 'text-slate-400 hover:text-white'
                      "
                      @click="previewVertical = 'rentals'"
                    >
                      Rentals
                    </button>
                  </div>

                  <div class="space-y-4 p-5">
                    <div>
                      <div class="text-xs text-slate-400">Settled & Active Volume</div>
                      <div class="mt-0.5 text-2xl font-extrabold text-white sm:text-3xl">
                        {{
                          usePriceFormatter(
                            previewVertical === 'retail'
                              ? 2468050
                              : previewVertical === 'kitchen'
                                ? 1385000
                                : 3150000
                          )
                        }}
                      </div>
                      <div
                        class="mt-1 flex items-center gap-1 text-xs font-semibold text-emerald-400"
                      >
                        <UIcon name="i-mdi-trending-up" class="size-4" />
                        <span>+18.4% this month</span>
                      </div>
                    </div>

                    <div class="grid grid-cols-2 gap-3">
                      <div class="rounded-2xl border border-white/10 bg-white/5 p-3.5">
                        <div class="text-lg font-extrabold text-white">
                          {{
                            previewVertical === 'retail'
                              ? '1,284'
                              : previewVertical === 'kitchen'
                                ? '642'
                                : '94'
                          }}
                        </div>
                        <div class="text-xs text-slate-400">
                          {{
                            previewVertical === 'retail'
                              ? 'Paid Orders'
                              : previewVertical === 'kitchen'
                                ? 'Meals Delivered'
                                : 'Completed Trips'
                          }}
                        </div>
                      </div>

                      <div class="rounded-2xl border border-white/10 bg-white/5 p-3.5">
                        <div class="text-lg font-extrabold text-emerald-400">PIN Escrow</div>
                        <div class="text-xs text-slate-400">Instant bank release</div>
                      </div>
                    </div>

                    <div class="rounded-2xl border border-white/10 bg-white/5 p-3.5 text-xs">
                      <div class="flex items-center justify-between">
                        <span class="font-bold text-white">
                          {{
                            previewVertical === 'retail'
                              ? 'Order #TRV-8841 Verified'
                              : previewVertical === 'kitchen'
                                ? 'Party Jollof + 2× Peppered Chicken'
                                : '2-Bed Serviced Apartment • 3 Nights'
                          }}
                        </span>
                        <span class="font-extrabold text-emerald-400">
                          +{{
                            usePriceFormatter(
                              previewVertical === 'retail'
                                ? 109900
                                : previewVertical === 'kitchen'
                                  ? 8500
                                  : 165000
                            )
                          }}
                        </span>
                      </div>
                      <div class="mt-1 text-[11px] text-slate-400">
                        6-digit handover PIN confirmed • Added to payout balance
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <!-- Three Business Verticals Section -->
        <section id="verticals" class="scroll-mt-20 mx-auto max-w-6xl px-4 py-14">
          <div class="mb-8 text-center">
            <UBadge
              color="primary"
              variant="subtle"
              size="md"
              label="ONE ACCOUNT • THREE VERTICALS"
              class="rounded-full px-4 py-1 text-xs font-extrabold tracking-wider"
            />
            <h2 class="mt-2 text-2xl font-extrabold text-highlighted sm:text-3xl">
              Built for every kind of Nigerian business.
            </h2>
            <p class="mt-1 text-sm text-muted">
              Activate one vertical or combine all three under a single storefront URL.
            </p>
          </div>

          <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div
              v-for="pillar in verticalPillars"
              :key="pillar.key"
              class="flex flex-col justify-between rounded-3xl border border-default bg-default p-6 shadow-xs transition hover:-translate-y-1 hover:shadow-md"
            >
              <div>
                <span class="grid size-12 place-items-center rounded-2xl" :class="pillar.accent">
                  <UIcon :name="pillar.icon" class="size-6" />
                </span>
                <h3 class="mt-4 text-lg font-extrabold text-highlighted">{{ pillar.title }}</h3>
                <div class="text-xs font-semibold text-primary">{{ pillar.subtitle }}</div>
                <p class="mt-2.5 text-sm leading-relaxed text-muted">
                  {{ pillar.description }}
                </p>
              </div>

              <div class="pt-5">
                <UButton
                  size="md"
                  color="primary"
                  variant="soft"
                  label="Launch Now"
                  trailing-icon="i-mdi-arrow-right"
                  :to="REGISTER_ROUTE"
                  class="min-h-10 rounded-full px-4 font-bold"
                />
              </div>
            </div>
          </div>
        </section>

        <USeparator />

        <!-- Features -->
        <section id="features" class="scroll-mt-20 mx-auto max-w-6xl px-4 py-14">
          <div class="mb-8 text-center">
            <UBadge
              color="primary"
              variant="subtle"
              size="md"
              label="EVERYTHING YOU NEED"
              class="rounded-full px-4 py-1 text-xs font-extrabold tracking-wider"
            />
            <h2 class="mt-2 text-2xl font-extrabold text-highlighted sm:text-3xl">
              Built to make selling simpler.
            </h2>
            <p class="mt-1 text-sm text-muted">
              Powerful operations tools without the complicated setup.
            </p>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div
              v-for="feature in features"
              :key="feature.title"
              class="flex flex-col justify-between rounded-3xl border border-default bg-default p-5 shadow-xs transition hover:-translate-y-1 hover:shadow-md"
            >
              <div>
                <span class="grid size-11 place-items-center rounded-2xl" :class="feature.badgeBg">
                  <UIcon :name="feature.icon" class="size-6" />
                </span>

                <h3 class="mt-4 text-base font-extrabold text-highlighted">{{ feature.title }}</h3>
                <p class="mt-1.5 text-sm leading-relaxed text-muted">
                  {{ feature.description }}
                </p>
              </div>

              <div class="pt-4">
                <UButton
                  size="sm"
                  color="primary"
                  variant="ghost"
                  label="Get started"
                  trailing-icon="i-mdi-arrow-right"
                  :to="REGISTER_ROUTE"
                  class="px-0 font-bold"
                />
              </div>
            </div>
          </div>
        </section>

        <!-- How It Works -->
        <section id="how-it-works" class="scroll-mt-20 mx-auto max-w-6xl px-4 py-14">
          <div class="mb-8 text-center">
            <UBadge
              color="primary"
              variant="subtle"
              size="md"
              label="GETTING STARTED"
              class="rounded-full px-4 py-1 text-xs font-extrabold tracking-wider"
            />
            <h2 class="mt-2 text-2xl font-extrabold text-highlighted sm:text-3xl">
              From idea to your first payout.
            </h2>
            <p class="mt-1 text-sm text-muted">Four simple steps to get your business moving.</p>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div
              v-for="step in steps"
              :key="step.number"
              class="rounded-3xl border border-default bg-default p-5 shadow-xs"
            >
              <div class="flex items-center justify-between">
                <span
                  class="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary"
                >
                  <UIcon :name="step.icon" class="size-6" />
                </span>
                <span class="text-sm font-extrabold text-primary">{{ step.number }}</span>
              </div>

              <h3 class="mt-4 text-base font-extrabold text-highlighted">{{ step.title }}</h3>
              <p class="mt-1.5 text-sm text-muted">{{ step.description }}</p>
            </div>
          </div>
        </section>
        <!-- CTA Banner -->
        <section class="mx-auto max-w-6xl px-4 pb-14">
          <div class="rounded-3xl bg-slate-950 p-8 text-center text-white shadow-lg sm:p-12">
            <span
              class="mx-auto grid size-14 place-items-center rounded-2xl bg-primary/20 text-primary"
            >
              <UIcon name="i-mdi-storefront-outline" class="size-8" />
            </span>
            <h2 class="mt-4 text-2xl font-extrabold sm:text-3xl">Your next sale starts here.</h2>
            <p class="mx-auto mt-2 max-w-xl text-sm text-slate-300 sm:text-base">
              Launch your retail store, kitchen, or rental fleet with Trove today.
            </p>

            <UButton
              size="xl"
              color="primary"
              variant="solid"
              label="Create your merchant account"
              trailing-icon="i-mdi-arrow-right"
              :to="REGISTER_ROUTE"
              class="mt-6 min-h-12 rounded-2xl px-7 font-extrabold"
            />

            <p class="mt-4 text-xs text-slate-300">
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
              <img src="/icons/light-logo.png" alt="Trove" class="h-11 w-auto dark:hidden" />
              <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-11 w-auto dark:block" />
              <p class="text-sm text-muted">
                Your unified merchant center for retail products, hot meals & catering, and rentals
                across Nigeria.
              </p>
            </div>

            <div class="space-y-2.5 text-sm md:col-span-2">
              <div class="font-extrabold text-highlighted">Platform</div>
              <div class="flex flex-col gap-2 text-muted">
                <a href="#verticals" class="hover:text-primary">Verticals</a>
                <a href="#features" class="hover:text-primary">Features</a>
                <a href="#how-it-works" class="hover:text-primary">How it works</a>
              </div>
            </div>

            <div class="space-y-2.5 text-sm md:col-span-2">
              <div class="font-extrabold text-highlighted">Account</div>
              <div class="flex flex-col gap-2 text-muted">
                <NuxtLink :to="LOGIN_ROUTE" class="hover:text-primary">Sign in</NuxtLink>
                <NuxtLink :to="REGISTER_ROUTE" class="hover:text-primary">Create account</NuxtLink>
                <a
                  v-if="buyerUrl"
                  :href="buyerUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="hover:text-primary"
                >
                  Buyer Marketplace
                </a>
              </div>
            </div>

            <div class="space-y-2.5 text-sm md:col-span-3">
              <div class="font-extrabold text-highlighted">Support</div>
              <div class="flex flex-col gap-2 text-muted">
                <NuxtLink to="/store" class="hover:text-primary">Merchant Dashboard</NuxtLink>
                <a href="mailto:support@trove.com" class="hover:text-primary">Contact us</a>
              </div>
            </div>
          </div>

          <USeparator class="my-6" />

          <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <div>© {{ new Date().getFullYear() }} Trove Ecosystem. All rights reserved.</div>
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
