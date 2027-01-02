<script setup lang="ts">
type PillarTab = 'retail' | 'kitchen' | 'rentals' | 'jobs'

definePageMeta({
  middleware: ['reset-page-title']
})

useSeoMeta({
  title: 'Trove — Shop, Dine, Rent & Hire in One Ecosystem',
  description:
    'Order hot meals, shop verified stores, rent vehicles and equipment, or apply to verified local employers — all with a single Trove account.'
})

const sellerUrl = computed(() =>
  String(useRuntimeConfig().public.sellerUrl || '').replace(/\/$/, '')
)

const heroBgImages = [
  '/images/hero-bg.jpeg',
  '/images/lagos-gen-1.png',
  '/images/lagos-gen-2.png',
  // '/images/lagos-gen-3.png',
  '/images/lagos.jpeg',
  '/images/lagos-2.jpeg',
  '/images/lagos-3.jpeg',
  '/images/lagos-4.jpeg',
  '/images/lagos-5.jpeg'
]

const activeBgIndex = ref(0)
let bgCycleTimer: ReturnType<typeof setInterval> | null = null

const activeTab = ref<PillarTab>('retail')
const searchQuery = ref('')
const searchScope = ref<PillarTab>('retail')

const scopeOptions = [
  { label: 'Retail Shop', value: 'retail' },
  { label: 'Kitchen & Food', value: 'kitchen' },
  { label: 'Rentals', value: 'rentals' },
  { label: 'Jobs', value: 'jobs' }
]

const quickSearchTags: Record<PillarTab, string[]> = {
  retail: ['Phones', 'Sneakers', 'Watches', 'Laptops'],
  kitchen: ['Jollof Rice', 'Amala', 'Grilled Fish', 'Platters'],
  rentals: ['Apartment', 'SUV', 'Generator', 'Sound System', 'Machines'],
  jobs: ['Sales', 'Hospitality', 'Driver', 'Remote']
}

function handleHeroSearch(presetTerm?: string) {
  const q = (presetTerm ?? searchQuery.value).trim()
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
    title: 'Freshly cooked meals & event platters delivered hot.',
    description:
      'Order instant daily meals or pre-book event catering platters from verified local kitchens—customized with your favorite sides, proteins, and takeaway packaging.',
    highlights: [
      'Instant hot meals & pre-order catering platters',
      'Custom sides, proteins & takeaway packaging',
      'Distance-based pricing & PIN-protected Trove dispatch'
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
      oldPrice: '₦4,350',
      actionLabel: 'Customize Meal'
    }
  },
  rentals: {
    badge: 'RENTAL SERVICES',
    color: 'accent' as const,
    iconBg: 'bg-accent text-white',
    title: 'Rent apartments, houses, vehicles & equipment on demand.',
    description:
      'Need a furnished short-let apartment, a family house, or equipment for a project? Book directly from verified local hosts with clear daily, monthly, or yearly rates and zero hidden fees.',
    highlights: [
      'Serviced apartments, short-lets, houses, cars & event gear',
      'Flexible daily, weekly, monthly & yearly lease options',
      'Verified hosts & escrow-protected security deposits'
    ],
    ctaLabel: 'Browse Rentals',
    ctaTo: '/rentals',
    preview: {
      tag: 'AVAILABLE TODAY',
      tagColor: 'accent' as const,
      iconBg: 'bg-accent text-white',
      icon: 'i-mdi-home-city-outline',
      title: '2-Bedroom Serviced Apartment',
      subtitle: 'Lekki Phase 1, Lagos • 24/7 Power, Wi-Fi & Security',
      meta: '4.9 ★ (42 stays) • Instant Confirmation',
      price: '₦55,000 / night',
      oldPrice: '',
      actionLabel: 'Check Dates'
    }
  },

  jobs: {
    badge: 'CAREERS & HIRING',
    color: 'secondary' as const,
    iconBg: 'bg-secondary text-white',
    title: 'Find your next role with trusted employers.',
    description:
      'Explore full-time, part-time, and contract opportunities across growing businesses. Apply in seconds using your Trove profile and track your application status.',
    highlights: [
      'Verified local & remote employers across Nigeria',
      'Clear salary ranges & flexible work modes',
      'One-click CV upload & status tracking'
    ],
    ctaLabel: 'Find Open Jobs',
    ctaTo: '/jobs',
    preview: {
      tag: 'FEATURED ROLE',
      tagColor: 'secondary' as const,
      iconBg: 'bg-secondary text-white',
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

const { data: featuredJobs } = await useAsyncData(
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

const { data: livePillarSamples } = await useAsyncData(
  'landing-pillar-samples',
  async () => {
    const [itemRes, dishRes, rentalRes] = await Promise.all([
      supabase
        .from('items')
        .select('name, slug, price, discount_percent, images, rating, review_count')
        .eq('published', true)
        .gt('qty_in_store', 0)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('kitchen_menu_items')
        .select('name, price, images, prep_minutes, sellers(business_name, city, state)')
        .eq('is_available', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('rental_listings')
        .select('title, slug, category, rate_amount, rate_unit, city, state, images')
        .eq('published', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
    ])

    return {
      item: itemRes.data ?? null,
      dish: dishRes.data ?? null,
      rental: rentalRes.data ?? null
    }
  },
  { default: () => ({ item: null, dish: null, rental: null }) }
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

const activePillar = computed(() => {
  const base = pillars[activeTab.value]
  const live = livePillarSamples.value

  if (activeTab.value === 'retail' && live?.item) {
    const basePrice = Number(live.item.price ?? 0)
    const discounted = applyItemDiscount(basePrice, live.item.discount_percent)
    return {
      ...base,
      preview: {
        ...base.preview,
        image: live.item.images?.[0] || '',
        title: live.item.name,
        subtitle: 'Verified Store • Ready to Dispatch',
        meta:
          (live.item.review_count ?? 0) > 0
            ? `${Number(live.item.rating ?? 5).toFixed(1)} ★ (${live.item.review_count} reviews) • In Stock`
            : 'Verified Listing • In Stock',
        price: usePriceFormatter(discounted),
        oldPrice: Number(live.item.discount_percent ?? 0) > 0 ? usePriceFormatter(basePrice) : '',
        actionTo: `/${live.item.slug}`
      }
    }
  }

  if (activeTab.value === 'kitchen' && live?.dish) {
    const seller = live.dish.sellers as {
      business_name?: string
      city?: string
      state?: string
    } | null
    return {
      ...base,
      preview: {
        ...base.preview,
        tag: live.dish.prep_minutes ? `${live.dish.prep_minutes} MINS PREP` : 'FRESH MEAL',
        image: live.dish.images?.[0] || '',
        title: live.dish.name,
        subtitle:
          [seller?.business_name, seller?.city, seller?.state].filter(Boolean).join(' • ') ||
          'Trove Kitchen',
        meta: 'Hot Dispatch • PIN Escrow Protected',
        price: usePriceFormatter(Number(live.dish.price ?? 0)),
        oldPrice: '',
        actionTo: '/kitchen'
      }
    }
  }

  if (activeTab.value === 'rentals' && live?.rental) {
    return {
      ...base,
      preview: {
        ...base.preview,
        image: live.rental.images?.[0] || '',
        title: live.rental.title,
        subtitle:
          [live.rental.city, live.rental.state].filter(Boolean).join(', ') || 'Verified Property',
        meta: `${live.rental.category.replace('_', ' ').toUpperCase()} • Instant Request`,
        price: `${usePriceFormatter(Number(live.rental.rate_amount ?? 0))} / ${live.rental.rate_unit}`,
        oldPrice: '',
        actionTo: `/rentals/${live.rental.slug}`
      }
    }
  }

  const firstJob = featuredJobs.value?.[0]
  if (activeTab.value === 'jobs' && firstJob) {
    return {
      ...base,
      preview: {
        ...base.preview,
        image: firstJob.company_logo_url || '',
        title: firstJob.title,
        subtitle: `${firstJob.company_name} • ${[firstJob.city, firstJob.state].filter(Boolean).join(', ') || 'Nigeria'}`,
        meta: `${getJobTypeLabel(firstJob.job_type)} • ${getWorkModeLabel(firstJob.work_mode)}`,
        price: formatJobSalary(firstJob),
        oldPrice: '',
        actionTo: `/jobs/${firstJob.slug}`
      }
    }
  }

  // Default fallback when the database table has no rows yet
  return {
    ...base,
    preview: {
      ...base.preview,
      image: '',
      actionTo: base.ctaTo
    }
  }
})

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

const { data: liveDiscoveryFeed } = await useAsyncData(
  'landing-mobile-discovery-feed',
  async () => {
    const [itemsRes, dishesRes] = await Promise.all([
      supabase
        .from('items')
        .select(
          'item_id, name, slug, price, discount_percent, images, rating, review_count, qty_in_store, seller_id'
        )
        .eq('published', true)
        .gt('qty_in_store', 0)
        .order('created_at', { ascending: false })
        .limit(8),
      supabase
        .from('kitchen_menu_items')
        .select(
          'id, name, price, images, prep_minutes, seller_id, sellers(business_name, city, state)'
        )
        .eq('is_available', true)
        .order('created_at', { ascending: false })
        .limit(8)
    ])

    return {
      items: itemsRes.data ?? [],
      dishes: dishesRes.data ?? []
    }
  },
  { default: () => ({ items: [], dishes: [] }) }
)

const heroWords = ['Shop.', 'Dine.', 'Rent.', 'Hire.', 'Thrive.']
const activeWordIndex = ref(0)
const currentHeroWord = computed(() => heroWords[activeWordIndex.value] ?? 'Shop.')

let cycleTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  cycleTimer = setInterval(() => {
    activeWordIndex.value = (activeWordIndex.value + 1) % heroWords.length
  }, 3000)

  for (const src of heroBgImages) {
    const img = new Image()
    img.src = src
  }

  bgCycleTimer = setInterval(() => {
    activeBgIndex.value = (activeBgIndex.value + 1) % heroBgImages.length
  }, 6000)
})

onBeforeUnmount(() => {
  if (cycleTimer) {
    clearInterval(cycleTimer)
  }

  if (bgCycleTimer) {
    clearInterval(bgCycleTimer)
  }
})
</script>
<template>
  <div class="overflow-x-clip">
    <MobileHomeDiscovery />
    <!-- FULL-BLEED ROTATING PHOTO HERO STAGE (Desktop Web >= md) -->
    <section
      class="relative hidden min-h-[82dvh] items-center overflow-hidden border-b border-default py-12 sm:py-20 md:flex"
    >
      <!-- Smooth Crossfade Background Stack -->
      <div
        v-for="(bgSrc, idx) in heroBgImages"
        :key="bgSrc"
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 bg-cover bg-center transition-opacity duration-1000 ease-in-out"
        :class="activeBgIndex === idx ? 'opacity-100' : 'opacity-0'"
        :style="{ backgroundImage: `url('${bgSrc}')` }"
      />

      <!-- Layered Editorial Scrim -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 bg-linear-to-b from-slate-950/35 via-slate-950/50 to-default"
      />

      <div class="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6">
        <div class="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <!-- Left Column (7 cols): Frosted Editorial Copy + Multi-Vertical Search Dock -->
          <div class="min-w-0 space-y-6 lg:col-span-7">
            <div
              class="rounded-3xl border border-white/15 bg-slate-950/55 p-6 text-white shadow-2xl backdrop-blur-xl sm:p-8"
            >
              <div
                class="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/20 px-4 py-1.5 text-xs font-extrabold tracking-wider text-white"
              >
                <span class="relative flex size-2">
                  <span
                    class="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-75"
                  />
                  <span class="relative inline-flex size-2 rounded-full bg-primary" />
                </span>
                <span>ONE ACCOUNT • FOUR WAYS TO CONNECT</span>
              </div>

              <h1
                class="font-display mt-4 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl lg:leading-[1.06]"
              >
                One Ecosystem.
                <span class="mt-1 block">
                  Built to
                  <span :key="currentHeroWord" class="inline-block text-primary">
                    {{ currentHeroWord }}
                  </span>
                </span>
              </h1>

              <p class="mt-3 max-w-xl text-sm leading-relaxed text-slate-200 sm:text-base">
                Order hot meals delivered by Trove Riders, shop verified stores with 6-digit PIN
                escrow, rent cars & stays, or land your next job across Nigeria.
              </p>

              <!-- 3 Trust Chips Inside Hero -->
              <div class="mt-5 flex flex-wrap items-center gap-4 text-xs font-bold text-slate-200">
                <span class="inline-flex items-center gap-1.5">
                  <UIcon name="i-mdi-shield-lock-outline" class="size-4 text-primary" />
                  <span>6-Digit PIN Escrow</span>
                </span>
                <span class="inline-flex items-center gap-1.5">
                  <UIcon name="i-mdi-check-decagram" class="size-4 text-primary" />
                  <span>Verified Merchants</span>
                </span>
                <span class="inline-flex items-center gap-1.5">
                  <UIcon name="i-mdi-moped-outline" class="size-4 text-warning" />
                  <span>Fast Rider Dispatch</span>
                </span>
              </div>
            </div>

            <!-- Sculpted Multi-Vertical Command Search Dock -->
            <div
              class="rounded-3xl border border-default bg-default/95 p-3.5 shadow-2xl backdrop-blur-xl sm:p-4"
            >
              <form
                class="flex flex-col gap-2.5 sm:flex-row sm:items-center"
                @submit.prevent="handleHeroSearch()"
              >
                <USelect
                  v-model="searchScope"
                  :items="scopeOptions"
                  size="xl"
                  variant="soft"
                  class="w-full font-extrabold sm:w-44 sm:shrink-0"
                />
                <UInput
                  v-model="searchQuery"
                  size="xl"
                  color="neutral"
                  variant="outline"
                  class="flex-1"
                  :placeholder="
                    searchScope === 'retail'
                      ? 'Search phones, fashion, home gear...'
                      : searchScope === 'kitchen'
                        ? 'Search jollof, amala, grills, catering...'
                        : searchScope === 'rentals'
                          ? 'Search cars, stays, scooters, event gear...'
                          : 'Search job titles, companies...'
                  "
                />
                <UButton
                  type="submit"
                  size="xl"
                  color="primary"
                  variant="solid"
                  icon="i-mdi-magnify"
                  label="Search"
                  class="min-h-12 w-full justify-center rounded-2xl px-7 font-extrabold sm:w-auto"
                />
              </form>

              <!-- Dynamic One-Tap Search Chips for Active Scope -->
              <div
                class="no-scrollbar mt-3 flex items-center gap-2 overflow-x-auto border-t border-default pt-3 [scrollbar-width:none]"
              >
                <span class="shrink-0 text-xs font-extrabold text-primary">Trending:</span>
                <button
                  v-for="tag in quickSearchTags[searchScope]"
                  :key="tag"
                  type="button"
                  class="min-h-9 shrink-0 cursor-pointer rounded-full border border-default bg-elevated/60 px-3.5 text-xs font-bold text-highlighted transition hover:border-primary hover:bg-primary hover:text-white active:scale-95"
                  @click="handleHeroSearch(tag)"
                >
                  {{ tag }}
                </button>
              </div>
            </div>
          </div>
          <!-- Right Column (5 cols): 2x2 Glass Bento Vertical Launcher -->
          <div class="grid grid-cols-2 gap-3.5 sm:gap-4 lg:col-span-5">
            <NuxtLink
              to="/retail"
              class="group flex min-h-36 flex-col justify-between rounded-3xl border border-default bg-default/95 p-5 shadow-xl backdrop-blur-xl transition hover:-translate-y-1 hover:border-primary"
              @mouseenter="selectPillar('retail')"
            >
              <span
                class="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-white"
              >
                <UIcon name="i-mdi-shopping-outline" class="size-6" />
              </span>
              <div class="mt-4">
                <div class="flex items-center justify-between">
                  <span class="text-base font-extrabold text-highlighted">Retail Shop</span>
                  <UIcon
                    name="i-mdi-arrow-top-right"
                    class="size-4 text-muted group-hover:text-primary"
                  />
                </div>
                <p class="mt-0.5 text-xs text-muted">Verified stores & escrow</p>
              </div>
            </NuxtLink>

            <NuxtLink
              to="/kitchen"
              class="group flex min-h-36 flex-col justify-between rounded-3xl border border-default bg-default/95 p-5 shadow-xl backdrop-blur-xl transition hover:-translate-y-1 hover:border-warning"
              @mouseenter="selectPillar('kitchen')"
            >
              <span
                class="grid size-12 place-items-center rounded-2xl bg-warning/15 text-warning transition group-hover:bg-warning group-hover:text-white"
              >
                <UIcon name="i-mdi-silverware-fork-knife" class="size-6" />
              </span>
              <div class="mt-4">
                <div class="flex items-center justify-between">
                  <span class="text-base font-extrabold text-highlighted">Kitchen</span>
                  <UIcon
                    name="i-mdi-arrow-top-right"
                    class="size-4 text-muted group-hover:text-warning"
                  />
                </div>
                <p class="mt-0.5 text-xs text-muted">Hot meals & event platters</p>
              </div>
            </NuxtLink>

            <NuxtLink
              to="/rentals"
              class="group flex min-h-36 flex-col justify-between rounded-3xl border border-default bg-default/95 p-5 shadow-xl backdrop-blur-xl transition hover:-translate-y-1 hover:border-accent"
              @mouseenter="selectPillar('rentals')"
            >
              <span
                class="grid size-12 place-items-center rounded-2xl bg-accent/15 text-accent transition group-hover:bg-accent group-hover:text-white"
              >
                <UIcon name="i-mdi-car-key" class="size-6" />
              </span>
              <div class="mt-4">
                <div class="flex items-center justify-between">
                  <span class="text-base font-extrabold text-highlighted">Rentals</span>
                  <UIcon
                    name="i-mdi-arrow-top-right"
                    class="size-4 text-muted group-hover:text-accent"
                  />
                </div>
                <p class="mt-0.5 text-xs text-muted">Cars, stays & equipment</p>
              </div>
            </NuxtLink>

            <NuxtLink
              to="/jobs"
              class="group flex min-h-36 flex-col justify-between rounded-3xl border border-default bg-default/95 p-5 shadow-xl backdrop-blur-xl transition hover:-translate-y-1 hover:border-secondary"
              @mouseenter="selectPillar('jobs')"
            >
              <span
                class="grid size-12 place-items-center rounded-2xl bg-secondary/10 text-secondary transition group-hover:bg-secondary group-hover:text-white"
              >
                <UIcon name="i-mdi-briefcase-outline" class="size-6" />
              </span>
              <div class="mt-4">
                <div class="flex items-center justify-between">
                  <span class="text-base font-extrabold text-highlighted">Job Board</span>
                  <UIcon
                    name="i-mdi-arrow-top-right"
                    class="size-4 text-muted group-hover:text-secondary"
                  />
                </div>
                <p class="mt-0.5 text-xs text-muted">Full-time & contract roles</p>
              </div>
            </NuxtLink>
          </div>
        </div>
      </div>
    </section>
    <!-- INTERACTIVE 4-PILLAR ECOSYSTEM SHOWCASE -->
    <section class="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
      <div class="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p class="text-[11px] font-extrabold tracking-widest text-primary uppercase">
            EXPLORE THE PLATFORM
          </p>
          <h2 class="mt-0.5 text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl">
            Four verticals. One seamless experience.
          </h2>
        </div>

        <!-- Large Touch-Friendly Pillar Switcher Pills -->
        <div
          class="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 [scrollbar-width:none]"
        >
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
            class="min-h-11 shrink-0 rounded-full px-5 font-extrabold"
            @click="selectPillar(tab.key as PillarTab)"
          />
        </div>
      </div>

      <div
        class="overflow-hidden rounded-3xl border border-default bg-default p-6 shadow-sm sm:p-10"
      >
        <div class="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <!-- Left Pillar Copy (6 cols) -->
          <div class="space-y-4 lg:col-span-6">
            <UBadge
              :color="activePillar.color"
              variant="solid"
              size="md"
              class="rounded-full px-3.5 py-1 text-xs font-extrabold tracking-wider"
            >
              {{ activePillar.badge }}
            </UBadge>

            <h3 class="text-2xl leading-snug font-extrabold text-highlighted sm:text-3xl">
              {{ activePillar.title }}
            </h3>

            <p class="text-sm leading-relaxed text-muted sm:text-base">
              {{ activePillar.description }}
            </p>

            <ul class="space-y-2.5 pt-1">
              <li
                v-for="point in activePillar.highlights"
                :key="point"
                class="flex items-center gap-2.5 text-sm font-medium text-default"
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
                class="min-h-12 w-full justify-center rounded-full px-7 font-extrabold sm:w-auto"
              />
            </div>
          </div>

          <!-- Right Visual Stage (6 cols — Uses /images/hero-bg.jpeg backdrop but can be swapped later) -->
          <div class="lg:col-span-6">
            <div
              class="relative overflow-hidden rounded-3xl border border-default bg-cover bg-center p-5 shadow-md sm:p-8"
              style="background-image: url('/images/lagos-gen-2.png')"
            >
              <div
                aria-hidden="true"
                class="pointer-events-none absolute inset-0 bg-slate-950/60 backdrop-blur-[0px]"
              />

              <div
                class="relative z-10 mx-auto max-w-md rounded-3xl border border-default bg-default/85 p-5 shadow-xl backdrop-blur-[0px] sm:p-6"
              >
                <div class="mb-4 flex items-center justify-between">
                  <UBadge
                    :color="activePillar.preview.tagColor"
                    variant="solid"
                    size="sm"
                    class="rounded-full font-extrabold"
                  >
                    {{ activePillar.preview.tag }}
                  </UBadge>
                  <UIcon name="i-mdi-heart-outline" class="size-5 text-muted" />
                </div>

                <div class="mb-4 flex items-center gap-4">
                  <img
                    v-if="activePillar.preview.image"
                    :src="activePillar.preview.image"
                    :alt="activePillar.preview.title"
                    class="size-20 shrink-0 rounded-xl border border-default bg-white object-fill"
                  />
                  <div
                    v-else
                    class="grid size-16 shrink-0 place-items-center rounded-2xl"
                    :class="activePillar.preview.iconBg"
                  >
                    <UIcon :name="activePillar.preview.icon" class="size-8" />
                  </div>

                  <div class="min-w-0 flex-1">
                    <h4 class="truncate text-base font-extrabold text-highlighted">
                      {{ activePillar.preview.title }}
                    </h4>
                    <p class="truncate text-xs text-muted">
                      {{ activePillar.preview.subtitle }}
                    </p>
                    <p class="mt-1 text-xs font-bold text-success">
                      {{ activePillar.preview.meta }}
                    </p>
                  </div>
                </div>

                <USeparator class="my-3.5" />
                <UButton
                  size="md"
                  :color="activePillar.preview.tagColor"
                  variant="solid"
                  :label="activePillar.preview.actionLabel"
                  :to="activePillar.preview.actionTo"
                  class="min-h-10 rounded-full px-5 font-extrabold"
                />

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
                    label="Explore"
                    :to="activePillar.ctaTo"
                    class="min-h-10 rounded-full px-5 font-extrabold text-default"
                  >
                    <template #trailing>
                      <UIcon name="i-mdi-arrow-right-thick" class="text-xl text-default" />
                    </template>
                  </UButton>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
    <!-- PROMOTED DEALS, MEALS & RENTALS -->
    <section
      v-if="
        featuredMarketplaceAds.items.length > 0 ||
        featuredMarketplaceAds.dishes.length > 0 ||
        featuredMarketplaceAds.rentals.length > 0
      "
      class="mx-auto max-w-7xl space-y-6 px-4 pb-14 sm:px-6 sm:pb-16"
    >
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <UBadge
            color="warning"
            variant="subtle"
            icon="i-mdi-bullhorn-outline"
            label="SPONSORED & FEATURED"
            class="mb-2 rounded-full font-extrabold tracking-wider"
          />
          <h2 class="text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl">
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
            class="min-h-10 rounded-full px-4 font-bold"
          />
          <UButton
            to="/kitchen"
            color="neutral"
            variant="outline"
            size="md"
            label="Kitchen Menu"
            class="min-h-10 rounded-full px-4 font-bold"
          />
        </div>
      </div>

      <div
        v-if="featuredMarketplaceAds.items.length > 0"
        class="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-4"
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
            class="absolute top-3 right-3 z-10 rounded-full font-extrabold"
          />
          <ViewsItemCard :item="ad.item" class="h-full" />
        </div>
      </div>

      <div
        v-if="featuredMarketplaceAds.dishes.length > 0"
        class="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-4"
      >
        <NuxtLink
          v-for="ad in featuredMarketplaceAds.dishes"
          :key="ad.adId"
          to="/kitchen"
          class="flex flex-col justify-between overflow-hidden rounded-3xl border border-warning/40 bg-default shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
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
                class="absolute top-3 left-3 rounded-full font-extrabold"
              />
            </div>
            <div class="space-y-1 p-4">
              <div class="truncate text-xs font-bold text-primary">
                {{ ad.dish.sellers?.business_name }}
              </div>
              <h3 class="line-clamp-1 text-sm font-extrabold text-highlighted">
                {{ ad.dish.name }}
              </h3>
            </div>
          </div>
          <div class="flex items-center justify-between border-t border-default px-4 py-3">
            <span class="text-sm font-extrabold text-primary">
              {{ usePriceFormatter(Number(ad.dish.price)) }}
            </span>
            <span class="text-xs font-extrabold text-highlighted">Order →</span>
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
          class="flex items-center gap-4 rounded-3xl border border-warning/40 bg-default p-4 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
          @click="trackAdClick(ad.adId)"
        >
          <img
            :src="ad.rental.images?.[0] || '/store/bg-1.jpg'"
            :alt="ad.rental.title"
            class="size-24 shrink-0 rounded-2xl object-cover"
          />
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex items-center gap-1.5">
              <UBadge color="warning" variant="solid" size="xs" label="Sponsored" />
              <UBadge color="accent" variant="subtle" size="xs" class="font-bold uppercase">
                {{ ad.rental.category.replace('_', ' ') }}
              </UBadge>
            </div>
            <h3 class="truncate text-base font-extrabold text-highlighted">
              {{ ad.rental.title }}
            </h3>
            <p class="truncate text-xs text-muted">
              {{
                [ad.rental.city, ad.rental.state].filter(Boolean).join(', ') || 'Verified Location'
              }}
            </p>
            <div class="text-sm font-extrabold text-primary">
              {{ usePriceFormatter(Number(ad.rental.rate_amount)) }}
              <span class="text-xs font-normal text-muted">/ {{ ad.rental.rate_unit }}</span>
            </div>
          </div>
        </NuxtLink>
      </div>
    </section>
    <!-- LATEST JOB OPENINGS -->
    <section class="mx-auto max-w-7xl space-y-5 px-4 pb-14 sm:px-6 sm:pb-16">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <UBadge
            color="secondary"
            variant="subtle"
            icon="i-mdi-briefcase-outline"
            label="TROVE CAREERS"
            class="mb-2 rounded-full font-extrabold tracking-wider"
          />
          <h2 class="text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl">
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
            class="min-h-10 rounded-full px-4 font-bold"
          />
          <UButton
            to="/jobs"
            size="md"
            color="secondary"
            variant="solid"
            label="View All Jobs"
            trailing-icon="i-mdi-arrow-right"
            class="min-h-10 rounded-full px-5 font-extrabold"
          />
        </div>
      </div>

      <div
        v-if="featuredJobs.length === 0"
        class="flex flex-col items-center justify-center gap-2 rounded-3xl border border-default bg-default px-4 py-12 text-center shadow-2xs"
      >
        <UIcon name="i-mdi-briefcase-plus-outline" class="size-11 text-secondary" />
        <h3 class="text-base font-extrabold text-highlighted">Hiring for your business?</h3>
        <p class="max-w-md text-xs text-muted">
          Publish your open roles on Trove and receive candidate CVs directly in your Employer Hub.
        </p>
        <UButton
          to="/users/jobs/manage/post"
          size="md"
          color="secondary"
          variant="solid"
          label="Post the First Role"
          class="mt-2 min-h-10 rounded-full px-5 font-extrabold"
        />
      </div>

      <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <NuxtLink
          v-for="job in featuredJobs"
          :key="job.id"
          :to="`/jobs/${job.slug}`"
          class="group flex flex-col justify-between rounded-3xl border border-default bg-default p-5 shadow-2xs transition hover:-translate-y-0.5 hover:border-secondary/50 hover:shadow-md"
        >
          <div class="space-y-3">
            <div class="flex items-center gap-3">
              <UAvatar
                :src="job.company_logo_url || undefined"
                :alt="job.company_name || 'Employer'"
                size="lg"
                class="shrink-0 rounded-2xl"
              />
              <div class="flex min-w-0 flex-1 items-start justify-between gap-2">
                <div class="min-w-0">
                  <h3
                    class="truncate text-base font-extrabold text-highlighted group-hover:text-secondary"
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
                      class="rounded-full font-bold"
                    />
                  </div>
                </div>
                <UBadge
                  :color="getJobListingStatusBadge(job.status).color"
                  variant="subtle"
                  size="xs"
                  :icon="getJobListingStatusBadge(job.status).icon"
                  :label="getJobListingStatusBadge(job.status).label"
                  class="rounded-full font-bold"
                />
              </div>
            </div>

            <div class="flex flex-wrap gap-1.5">
              <UBadge color="primary" variant="subtle" size="xs" class="rounded-full font-bold">
                {{ getJobTypeLabel(job.job_type) }}
              </UBadge>
              <UBadge color="accent" variant="subtle" size="xs" class="rounded-full font-bold">
                {{ getWorkModeLabel(job.work_mode) }}
              </UBadge>
              <UBadge
                color="neutral"
                variant="outline"
                size="xs"
                class="rounded-full font-semibold"
              >
                {{ getJobCategoryLabel(job.category) }}
              </UBadge>
            </div>
          </div>

          <div>
            <USeparator class="my-3.5" />
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div class="flex items-center gap-1 text-muted">
                <UIcon name="i-mdi-map-marker-outline" class="size-4 text-secondary" />
                <span>{{
                  [job.city, job.state].filter(Boolean).join(', ') || 'Verified Location'
                }}</span>
              </div>

              <span class="font-extrabold text-success">{{ formatJobSalary(job) }}</span>
            </div>
          </div>
        </NuxtLink>
      </div>
    </section>
    <!-- MERCHANT CTA BANNER (Uses /images/hero-bg.jpeg — easy to swap later) -->
    <section class="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
      <div
        class="relative overflow-hidden rounded-3xl border border-default bg-cover bg-center p-7 text-white shadow-lg sm:p-12"
        style="background-image: url('/images/hero-bg.jpeg')"
      >
        <!-- Smooth Crossfade Background Stack -->
        <div
          v-for="(bgSrc, idx) in heroBgImages"
          :key="bgSrc"
          aria-hidden="true"
          class="pointer-events-none absolute inset-0 bg-cover rounded-3xl bg-center transition-opacity duration-1000 ease-in-out"
          :class="activeBgIndex === idx ? 'opacity-100' : 'opacity-0'"
          :style="{ backgroundImage: `url('${bgSrc}')` }"
        />

        <!-- Layered Editorial Scrim -->
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-0 rounded-3xl bg-linear-to-b from-slate-950/85 via-slate-950/80 to-slate-950/80"
        />

        <div class="relative z-10 grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div class="space-y-2.5 lg:col-span-8">
            <UBadge
              color="primary"
              variant="solid"
              class="rounded-full px-3.5 font-extrabold tracking-wider"
            >
              FOR STORES, KITCHENS, FLEETS & EMPLOYERS
            </UBadge>
            <h2 class="text-2xl font-extrabold sm:text-4xl">
              Sell products, run a kitchen, list rentals, or hire talent in one workspace.
            </h2>
            <p class="max-w-2xl text-sm text-slate-200 sm:text-base">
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
              :to="`${sellerUrl}/login?tab=signup`"
              target="_blank"
              rel="noopener noreferrer"
              class="min-h-12 w-full justify-center rounded-full px-7 font-extrabold shadow-md sm:w-auto"
            />
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
