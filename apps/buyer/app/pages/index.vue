<script setup lang="ts">
type PillarTab = 'retail' | 'rentals' | 'jobs' | 'kitchen'

definePageMeta({
  layout: false
})

useSeoMeta({
  title: 'Trove — Shop, Rent & Hire in One Ecosystem',
  description:
    'Discover quality products, rent vehicles and equipment, or apply to verified local employers — all with a single Trove account.'
})

const sellerUrl = computed(() => useRuntimeConfig().public.sellerUrl.replace(/\/$/, ''))

const mobileDrawerOpen = ref(false)
const activeTab = ref<PillarTab>('retail')
const searchQuery = ref('')
const searchScope = ref<PillarTab>('retail')

const scopeOptions = [
  { label: 'Shop', value: 'retail' },
  { label: 'Rentals', value: 'rentals' },
  { label: 'Kitchen', value: 'kitchen' },
  { label: 'Jobs', value: 'jobs' }
]

const navigation = [
  { label: 'Shop', to: '/retail', icon: 'i-mdi-shopping-outline' },
  { label: 'Rentals', to: '/rentals', icon: 'i-mdi-car-key' },
  { label: 'Kitchen', to: '/kitchen', icon: 'i-mdi-utensils' },
  { label: 'Jobs', to: '/jobs', icon: 'i-mdi-briefcase-outline' },
  { label: 'Stores', to: '/stores', icon: 'i-mdi-storefront-outline' }
]

function handleHeroSearch() {
  const q = searchQuery.value.trim()
  const basePath =
    searchScope.value === 'retail'
      ? '/shop'
      : searchScope.value === 'rentals'
        ? '/rentals'
        : searchScope.value === 'kitchen'
          ? '/kitchen'
          : '/jobs'

  navigateTo(q ? { path: basePath, query: { q } } : basePath)
}

const pillars = {
  retail: {
    badge: 'RETAIL MARKETPLACE',
    color: 'primary' as const,
    iconBg: 'bg-primary text-white',
    title: 'Shop verified stores with transparent pricing.',
    description:
      'Browse electronics, fashion, home essentials, and more. Pick exact colors and sizes, enjoy instant discounts, and track your delivery right to your door.',
    highlights: [
      'Exact color & size variant selection',
      'Multi-store cart with single checkout',
      'Verified customer ratings & reviews'
    ],
    ctaLabel: 'Explore Marketplace',
    ctaTo: '/retail',
    preview: {
      tag: 'TRENDING PRODUCT',
      tagColor: 'primary' as const,
      iconBg: 'bg-primary text-white',
      icon: 'i-mdi-headphones',
      title: 'Studio Wireless ANC Headphones',
      subtitle: 'Color: Matte Black • Size: Standard',
      meta: '4.9 ★ (128 reviews) • In Stock',
      price: '₦85,000',
      oldPrice: '₦105,000',
      actionLabel: 'View Product'
    }
  },
  rentals: {
    badge: 'RENTAL SERVICES',
    color: 'accent' as const,
    iconBg: 'bg-accent text-white',
    title: 'Rent cars, motorcycles & heavy equipment on demand.',
    description:
      'Need a vehicle for the weekend or equipment for a project? Book directly from verified local owners with clear daily or weekly rates and zero hidden fees.',
    highlights: [
      'Cars, motorcycles, power tools & event gear',
      'Flexible daily & weekly booking dates',
      'Verified fleet owners & clear deposits'
    ],
    ctaLabel: 'Browse Rentals',
    ctaTo: '/rentals',
    preview: {
      tag: 'AVAILABLE TODAY',
      tagColor: 'accent' as const,
      iconBg: 'bg-accent text-white',
      icon: 'i-mdi-car-sports',
      title: '2024 Compact SUV — Automatic',
      subtitle: 'Lekki Phase 1, Lagos • AC & Chauffeur Option',
      meta: '4.8 ★ (64 trips) • Instant Confirmation',
      price: '₦45,000 / day',
      oldPrice: '',
      actionLabel: 'Check Dates'
    }
  },
  kitchen: {
    badge: 'KITCHEN',
    color: 'primary' as const,
    iconBg: 'bg-primary text-white',
    title: 'Freshly cooked meals, swallows, grills & event platters delivered hot by Trove Riders',
    description:
      'Order instant daily meals or pre-book event catering platters from verified local kitchens and home chefs—customized with your favorite swallows, add-ons, and takeaway packaging.',
    highlights: [
      'Instant hot meals & pre-order catering platters',
      'Custom swallows, proteins & takeaway packaging',
      'Verified local kitchens & PIN-protected Trove delivery'
    ],

    ctaLabel: 'Order Now',
    ctaTo: '/kitchen',
    preview: {
      tag: '25 MINS PREP',
      tagColor: 'primary' as const,
      iconBg: 'bg-primary text-white',
      icon: 'i-mdi-silverware-fork-knife',
      title: 'Smoky Party Jollof & Peppered Chicken',
      subtitle: 'Ikeja GRA, Lagos • Custom Swallow & Pack Options',
      meta: '4.9 ★ (112 orders) • Trove Hot Dispatch',
      price: '₦4,500',
      oldPrice: '₦5,200',
      actionLabel: 'Customize Meal'
    }
  },
  jobs: {
    badge: 'CAREERS & HIRING',
    color: 'secondary' as const,
    iconBg: 'bg-indigo-600 text-white',
    title: 'Find your next role with trusted employers.',
    description:
      'Explore full-time, part-time, and contract opportunities across growing businesses. Apply in seconds using your Trove profile and track your application status.',
    highlights: [
      'Verified local & remote employers across Nigeria',
      'Clear salary ranges & job types',
      'One-click CV upload & status tracking'
    ],
    ctaLabel: 'Find Open Jobs',
    ctaTo: '/jobs',
    preview: {
      tag: 'FEATURED ROLE',
      tagColor: 'info' as const,
      iconBg: 'bg-indigo-600 text-white',
      icon: 'i-mdi-briefcase-check-outline',
      title: 'Store Operations & Logistics Lead',
      subtitle: 'Full-Time • Maitama, Abuja • Hybrid',
      meta: 'Posted 2 days ago • Verified Employer',
      price: '₦350,000 – ₦450,000 / mo',
      oldPrice: '',
      actionLabel: 'Apply Now'
    }
  }
}

const supabase = useSupabaseClient<Database>()

const { data: featuredJobs, status: jobsStatus } = await useAsyncData(
  'landing-featured-jobs',
  async () => {
    const { data, error } = await supabase
      .from('job_listings')
      .select(
        'id, title, slug, company_name, status, company_logo_url, category, job_type, work_mode, state, city, salary_min, salary_max, salary_period, hide_salary, created_at'
      )
      .eq('published', true)
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(4)

    if (error) {
      console.error('Error loading featured jobs:', error.message)
      return []
    }
    return data ?? []
  },
  { default: () => [] }
)

const { fetchActiveSponsoredAds, trackAdClick } = useSponsoredAds()

const { data: landingAds } = await useAsyncData(
  'landing-sponsored-ads',
  () => fetchActiveSponsoredAds(),
  { default: () => ({ sponsoredItems: [], sponsoredRentals: [] }) }
)

const featuredMarketplaceAds = computed(() => {
  const featuredItems = landingAds.value.sponsoredItems.filter(a => a.tier === 'featured')
  const featuredRentals = landingAds.value.sponsoredRentals.filter(a => a.tier === 'featured')

  const itemsPool =
    featuredItems.length > 0 ? featuredItems : landingAds.value.sponsoredItems.slice(0, 4)
  const rentalsPool =
    featuredRentals.length > 0 ? featuredRentals : landingAds.value.sponsoredRentals.slice(0, 2)

  return {
    items: itemsPool.slice(0, 4),
    rentals: rentalsPool.slice(0, 2)
  }
})

const activePillar = computed(() => pillars[activeTab.value])

function selectPillar(tab: PillarTab) {
  activeTab.value = tab
  searchScope.value = tab
}

watch(activeTab, tab => {
  searchScope.value = tab
})

watch(searchScope, scope => {
  activeTab.value = scope
})

// page header
const isHeaderVisible = ref(true)
const isScrolled = ref(false)
let lastScrollY = 0

function handleScroll() {
  const currentY = window.scrollY
  isScrolled.value = currentY > 24

  if (currentY <= 80) {
    isHeaderVisible.value = true
  } else if (currentY > lastScrollY + 6) {
    isHeaderVisible.value = false
  } else if (currentY < lastScrollY - 6) {
    isHeaderVisible.value = true
  }

  lastScrollY = currentY
}

onMounted(() => {
  lastScrollY = window.scrollY
  window.addEventListener('scroll', handleScroll, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', handleScroll)
})

const heroWords = ['Shop.', 'Dine.', 'Rent.', 'Hire.', 'Thrive.']
const activeWordIndex = ref(0)
const showDots = ref(false)
const dotCount = ref(1)

const currentHeroSlot = computed(() =>
  showDots.value ? '.'.repeat(dotCount.value) : (heroWords[activeWordIndex.value] ?? 'Shop.')
)

let cycleTimer: ReturnType<typeof setInterval> | null = null
let dotStep1: ReturnType<typeof setTimeout> | null = null
let dotStep2: ReturnType<typeof setTimeout> | null = null
let swapWordTimer: ReturnType<typeof setTimeout> | null = null

function triggerNextHeroWord() {
  showDots.value = true
  dotCount.value = 1

  dotStep1 = setTimeout(() => {
    dotCount.value = 2
  }, 1000)

  dotStep2 = setTimeout(() => {
    dotCount.value = 3
  }, 1850)

  swapWordTimer = setTimeout(() => {
    activeWordIndex.value = (activeWordIndex.value + 1) % heroWords.length
    showDots.value = false
  }, 2700)
}

onMounted(() => {
  cycleTimer = setInterval(triggerNextHeroWord, 4500)
})

onBeforeUnmount(() => {
  if (cycleTimer) {
    clearInterval(cycleTimer)
  }
  if (dotStep1) {
    clearTimeout(dotStep1)
  }
  if (dotStep2) {
    clearTimeout(dotStep2)
  }
  if (swapWordTimer) {
    clearTimeout(swapWordTimer)
  }
})
</script>

<template>
  <UApp>
    <PwaInstallBanner app-name="Trove e-Market" />
    <div class="min-h-dvh overflow-x-clip bg-default text-default">
      <!-- Frosted Glass Header -->
      <header
        class="fixed inset-x-0 top-0 z-40 h-16 transition-all duration-300"
        :class="[
          isHeaderVisible ? 'translate-y-0' : '-translate-y-full',
          isScrolled
            ? 'border-b border-default bg-default/85 shadow-xs backdrop-blur-md'
            : 'bg-default/35 backdrop-blur-xs'
        ]"
      >
        <div class="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4">
          <NuxtLink to="/" class="inline-flex shrink-0 items-center">
            <img src="/icons/light-logo.png" alt="Trove" class="h-11 w-auto dark:hidden" />
            <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-11 w-auto dark:block" />
          </NuxtLink>

          <!-- Desktop Links -->
          <div class="hidden items-center gap-1.5 md:flex">
            <UButton
              v-for="item in navigation"
              :key="item.label"
              :to="item.to"
              color="neutral"
              variant="ghost"
              :icon="item.icon"
              :label="item.label"
              class="font-medium"
            />

            <DarkModeSwitch color="neutral" variant="ghost" />

            <UButton
              color="neutral"
              variant="ghost"
              label="Sign in"
              to="/users"
              class="rounded-full"
            />

            <UButton
              color="primary"
              variant="solid"
              label="Sell on Trove"
              target="_blank"
              referrerpolicy="no-referrer"
              :to="sellerUrl"
              class="ml-1 rounded-full px-5 font-bold"
            />
          </div>

          <!-- Mobile Controls -->
          <div class="flex items-center gap-1 md:hidden">
            <DarkModeSwitch color="neutral" variant="ghost" />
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
      <USlideover v-model:open="mobileDrawerOpen" title="Explore Trove" side="right">
        <template #body>
          <div class="flex h-full flex-col justify-between gap-6">
            <nav class="flex flex-col gap-1">
              <NuxtLink
                v-for="item in navigation"
                :key="item.label"
                :to="item.to"
                class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-highlighted transition hover:bg-muted"
                @click="mobileDrawerOpen = false"
              >
                <UIcon :name="item.icon" class="size-5 text-primary" />
                <span>{{ item.label }}</span>
              </NuxtLink>
            </nav>

            <div class="flex flex-col gap-2.5 border-t border-default pt-4">
              <UButton
                block
                color="primary"
                variant="outline"
                label="Sign in"
                to="/users"
                class="rounded-full"
                @click="mobileDrawerOpen = false"
              />
              <UButton
                block
                color="primary"
                variant="solid"
                label="Create Free Account"
                to="/users"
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
          class="relative flex min-h-dvh items-center bg-cover bg-center px-4 pt-24 pb-10 sm:pt-28 sm:pb-12"
          style="background-image: url('/images/hero-bg.jpeg')"
        >
          <!-- Theme-Aware Gradient Overlay -->
          <!-- Theme-Aware Gradient Overlay (much lighter so the background photo shines through) -->
          <!-- Theme-Aware Gradient Overlay -->
          <div
            class="pointer-events-none absolute inset-0 bg-linear-to-b from-slate-950/35 via-default/25 to-default dark:from-slate-950/60 dark:via-slate-950/40 dark:to-default"
          />

          <div class="relative z-10 mx-auto w-full max-w-6xl text-center">
            <!-- Frosted Glass Hero Copy Card -->
            <div
              class="mx-auto mb-7 max-w-3xl rounded-3xl border border-default/80 bg-default/40 p-6 shadow-xl backdrop-blur-[2px] sm:p-9"
            >
              <UBadge
                color="secondary"
                variant="solid"
                class="px-3.5 py-1 text-xs font-bold tracking-wider uppercase"
              >
                ONE ACCOUNT • FOUR WAYS TO CONNECT
              </UBadge>

              <h1
                class="font-display mt-3 text-4xl font-extrabold tracking-tight text-highlighted sm:text-6xl"
              >
                <span class="animate-hero-line-1 block">One Marketplace.</span>
                <span
                  class="animate-hero-line-2 mt-2 inline-flex flex-wrap items-center justify-center gap-x-2.5"
                >
                  <span>Built to</span>
                  <span class="inline-flex min-h-[1.15em] min-w-[3.4ch] items-center justify-start">
                    <span
                      v-if="showDots"
                      class="inline-flex translate-y-[0.16em] items-center gap-1.5 text-primary"
                      aria-label="Loading next word"
                    >
                      <span
                        v-for="n in dotCount"
                        :key="n"
                        class="size-2.5 rounded-full bg-current transition-all duration-200 sm:size-3"
                      />
                    </span>
                    <span
                      v-else
                      :key="currentHeroSlot"
                      class="hero-gradient-text animate-hero-line-1 inline-block"
                    >
                      {{ currentHeroSlot }}
                    </span>
                  </span>
                </span>
              </h1>

              <p
                class="animate-hero-sub mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-default sm:text-base"
              >
                Buy verified products with 6-digit PIN escrow, rent cars and equipment on demand, or
                land your next role across Nigeria.
              </p>
            </div>

            <!-- Unified Scoped Search Bar -->
            <div
              class="mx-auto max-w-2xl rounded-2xl border border-default bg-default/95 p-1.5 shadow-lg backdrop-blur-md"
            >
              <form class="flex items-center gap-1.5" @submit.prevent="handleHeroSearch">
                <USelect
                  v-model="searchScope"
                  :items="scopeOptions"
                  variant="none"
                  class="w-28 shrink-0 font-bold"
                />

                <USeparator orientation="vertical" class="h-6" />

                <UInput
                  v-model="searchQuery"
                  variant="none"
                  class="flex-1"
                  :placeholder="
                    searchScope === 'retail'
                      ? 'Search phones, fashion, home gear...'
                      : searchScope === 'rentals'
                        ? 'Search cars, motorcycles, tools...'
                        : searchScope === 'kitchen'
                          ? 'Search jollof, swallows, grills, catering...'
                          : 'Search job titles, companies, roles...'
                  "
                />

                <UButton
                  type="submit"
                  color="primary"
                  variant="solid"
                  icon="i-mdi-magnify"
                  label="Search"
                  class="shrink-0 rounded-xl px-4 font-bold"
                />
              </form>
            </div>

            <!-- 3-Pillar Interactive Quick-Switch Cards -->
            <div class="mx-auto mt-7 grid max-w-4xl grid-cols-1 gap-3 text-left sm:grid-cols-4">
              <button
                type="button"
                class="flex items-center gap-3 rounded-2xl border bg-default/95 p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
                :class="
                  activeTab === 'retail'
                    ? 'border-primary ring-2 ring-primary/20'
                    : 'border-default'
                "
                @click="selectPillar('retail')"
              >
                <span
                  class="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-white"
                >
                  <UIcon name="i-mdi-shopping-outline" class="size-5" />
                </span>
                <div>
                  <div class="text-sm font-bold text-highlighted">Shop Retail</div>
                  <div class="text-xs text-muted">Products from verified stores</div>
                </div>
              </button>

              <button
                type="button"
                class="flex items-center gap-3 rounded-2xl border bg-default/95 p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
                :class="
                  activeTab === 'rentals'
                    ? 'border-primary ring-2 ring-primary/20'
                    : 'border-default'
                "
                @click="selectPillar('rentals')"
              >
                <span
                  class="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-white"
                >
                  <UIcon name="i-mdi-car-key" class="size-5" />
                </span>
                <div>
                  <div class="text-sm font-bold text-highlighted">Rentals</div>
                  <div class="text-xs text-muted">Cars, bikes & equipment</div>
                </div>
              </button>
              <button
                type="button"
                class="flex items-center gap-3 rounded-2xl border bg-default/95 p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
                :class="
                  activeTab === 'kitchen'
                    ? 'border-primary ring-2 ring-primary/20'
                    : 'border-default'
                "
                @click="selectPillar('kitchen')"
              >
                <span
                  class="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-white"
                >
                  <UIcon name="i-mdi-silverware-fork-knife" class="size-5" />
                </span>
                <div>
                  <div class="text-sm font-bold text-highlighted">Kitchen</div>
                  <div class="text-xs text-muted"
                    >Instant hot meals & pre-order catering platters</div
                  >
                </div>
              </button>

              <button
                type="button"
                class="flex items-center gap-3 rounded-2xl border bg-default/95 p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
                :class="
                  activeTab === 'jobs' ? 'border-primary ring-2 ring-primary/20' : 'border-default'
                "
                @click="selectPillar('jobs')"
              >
                <span
                  class="grid size-10 shrink-0 place-items-center rounded-full bg-indigo-600 text-white"
                >
                  <UIcon name="i-mdi-briefcase-outline" class="size-5" />
                </span>
                <div>
                  <div class="text-sm font-bold text-highlighted">Job Hunt</div>
                  <div class="text-xs text-muted">Full-time & contract roles</div>
                </div>
              </button>
            </div>
          </div>
        </section>

        <!-- INTERACTIVE 4-PILLAR SHOWCASE -->
        <section class="mx-auto max-w-6xl px-4 py-14 sm:py-20">
          <!-- Pill Switcher -->
          <div class="mb-8 flex justify-center">
            <div
              class="inline-flex flex-wrap justify-center gap-1 rounded-2xl border border-default bg-elevated/60 p-1.5"
            >
              <UButton
                v-for="tab in [
                  { key: 'retail', label: 'Retail Marketplace', icon: 'i-mdi-shopping-outline' },
                  { key: 'rentals', label: 'Rental Services', icon: 'i-mdi-car-key' },
                  { key: 'kitchen', label: 'Kitchen', icon: 'i-mdi-silverware-fork-knife' },
                  { key: 'jobs', label: 'Job Board', icon: 'i-mdi-briefcase-outline' }
                ]"
                :key="tab.key"
                :color="activeTab === tab.key ? 'primary' : 'neutral'"
                :variant="activeTab === tab.key ? 'solid' : 'ghost'"
                :icon="tab.icon"
                :label="tab.label"
                class="rounded-xl font-semibold"
                @click="activeTab = tab.key as PillarTab"
              />
            </div>
          </div>

          <!-- Active Pillar Panel -->
          <div class="rounded-3xl border border-default bg-default p-6 shadow-sm sm:p-10">
            <div class="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <!-- Left Copy & Highlights -->
              <div class="space-y-4 lg:col-span-6">
                <UBadge
                  :color="activePillar.color"
                  variant="solid"
                  class="px-3 py-1 text-xs font-bold tracking-wider"
                >
                  {{ activePillar.badge }}
                </UBadge>

                <h2 class="text-2xl font-extrabold leading-snug text-highlighted sm:text-3xl">
                  {{ activePillar.title }}
                </h2>

                <p class="text-sm leading-relaxed text-muted sm:text-base">
                  {{ activePillar.description }}
                </p>

                <ul class="space-y-2 pt-1">
                  <li
                    v-for="point in activePillar.highlights"
                    :key="point"
                    class="flex items-center gap-2.5 text-sm text-default"
                  >
                    <UIcon name="i-mdi-check-circle" class="size-5 shrink-0 text-success" />
                    <span>{{ point }}</span>
                  </li>
                </ul>

                <div class="pt-2">
                  <UButton
                    size="lg"
                    :color="activePillar.color"
                    variant="solid"
                    :label="activePillar.ctaLabel"
                    trailing-icon="i-mdi-arrow-right"
                    :to="activePillar.ctaTo"
                    class="rounded-full px-6 font-bold"
                  />
                </div>
              </div>

              <!-- Right Live Listing Preview Card -->
              <div class="lg:col-span-6">
                <div
                  class="mx-auto max-w-md rounded-2xl border border-default bg-elevated/40 p-5 shadow-md"
                >
                  <div class="mb-4 flex items-center justify-between">
                    <UBadge
                      :color="activePillar.preview.tagColor"
                      variant="solid"
                      size="xs"
                      class="font-bold"
                    >
                      {{ activePillar.preview.tag }}
                    </UBadge>
                    <UIcon name="i-mdi-heart-outline" class="size-5 text-muted" />
                  </div>

                  <div class="mb-4 flex items-center gap-4">
                    <div
                      class="grid size-16 shrink-0 place-items-center rounded-2xl"
                      :class="activePillar.preview.iconBg"
                    >
                      <UIcon :name="activePillar.preview.icon" class="size-8" />
                    </div>

                    <div class="min-w-0 flex-1">
                      <h3 class="truncate text-base font-bold text-highlighted">
                        {{ activePillar.preview.title }}
                      </h3>
                      <p class="truncate text-xs text-muted">
                        {{ activePillar.preview.subtitle }}
                      </p>
                      <p class="mt-1 text-xs font-medium text-success">
                        {{ activePillar.preview.meta }}
                      </p>
                    </div>
                  </div>

                  <USeparator class="my-3" />

                  <div class="flex items-center justify-between pt-1">
                    <div>
                      <div class="text-base font-extrabold text-primary">
                        {{ activePillar.preview.price }}
                      </div>
                      <del v-if="activePillar.preview.oldPrice" class="text-xs text-muted">
                        {{ activePillar.preview.oldPrice }}
                      </del>
                    </div>

                    <UButton
                      size="sm"
                      :color="activePillar.preview.tagColor"
                      variant="solid"
                      :label="activePillar.preview.actionLabel"
                      :to="activePillar.ctaTo"
                      class="rounded-full px-4 font-bold"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- FEATURED & SPONSORED SHOWCASE -->
        <section
          v-if="
            featuredMarketplaceAds.items.length > 0 || featuredMarketplaceAds.rentals.length > 0
          "
          class="mx-auto max-w-6xl space-y-6 px-4 pb-16 sm:pb-20"
        >
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div>
              <UBadge
                color="warning"
                variant="subtle"
                icon="i-mdi-bullhorn-outline"
                label="SPONSORED & FEATURED"
                class="mb-2 font-bold tracking-wider"
              />
              <h2 class="text-2xl font-extrabold text-highlighted sm:text-3xl">
                Promoted Deals & Rentals
              </h2>
              <p class="mt-1 text-xs text-muted sm:text-sm">
                Handpicked products and rentals promoted by Trove merchants
              </p>
            </div>

            <div class="flex gap-2">
              <UButton
                to="/retail"
                color="neutral"
                variant="outline"
                size="sm"
                label="Shop All"
                class="rounded-full"
              />
              <UButton
                to="/rentals"
                color="neutral"
                variant="outline"
                size="sm"
                label="All Rentals"
                class="rounded-full"
              />
            </div>
          </div>

          <!-- Sponsored Products Row -->
          <div
            v-if="featuredMarketplaceAds.items.length > 0"
            class="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-4"
          >
            <div
              v-for="ad in featuredMarketplaceAds.items"
              :key="ad.adId"
              class="relative"
              @click.capture="trackAdClick(ad.adId)"
            >
              <UBadge
                color="warning"
                variant="solid"
                size="xs"
                label="Sponsored"
                class="absolute top-3 right-3 z-10 font-bold"
              />
              <ViewsItemCard :item="ad.item" />
            </div>
          </div>

          <!-- Sponsored Rentals Row -->
          <div
            v-if="featuredMarketplaceAds.rentals.length > 0"
            class="grid grid-cols-1 gap-4 md:grid-cols-2"
          >
            <NuxtLink
              v-for="ad in featuredMarketplaceAds.rentals"
              :key="ad.adId"
              :to="`/rentals/${ad.rental.slug}`"
              class="flex items-center gap-4 rounded-2xl border border-warning/40 bg-default p-4 transition hover:shadow-md"
              @click="trackAdClick(ad.adId)"
            >
              <img
                :src="ad.rental.images?.[0] || '/store/bg-1.jpg'"
                :alt="ad.rental.title"
                class="size-24 shrink-0 rounded-xl object-cover"
              />
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center gap-1.5">
                  <UBadge color="warning" variant="solid" size="xs" label="Sponsored" />
                  <UBadge color="accent" variant="subtle" size="xs" class="uppercase">
                    {{ ad.rental.category.replace('_', ' ') }}
                  </UBadge>
                </div>
                <h3 class="truncate text-base font-bold text-highlighted">
                  {{ ad.rental.title }}
                </h3>
                <p class="truncate text-xs text-muted">
                  {{ [ad.rental.city, ad.rental.state].filter(Boolean).join(', ') || 'Nigeria' }}
                </p>
                <div class="text-sm font-extrabold text-primary">
                  {{ usePriceFormatter(Number(ad.rental.rate_amount)) }}
                  <span class="text-xs font-normal text-muted">/ {{ ad.rental.rate_unit }}</span>
                </div>
              </div>
            </NuxtLink>
          </div>
        </section>

        <!-- FEATURED JOBS & CAREERS SECTION -->
        <section class="mx-auto max-w-6xl space-y-5 px-4 pb-16 sm:pb-20">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div>
              <UBadge
                color="primary"
                variant="subtle"
                icon="i-mdi-briefcase-outline"
                label="TROVE CAREERS"
                class="mb-2 font-bold tracking-wider"
              />
              <h2 class="text-2xl font-extrabold text-highlighted sm:text-3xl">
                Latest Job Openings
              </h2>
              <p class="mt-1 text-xs text-muted sm:text-sm">
                Explore verified full-time, remote, and contract opportunities across Nigeria
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <UButton
                to="/users/jobs/manage/post"
                color="neutral"
                variant="outline"
                icon="i-mdi-plus"
                label="Post a Job"
                class="rounded-full"
              />
              <UButton
                to="/jobs"
                color="primary"
                variant="solid"
                label="View All Jobs"
                trailing-icon="i-mdi-arrow-right"
                class="rounded-full font-bold"
              />
            </div>
          </div>

          <!-- Loading Skeletons -->
          <div v-if="jobsStatus === 'pending'" class="grid grid-cols-1 gap-4 md:grid-cols-2">
            <USkeleton v-for="n in 4" :key="n" class="h-44 rounded-2xl" />
          </div>

          <!-- Empty Fallback CTA -->
          <div
            v-else-if="featuredJobs.length === 0"
            class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-default bg-default px-4 py-12 text-center"
          >
            <UIcon name="i-mdi-briefcase-plus-outline" class="size-11 text-primary" />
            <h3 class="text-base font-bold text-highlighted">Hiring for your business?</h3>
            <p class="max-w-md text-xs text-muted">
              Publish your open roles on Trove and receive candidate CVs directly in your Employer
              Hub.
            </p>
            <UButton
              to="/users/jobs/manage/post"
              color="primary"
              variant="solid"
              label="Post the First Role"
              class="mt-2 rounded-full font-bold"
            />
          </div>

          <!-- Featured Jobs Grid (2x2) -->
          <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2">
            <NuxtLink
              v-for="job in featuredJobs"
              :key="job.id"
              :to="`/jobs/${job.slug}`"
              class="group flex flex-col justify-between rounded-2xl border border-default bg-default p-5 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
            >
              <div class="space-y-3">
                <div class="flex items-center gap-3">
                  <UAvatar
                    :src="job.company_logo_url || undefined"
                    :alt="job.company_name || 'Employer'"
                    size="lg"
                    class="shrink-0 rounded-xl"
                  />
                  <div class="min-w-0 flex-1 flex justify-between items-start">
                    <div class="">
                      <h3
                        class="truncate text-base font-bold text-highlighted group-hover:text-primary"
                      >
                        {{ job.title }}
                      </h3>
                      <div class="flex gap-1">
                        <p class="truncate text-xs text-muted">
                          {{ job.company_name }}
                        </p>
                        <UBadge
                          color="success"
                          variant="soft"
                          size="xs"
                          icon="i-mdi-account-group-outline"
                          :label="formatJobOpenings(job)"
                        />
                      </div>
                    </div>
                    <UBadge
                      :color="getJobListingStatusBadge(job.status).color"
                      variant="subtle"
                      size="xs"
                      :icon="getJobListingStatusBadge(job.status).icon"
                      :label="getJobListingStatusBadge(job.status).label"
                    />
                  </div>
                </div>

                <div class="flex flex-wrap gap-1.5">
                  <UBadge color="primary" variant="subtle" size="xs">
                    {{ getJobTypeLabel(job.job_type) }}
                  </UBadge>
                  <UBadge color="accent" variant="subtle" size="xs">
                    {{ getWorkModeLabel(job.work_mode) }}
                  </UBadge>
                  <UBadge color="neutral" variant="outline" size="xs">
                    {{ getJobCategoryLabel(job.category) }}
                  </UBadge>
                </div>
              </div>

              <div>
                <USeparator class="my-3.5" />
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div class="flex items-center gap-1 text-muted">
                    <UIcon name="i-mdi-map-marker-outline" class="size-4 text-primary" />
                    <span>{{ [job.city, job.state].filter(Boolean).join(', ') || 'Nigeria' }}</span>
                  </div>

                  <span class="font-bold text-success">{{ formatJobSalary(job) }}</span>
                </div>
              </div>
            </NuxtLink>
          </div>
        </section>

        <USeparator />

        <!-- WHY TROVE ECOSYSTEM STRIP -->
        <section class="mx-auto max-w-6xl px-4 py-14 sm:py-20">
          <div class="mb-8 text-center">
            <p class="text-xs font-extrabold tracking-widest text-primary uppercase">WHY TROVE</p>
            <h2 class="mt-1 text-2xl font-extrabold text-highlighted sm:text-3xl">
              Designed around your everyday life.
            </h2>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div class="space-y-2 rounded-2xl border border-default bg-default p-6">
              <UIcon name="i-mdi-account-check-outline" class="size-8 text-primary" />
              <h3 class="text-base font-bold text-highlighted">One Unified Account</h3>
              <p class="text-sm leading-relaxed text-muted">
                Use a single profile to order products, reserve vehicles, and submit job
                applications seamlessly.
              </p>
            </div>

            <div class="space-y-2 rounded-2xl border border-default bg-default p-6">
              <UIcon name="i-mdi-shield-check-outline" class="size-8 text-success" />
              <h3 class="text-base font-bold text-highlighted">Verified Merchants & Employers</h3>
              <p class="text-sm leading-relaxed text-muted">
                Every store, fleet owner, and hiring company goes through verification so you can
                transact with confidence.
              </p>
            </div>

            <div class="space-y-2 rounded-2xl border border-default bg-default p-6">
              <UIcon name="i-mdi-lightning-bolt-outline" class="size-8 text-accent" />
              <h3 class="text-base font-bold text-highlighted">Fast Local Fulfillment</h3>
              <p class="text-sm leading-relaxed text-muted">
                Built for local convenience with nationwide delivery, flexible pickup, and direct
                employer responses.
              </p>
            </div>
          </div>
        </section>

        <!-- MERCHANT & EMPLOYER FLYWHEEL BANNER -->
        <section class="mx-auto max-w-6xl px-4 pb-16">
          <div class="rounded-3xl bg-slate-800 p-6 text-white sm:p-10 dark:bg-slate-900">
            <div class="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
              <div class="space-y-2 lg:col-span-8">
                <UBadge color="primary" variant="subtle" class="font-bold">
                  FOR BUSINESSES, FLEET OWNERS & EMPLOYERS
                </UBadge>

                <h2 class="text-2xl font-extrabold sm:text-3xl">
                  Sell products, list rentals, or hire talent from one dashboard.
                </h2>

                <p class="text-sm text-slate-300 sm:text-base">
                  Register once as a Trove Merchant to manage retail inventory, vehicle & equipment
                  bookings, and job applicants in a single workspace.
                </p>
              </div>

              <div class="flex lg:col-span-4 lg:justify-end">
                <UButton
                  size="xl"
                  color="primary"
                  variant="solid"
                  label="Open Merchant Account"
                  trailing-icon="i-mdi-arrow-right"
                  :href="`${sellerUrl}/login?tab=signup`"
                  class="rounded-full px-6 font-bold"
                />
              </div>
            </div>
          </div>
        </section>
      </main>

      <USeparator />

      <!-- FOOTER -->
      <footer class="bg-default px-4 py-10">
        <div class="mx-auto max-w-6xl">
          <div class="grid grid-cols-2 gap-8 md:grid-cols-12">
            <div class="col-span-2 space-y-3 md:col-span-4">
              <img src="/icons/light-logo.png" alt="Trove" class="h-11 w-auto dark:hidden" />
              <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-11 w-auto dark:block" />
              <p class="text-sm text-muted">
                Your all-in-one marketplace for retail shopping, vehicle & equipment rentals, and
                career opportunities.
              </p>
            </div>

            <div class="space-y-2 text-sm md:col-span-3">
              <div class="font-bold text-highlighted">Explore</div>
              <div class="flex flex-col gap-1.5 text-muted">
                <NuxtLink to="/retail" class="hover:text-primary">Shop Retail</NuxtLink>
                <NuxtLink to="/rentals" class="hover:text-primary">Rental Services</NuxtLink>
                <NuxtLink to="/kitchen" class="hover:text-primary">Kitchen</NuxtLink>
                <NuxtLink to="/jobs" class="hover:text-primary">Job Board</NuxtLink>
                <NuxtLink to="/stores" class="hover:text-primary">Verified Stores</NuxtLink>
              </div>
            </div>

            <div class="space-y-2 text-sm md:col-span-2">
              <div class="font-bold text-highlighted">Account</div>
              <div class="flex flex-col gap-1.5 text-muted">
                <NuxtLink to="/users" class="hover:text-primary">Sign In</NuxtLink>
                <NuxtLink to="/wishlist" class="hover:text-primary">Wishlist</NuxtLink>
                <NuxtLink to="/users/orders" class="hover:text-primary">My Orders</NuxtLink>
              </div>
            </div>

            <div class="space-y-2 text-sm md:col-span-3">
              <div class="font-bold text-highlighted">For Business</div>
              <div class="flex flex-col gap-1.5 text-muted">
                <a :href="sellerUrl" class="hover:text-primary">Trove Seller Center</a>
                <a href="mailto:support@trove.com" class="hover:text-primary">Contact Support</a>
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
