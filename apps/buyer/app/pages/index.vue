<script setup lang="ts">
type PillarTab = 'retail' | 'kitchen' | 'rentals' | 'jobs'

definePageMeta({
  layout: false
})

useSeoMeta({
  title: 'Trove — Shop, Dine, Rent & Hire in One Ecosystem',
  description:
    'Order hot meals, shop verified stores, rent vehicles and equipment, or apply to verified local employers — all with a single Trove account.'
})

const sellerUrl = computed(() => useRuntimeConfig().public.sellerUrl.replace(/\/$/, ''))

const mobileDrawerOpen = ref(false)
const activeTab = ref<PillarTab>('retail')
const searchQuery = ref('')
const searchScope = ref<PillarTab>('retail')

const scopeOptions = [
  { label: 'Retail Shop', value: 'retail' },
  { label: 'Kitchen & Food', value: 'kitchen' },
  { label: 'Rentals', value: 'rentals' },
  { label: 'Jobs', value: 'jobs' }
]

const navigation = [
  { label: 'Shop', to: '/retail', icon: 'i-mdi-shopping-outline' },
  { label: 'Kitchen', to: '/kitchen', icon: 'i-mdi-silverware-fork-knife' },
  { label: 'Rentals', to: '/rentals', icon: 'i-mdi-car-key' },
  { label: 'Jobs', to: '/jobs', icon: 'i-mdi-briefcase-outline' },
  { label: 'Stores', to: '/stores', icon: 'i-mdi-storefront-outline' }
]

function handleHeroSearch() {
  const q = searchQuery.value.trim()
  const basePath =
    searchScope.value === 'retail'
      ? '/shop'
      : searchScope.value === 'kitchen'
        ? '/kitchen'
        : searchScope.value === 'rentals'
          ? '/rentals'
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
      '6-digit PIN escrow buyer protection'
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
  kitchen: {
    badge: 'TROVE KITCHEN & CATERING',
    color: 'warning' as const,
    iconBg: 'bg-warning text-white',
    title: 'Freshly cooked meals, swallows & event platters delivered hot.',
    description:
      'Order instant daily meals or pre-book event catering platters from verified local kitchens—customized with your favorite swallows, proteins, and takeaway packaging.',
    highlights: [
      'Instant hot meals & pre-order catering platters',
      'Custom swallows, proteins & takeaway packaging',
      'Road-distance pricing & PIN-protected Trove dispatch'
    ],
    ctaLabel: 'Order From Kitchen',
    ctaTo: '/kitchen',
    preview: {
      tag: '25 MINS PREP',
      tagColor: 'warning' as const,
      iconBg: 'bg-warning text-white',
      icon: 'i-mdi-silverware-fork-knife',
      title: 'Smoky Party Jollof & Peppered Chicken',
      subtitle: 'Ikeja GRA, Lagos • Custom Swallow & Pack Options',
      meta: '4.9 ★ (112 orders) • Trove Hot Dispatch',
      price: '₦4,500',
      oldPrice: '₦5,200',
      actionLabel: 'Customize Meal'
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
  { default: () => ({ sponsoredItems: [], sponsoredRentals: [], sponsoredDishes: [] }) }
)

const featuredMarketplaceAds = computed(() => {
  const featuredItems = landingAds.value.sponsoredItems.filter(a => a.tier === 'featured')
  const featuredRentals = landingAds.value.sponsoredRentals.filter(a => a.tier === 'featured')
  const featuredDishes = (landingAds.value.sponsoredDishes ?? []).filter(a => a.tier === 'featured')

  const itemsPool =
    featuredItems.length > 0 ? featuredItems : landingAds.value.sponsoredItems.slice(0, 4)
  const rentalsPool =
    featuredRentals.length > 0 ? featuredRentals : landingAds.value.sponsoredRentals.slice(0, 2)
  const dishesPool =
    featuredDishes.length > 0
      ? featuredDishes
      : (landingAds.value.sponsoredDishes ?? []).slice(0, 4)

  return {
    items: itemsPool.slice(0, 4),
    rentals: rentalsPool.slice(0, 2),
    dishes: dishesPool.slice(0, 4)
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

const isScrolled = ref(false)

function handleScroll() {
  isScrolled.value = window.scrollY > 24
}

onMounted(() => {
  window.addEventListener('scroll', handleScroll, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', handleScroll)
})

const heroWords = ['Shop.', 'Dine.', 'Rent.', 'Hire.', 'Thrive.']
const activeWordIndex = ref(0)
const currentHeroWord = computed(() => heroWords[activeWordIndex.value] ?? 'Shop.')

let cycleTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  cycleTimer = setInterval(() => {
    activeWordIndex.value = (activeWordIndex.value + 1) % heroWords.length
  }, 3000)
})

onBeforeUnmount(() => {
  if (cycleTimer) {
    clearInterval(cycleTimer)
  }
})
</script>

<template>
  <UApp>
    <PwaInstallBanner app-name="Trove e-Market" />
    <div class="min-h-dvh overflow-x-clip bg-default pb-20 text-default md:pb-0">
      <div
        class="fixed inset-x-0 top-0 z-50 flex h-8 items-center justify-center gap-2 bg-slate-950 px-3 text-[13px] font-medium text-white"
      >
        <span class="hidden text-slate-300 sm:inline">Own a store, kitchen, or rental fleet?</span>
        <a
          :href="sellerUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1 font-bold text-primary transition hover:underline"
        >
          <UIcon name="i-mdi-storefront-outline" class="size-3.5" />
          <span>Sell or Open a Kitchen on Trove →</span>
        </a>
      </div>

      <!-- 2. Main Frosted Glass Header (starts cleanly at top-8 right below the strip) -->
      <header
        class="fixed inset-x-0 top-8 z-40 h-16 transition-all duration-300"
        :class="
          isScrolled
            ? 'border-b border-default bg-default/90 shadow-xs backdrop-blur-md'
            : 'bg-default/75 backdrop-blur-md'
        "
      >
        <div class="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4">
          <NuxtLink to="/" class="inline-flex shrink-0 items-center">
            <img src="/icons/light-logo.png" alt="Trove" class="h-10 w-auto dark:hidden" />
            <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-10 w-auto dark:block" />
          </NuxtLink>

          <div class="hidden items-center gap-1 md:flex">
            <UButton
              v-for="item in navigation"
              :key="item.label"
              :to="item.to"
              size="md"
              color="neutral"
              variant="ghost"
              :icon="item.icon"
              :label="item.label"
              class="font-semibold"
            />
            <DarkModeSwitch color="neutral" variant="ghost" />
            <BuyerAccountMenu />
          </div>

          <div class="flex items-center gap-1.5 md:hidden">
            <BuyerAccountMenu />
            <DarkModeSwitch color="neutral" variant="ghost" size="md" />
            <UButton
              size="md"
              color="neutral"
              variant="outline"
              icon="i-mdi-menu"
              aria-label="Open menu"
              class="rounded-xl"
              @click="mobileDrawerOpen = true"
            />
          </div>
        </div>
      </header>

      <USlideover v-model:open="mobileDrawerOpen" title="Explore Trove" side="right">
        <template #body>
          <div class="flex h-full flex-col justify-between gap-6">
            <nav class="flex flex-col gap-2">
              <NuxtLink
                v-for="item in navigation"
                :key="item.label"
                :to="item.to"
                class="flex min-h-12 items-center gap-3.5 rounded-2xl border border-default bg-elevated/40 px-4 py-3 text-base font-bold text-highlighted transition active:scale-[0.99]"
                @click="mobileDrawerOpen = false"
              >
                <UIcon :name="item.icon" class="size-6 text-primary" />
                <span>{{ item.label }}</span>
              </NuxtLink>
            </nav>

            <div class="flex flex-col gap-3 border-t border-default pt-4">
              <BuyerAccountMenu />
              <UButton
                block
                size="lg"
                color="primary"
                variant="solid"
                label="Open a Seller / Kitchen Account"
                :href="`${sellerUrl}/login?tab=signup`"
                class="rounded-full font-bold"
              />
            </div>
          </div>
        </template>
      </USlideover>

      <main>
        <section
          class="relative flex min-h-[85dvh] items-center overflow-hidden border-b border-default bg-cover bg-center pt-24 pb-12 sm:pt-32 sm:pb-16"
          style="background-image: url('/images/hero-bg.jpeg')"
        >
          <!-- Theme-Aware Gradient Overlay so photo shines through while text stays crisp -->
          <div
            class="pointer-events-none absolute inset-0 bg-linear-to-b from-slate-950/55 via-default/45 to-default dark:from-slate-950/75 dark:via-slate-950/55 dark:to-default"
          />

          <div class="relative z-10 mx-auto w-full max-w-6xl px-4">
            <div class="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
              <!-- Left Column: Frosted Hero Copy + Mobile-Friendly Stacked Search -->
              <div class="space-y-5 text-left lg:col-span-7">
                <div
                  class="rounded-3xl border border-default/80 bg-default/75 p-5 shadow-xl backdrop-blur-md sm:p-7 mt-6 sm:mt-0"
                >
                  <UBadge
                    color="primary"
                    variant="solid"
                    size="md"
                    class="rounded-full px-3.5 py-1 text-xs font-extrabold tracking-wider uppercase"
                  >
                    ONE ACCOUNT • FOUR WAYS TO CONNECT
                  </UBadge>

                  <h1
                    class="font-display mt-3 text-4xl font-extrabold tracking-tight text-highlighted sm:text-5xl lg:text-6xl"
                  >
                    One Ecosystem.
                    <span class="mt-1 block">
                      Built to
                      <span :key="currentHeroWord" class="hero-gradient-text inline-block">
                        {{ currentHeroWord }}
                      </span>
                    </span>
                  </h1>

                  <p class="mt-3 max-w-xl text-sm leading-relaxed text-default sm:text-base">
                    Order hot meals delivered by Trove Riders, shop verified stores with 6-digit PIN
                    escrow, rent cars & equipment, or land your next job across Nigeria.
                  </p>
                </div>

                <div
                  class="rounded-2xl border border-default bg-default/95 p-2 shadow-xl backdrop-blur-md sm:rounded-3xl sm:p-2.5"
                >
                  <form
                    class="flex flex-col gap-2 sm:flex-row sm:items-center"
                    @submit.prevent="handleHeroSearch"
                  >
                    <USelect
                      v-model="searchScope"
                      :items="scopeOptions"
                      size="lg"
                      variant="soft"
                      class="w-full font-bold sm:w-40 sm:shrink-0"
                    />
                    <UInput
                      v-model="searchQuery"
                      size="lg"
                      color="neutral"
                      variant="outline"
                      class="flex-1"
                      :placeholder="
                        searchScope === 'retail'
                          ? 'Search phones, fashion, home gear...'
                          : searchScope === 'kitchen'
                            ? 'Search jollof, amala, grills, catering...'
                            : searchScope === 'rentals'
                              ? 'Search cars, bikes, event gear...'
                              : 'Search job titles, companies...'
                      "
                    />
                    <UButton
                      type="submit"
                      size="lg"
                      color="primary"
                      variant="solid"
                      icon="i-mdi-magnify"
                      label="Search"
                      class="w-full justify-center rounded-xl px-6 font-bold sm:w-auto"
                    />
                  </form>
                </div>
              </div>

              <!-- Right Column: 2x2 Bento Vertical Launcher -->
              <div class="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-5">
                <NuxtLink
                  to="/retail"
                  class="group flex min-h-32 flex-col justify-between rounded-3xl border border-default bg-default/95 p-4 shadow-lg backdrop-blur-md transition hover:-translate-y-0.5 hover:border-primary hover:shadow-xl sm:p-5"
                  @mouseenter="selectPillar('retail')"
                >
                  <span
                    class="grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-white"
                  >
                    <UIcon name="i-mdi-shopping-outline" class="size-6" />
                  </span>
                  <div class="mt-4">
                    <div class="flex items-center justify-between">
                      <span class="text-base font-extrabold text-highlighted">Retail Shop</span>
                      <UIcon name="i-mdi-arrow-top-right" class="size-4 text-muted" />
                    </div>
                    <p class="mt-0.5 text-xs text-muted">Verified stores & escrow</p>
                  </div>
                </NuxtLink>

                <NuxtLink
                  to="/kitchen"
                  class="group flex min-h-32 flex-col justify-between rounded-3xl border border-default bg-default/95 p-4 shadow-lg backdrop-blur-md transition hover:-translate-y-0.5 hover:border-warning hover:shadow-xl sm:p-5"
                  @mouseenter="selectPillar('kitchen')"
                >
                  <span
                    class="grid size-11 place-items-center rounded-2xl bg-warning/15 text-warning transition group-hover:bg-warning group-hover:text-white"
                  >
                    <UIcon name="i-mdi-silverware-fork-knife" class="size-6" />
                  </span>
                  <div class="mt-4">
                    <div class="flex items-center justify-between">
                      <span class="text-base font-extrabold text-highlighted">Kitchen</span>
                      <UIcon name="i-mdi-arrow-top-right" class="size-4 text-muted" />
                    </div>
                    <p class="mt-0.5 text-xs text-muted">Hot meals & event platters</p>
                  </div>
                </NuxtLink>

                <NuxtLink
                  to="/rentals"
                  class="group flex min-h-32 flex-col justify-between rounded-3xl border border-default bg-default/95 p-4 shadow-lg backdrop-blur-md transition hover:-translate-y-0.5 hover:border-accent hover:shadow-xl sm:p-5"
                  @mouseenter="selectPillar('rentals')"
                >
                  <span
                    class="grid size-11 place-items-center rounded-2xl bg-accent/15 text-accent transition group-hover:bg-accent group-hover:text-white"
                  >
                    <UIcon name="i-mdi-car-key" class="size-6" />
                  </span>
                  <div class="mt-4">
                    <div class="flex items-center justify-between">
                      <span class="text-base font-extrabold text-highlighted">Rentals</span>
                      <UIcon name="i-mdi-arrow-top-right" class="size-4 text-muted" />
                    </div>
                    <p class="mt-0.5 text-xs text-muted">Cars, bikes & equipment</p>
                  </div>
                </NuxtLink>

                <NuxtLink
                  to="/jobs"
                  class="group flex min-h-32 flex-col justify-between rounded-3xl border border-default bg-default/95 p-4 shadow-lg backdrop-blur-md transition hover:-translate-y-0.5 hover:border-indigo-500 hover:shadow-xl sm:p-5"
                  @mouseenter="selectPillar('jobs')"
                >
                  <span
                    class="grid size-11 place-items-center rounded-2xl bg-indigo-500/10 text-indigo-600 transition group-hover:bg-indigo-600 group-hover:text-white dark:text-indigo-400"
                  >
                    <UIcon name="i-mdi-briefcase-outline" class="size-6" />
                  </span>
                  <div class="mt-4">
                    <div class="flex items-center justify-between">
                      <span class="text-base font-extrabold text-highlighted">Job Board</span>
                      <UIcon name="i-mdi-arrow-top-right" class="size-4 text-muted" />
                    </div>
                    <p class="mt-0.5 text-xs text-muted">Full-time & contract roles</p>
                  </div>
                </NuxtLink>
              </div>
            </div>
          </div>
        </section>
        <section class="mx-auto max-w-6xl px-4 py-12 sm:py-20">
          <div class="mb-6 grid grid-cols-2 gap-2 sm:flex sm:justify-center sm:gap-2">
            <UButton
              v-for="tab in [
                { key: 'retail', label: 'Retail Shop', icon: 'i-mdi-shopping-outline' },
                { key: 'kitchen', label: 'Kitchen & Food', icon: 'i-mdi-silverware-fork-knife' },
                { key: 'rentals', label: 'Rentals', icon: 'i-mdi-car-key' },
                { key: 'jobs', label: 'Job Board', icon: 'i-mdi-briefcase-outline' }
              ]"
              :key="tab.key"
              size="lg"
              :color="activeTab === tab.key ? 'primary' : 'neutral'"
              :variant="activeTab === tab.key ? 'solid' : 'outline'"
              :icon="tab.icon"
              :label="tab.label"
              class="justify-center rounded-2xl font-bold"
              @click="selectPillar(tab.key as PillarTab)"
            />
          </div>

          <div class="rounded-3xl border border-default bg-default p-6 shadow-sm sm:p-10">
            <div class="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <div class="space-y-4 lg:col-span-6">
                <UBadge
                  :color="activePillar.color"
                  variant="solid"
                  size="md"
                  class="px-3 py-1 text-xs font-bold tracking-wider"
                >
                  {{ activePillar.badge }}
                </UBadge>

                <h2 class="text-2xl leading-snug font-extrabold text-highlighted sm:text-3xl">
                  {{ activePillar.title }}
                </h2>

                <p class="text-sm leading-relaxed text-muted sm:text-base">
                  {{ activePillar.description }}
                </p>

                <ul class="space-y-2.5 pt-1">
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
                    size="xl"
                    :color="activePillar.color"
                    variant="solid"
                    :label="activePillar.ctaLabel"
                    trailing-icon="i-mdi-arrow-right"
                    :to="activePillar.ctaTo"
                    class="w-full justify-center rounded-full px-7 font-bold sm:w-auto"
                  />
                </div>
              </div>

              <div class="lg:col-span-6">
                <div
                  class="mx-auto max-w-md rounded-3xl border border-default bg-elevated/50 p-5 shadow-md sm:p-6"
                >
                  <div class="mb-4 flex items-center justify-between">
                    <UBadge
                      :color="activePillar.preview.tagColor"
                      variant="solid"
                      size="sm"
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
                      size="md"
                      :color="activePillar.preview.tagColor"
                      variant="solid"
                      :label="activePillar.preview.actionLabel"
                      :to="activePillar.ctaTo"
                      class="rounded-full px-5 font-bold"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section
          v-if="
            featuredMarketplaceAds.items.length > 0 ||
            featuredMarketplaceAds.dishes.length > 0 ||
            featuredMarketplaceAds.rentals.length > 0
          "
          class="mx-auto max-w-6xl space-y-6 px-4 pb-14 sm:pb-20"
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
                Promoted Deals, Meals & Rentals
              </h2>
            </div>

            <div class="flex flex-wrap gap-2">
              <UButton
                to="/retail"
                color="neutral"
                variant="outline"
                size="md"
                label="Shop All"
                class="rounded-full"
              />
              <UButton
                to="/kitchen"
                color="neutral"
                variant="outline"
                size="md"
                label="Kitchen Menu"
                class="rounded-full"
              />
            </div>
          </div>

          <div
            v-if="featuredMarketplaceAds.items.length > 0"
            class="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-4"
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
              <ViewsItemCard :item="ad.item" class="h-full" />
            </div>
          </div>

          <div
            v-if="featuredMarketplaceAds.dishes.length > 0"
            class="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-4"
          >
            <NuxtLink
              v-for="ad in featuredMarketplaceAds.dishes"
              :key="ad.adId"
              to="/kitchen"
              class="flex flex-col justify-between overflow-hidden rounded-2xl border border-warning/40 bg-default transition hover:shadow-md"
              @click="trackAdClick(ad.adId)"
            >
              <div>
                <div class="relative h-40 w-full bg-muted">
                  <img
                    :src="ad.dish.images?.[0] || '/store/bg-1.jpg'"
                    :alt="ad.dish.name"
                    class="size-full object-cover"
                  />
                  <UBadge
                    color="warning"
                    variant="solid"
                    size="xs"
                    label="Sponsored Meal"
                    class="absolute top-3 left-3 font-bold"
                  />
                </div>
                <div class="space-y-1 p-4">
                  <div class="truncate text-xs font-semibold text-primary">
                    {{ ad.dish.sellers?.business_name }}
                  </div>
                  <h3 class="line-clamp-1 text-sm font-bold text-highlighted">
                    {{ ad.dish.name }}
                  </h3>
                </div>
              </div>
              <div class="flex items-center justify-between border-t border-default px-4 py-3">
                <span class="text-sm font-extrabold text-primary">
                  {{ usePriceFormatter(Number(ad.dish.price)) }}
                </span>
                <span class="text-xs font-bold text-highlighted">Order →</span>
              </div>
            </NuxtLink>
          </div>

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
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <UButton
                to="/users/jobs/manage/post"
                size="md"
                color="neutral"
                variant="outline"
                icon="i-mdi-plus"
                label="Post a Job"
                class="rounded-full"
              />
              <UButton
                to="/jobs"
                size="md"
                color="primary"
                variant="solid"
                label="View All Jobs"
                trailing-icon="i-mdi-arrow-right"
                class="rounded-full font-bold"
              />
            </div>
          </div>

          <div
            v-if="featuredJobs.length === 0"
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
              size="md"
              color="primary"
              variant="solid"
              label="Post the First Role"
              class="mt-2 rounded-full font-bold"
            />
          </div>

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
                  <div class="flex min-w-0 flex-1 items-start justify-between gap-2">
                    <div class="min-w-0">
                      <h3
                        class="truncate text-base font-bold text-highlighted group-hover:text-primary"
                      >
                        {{ job.title }}
                      </h3>
                      <div class="flex flex-wrap items-center gap-1.5">
                        <p class="truncate text-xs text-muted">{{ job.company_name }}</p>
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
        <section class="mx-auto max-w-6xl px-4 pb-16">
          <div class="rounded-3xl bg-slate-900 p-6 text-white sm:p-10">
            <div class="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
              <div class="space-y-2 lg:col-span-8">
                <UBadge color="primary" variant="subtle" class="font-bold">
                  FOR STORES, KITCHENS, FLEETS & EMPLOYERS
                </UBadge>
                <h2 class="text-2xl font-extrabold sm:text-3xl">
                  Sell products, run a kitchen, list rentals, or hire talent in one workspace.
                </h2>
                <p class="text-sm text-slate-300 sm:text-base">
                  Register once as a Trove Merchant to manage orders, menus, bookings, and job
                  applicants from a single dashboard.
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
                  class="w-full justify-center rounded-full px-6 font-bold sm:w-auto"
                />
              </div>
            </div>
          </div>
        </section>
      </main>

      <USeparator />

      <AppFooter />

      <nav
        aria-label="Mobile primary navigation"
        class="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-default bg-default/95 backdrop-blur-md md:hidden"
      >
        <NuxtLink
          to="/"
          class="flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold text-primary"
        >
          <UIcon name="i-mdi-home" class="size-5" />
          <span>Home</span>
        </NuxtLink>
        <NuxtLink
          to="/retail"
          class="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-muted hover:text-primary"
        >
          <UIcon name="i-mdi-shopping-outline" class="size-5" />
          <span>Shop</span>
        </NuxtLink>
        <NuxtLink
          to="/kitchen"
          class="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-muted hover:text-primary"
        >
          <UIcon name="i-mdi-silverware-fork-knife" class="size-5" />
          <span>Kitchen</span>
        </NuxtLink>
        <NuxtLink
          to="/rentals"
          class="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-muted hover:text-primary"
        >
          <UIcon name="i-mdi-car-key" class="size-5" />
          <span>Rentals</span>
        </NuxtLink>
        <NuxtLink
          to="/jobs"
          class="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-muted hover:text-primary"
        >
          <UIcon name="i-mdi-briefcase-outline" class="size-5" />
          <span>Jobs</span>
        </NuxtLink>
      </nav>
    </div>
  </UApp>
</template>
