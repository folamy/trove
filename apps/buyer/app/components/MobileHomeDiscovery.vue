<script setup lang="ts">
type PillarTab = 'retail' | 'kitchen' | 'rentals' | 'jobs'

interface RetailItemHit {
  id: string
  name: string
  image: string
  priceLabel: string
  storeName: string
  category: string
  state: string
  rating: string
  inStock: boolean
  to: string
}

interface RetailStoreHit {
  id: string
  name: string
  logo: string
  itemCount: number
  state: string
  rating: string
  to: string
}

interface RetailCategoryHit {
  name: string
  itemCount: number
  to: string
}

interface KitchenDishHit {
  id: string
  name: string
  image: string
  priceLabel: string
  category: string
  kitchenName: string
  state: string
  prepLabel: string
  to: string
}

interface RentalHit {
  id: string
  title: string
  image: string
  rateLabel: string
  state: string
  hostName: string
  to: string
}

interface JobHit {
  id: string
  title: string
  salaryLabel: string
  jobTypeLabel: string
  state: string
  companyName: string
  companyLogo: string
  to: string
}

const supabase = useSupabaseClient<Database>()
const { triggerHaptic } = useNativeBridge()

const searchScope = ref<PillarTab>('retail')
const searchQuery = ref('')
const searchModalOpen = ref(false)
const isSearchingLive = ref(false)
const modalInputWrapRef = ref<HTMLElement | null>(null)

const pillarChips = [
  {
    key: 'retail' as PillarTab,
    label: 'Retail',
    to: '/retail',
    icon: 'i-mdi-shopping-outline',
    activeBorder: 'border-primary bg-primary/10 ring-1 ring-primary',
    iconCls: 'bg-primary text-white'
  },
  {
    key: 'kitchen' as PillarTab,
    label: 'Kitchen',
    to: '/kitchen',
    icon: 'i-mdi-silverware-fork-knife',
    activeBorder: 'border-warning bg-warning/10 ring-1 ring-warning',
    iconCls: 'bg-warning text-white'
  },
  {
    key: 'rentals' as PillarTab,
    label: 'Rentals',
    to: '/rentals',
    icon: 'i-mdi-car-key',
    activeBorder: 'border-accent bg-accent/10 ring-1 ring-accent',
    iconCls: 'bg-accent text-white'
  },
  {
    key: 'jobs' as PillarTab,
    label: 'Jobs',
    to: '/jobs',
    icon: 'i-mdi-briefcase-outline',
    activeBorder: 'border-secondary bg-secondary/10 ring-1 ring-secondary',
    iconCls: 'bg-secondary text-white'
  }
]

const quickSuggestions: Record<PillarTab, string[]> = {
  retail: ['iPhone', 'Samsung', 'Sneakers', 'Laptops', 'Watches'],
  kitchen: ['Jollof Rice', 'Amala', 'Grilled Fish', 'Shawarma', 'Platters'],
  rentals: ['Apartment', 'SUV', 'Generator', 'Sound System', 'Shortlet'],
  jobs: ['Sales', 'Driver', 'Hospitality', 'Logistics', 'Remote']
}

const activePillarRoute = computed(
  () => pillarChips.find(p => p.key === searchScope.value)?.to ?? '/retail'
)

const searchPlaceholder = computed(() => {
  if (searchScope.value === 'retail') {
    return 'Search products, stores, categories...'
  }
  if (searchScope.value === 'kitchen') {
    return 'Search jollof, amala, grills, platters...'
  }
  if (searchScope.value === 'rentals') {
    return 'Search cars, apartments, event gear...'
  }
  return 'Search job roles, companies...'
})

const searchResults = reactive<{
  retailItems: RetailItemHit[]
  retailStores: RetailStoreHit[]
  retailCategories: RetailCategoryHit[]
  retailMakers: RetailCategoryHit[]
  kitchenDishes: KitchenDishHit[]
  rentals: RentalHit[]
  jobs: JobHit[]
}>({
  retailItems: [],
  retailStores: [],
  retailCategories: [],
  retailMakers: [],
  kitchenDishes: [],
  rentals: [],
  jobs: []
})

const totalLiveHits = computed(() => {
  if (searchScope.value === 'retail') {
    return (
      searchResults.retailItems.length +
      searchResults.retailStores.length +
      searchResults.retailCategories.length +
      searchResults.retailMakers.length
    )
  }
  if (searchScope.value === 'kitchen') {
    return searchResults.kitchenDishes.length
  }
  if (searchScope.value === 'rentals') {
    return searchResults.rentals.length
  }
  return searchResults.jobs.length
})

const { data: liveDiscoveryFeed } = await useAsyncData(
  'mobile-home-discovery-feed',
  async () => {
    const [itemsRes, dishesRes] = await Promise.all([
      supabase
        .from('items')
        .select('*, categories(*), sub_categories(*), group_categories(*), sellers(*)')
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
      items: (itemsRes.data ?? []) as unknown as ItemDetailWithSeller[],
      dishes: dishesRes.data ?? []
    }
  },
  { default: () => ({ items: [] as ItemDetailWithSeller[], dishes: [] }) }
)
let liveSearchTimer: ReturnType<typeof setTimeout> | null = null

function buildStemmedPatterns(rawQuery: string): string[] {
  const words = rawQuery
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(w => w.length >= 2)

  const patterns = new Set<string>()
  for (const w of words) {
    patterns.add(`%${w}%`)
    if (w.endsWith('ies') && w.length > 4) {
      patterns.add(`%${w.slice(0, -3)}y%`)
    } else if (w.endsWith('es') && w.length > 4) {
      patterns.add(`%${w.slice(0, -2)}%`)
    } else if (
      w.endsWith('s') &&
      !w.endsWith('ss') &&
      !w.endsWith('us') &&
      !w.endsWith('is') &&
      w.length > 4
    ) {
      patterns.add(`%${w.slice(0, -1)}%`)
    }
  }
  return [...patterns]
}

function buildMultiColumnOr(columns: string[], rawQuery: string): string {
  const patterns = buildStemmedPatterns(rawQuery)
  const clauses: string[] = []
  for (const col of columns) {
    for (const pat of patterns) {
      clauses.push(`${col}.ilike.${pat}`)
    }
  }
  return clauses.join(',')
}

function clearSearchResults() {
  searchResults.retailItems = []
  searchResults.retailStores = []
  searchResults.retailCategories = []
  searchResults.retailMakers = []
  searchResults.kitchenDishes = []
  searchResults.rentals = []
  searchResults.jobs = []
}

async function openSearchModal(presetScope?: PillarTab) {
  await triggerHaptic('light')
  if (presetScope) {
    searchScope.value = presetScope
  }
  searchModalOpen.value = true
  await nextTick()
  setTimeout(() => {
    const inputEl = modalInputWrapRef.value?.querySelector('input')
    inputEl?.focus()
  }, 80)
  if (searchQuery.value.trim().length >= 2) {
    void runLivePillarSearch()
  }
}

async function runLivePillarSearch() {
  const term = searchQuery.value.trim()
  if (term.length < 2) {
    clearSearchResults()
    return
  }

  isSearchingLive.value = true

  try {
    if (searchScope.value === 'retail') {
      const [storesRes, categoriesRes, makersRes] = await Promise.all([
        supabase
          .from('sellers')
          .select('id, business_name, slug, logo_url, state, items(item_id)')
          .or(buildMultiColumnOr(['business_name', 'city', 'state'], term))
          .limit(4),
        supabase
          .from('categories')
          .select('id, name, items(item_id)')
          .or(buildMultiColumnOr(['name'], term))
          .limit(5),
        supabase
          .from('makers')
          .select('id, name')
          .or(buildMultiColumnOr(['name'], term))
          .limit(5)
      ])

      const matchedCategoryIds = (categoriesRes.data ?? []).map(c => c.id)
      const matchedMakerIds = (makersRes.data ?? []).map(m => m.id)

      const orParts = [buildMultiColumnOr(['name'], term)]
      if (matchedCategoryIds.length > 0) {
        orParts.push(`category_id.in.(${matchedCategoryIds.join(',')})`)
      }
      if (matchedMakerIds.length > 0) {
        orParts.push(`maker.in.(${matchedMakerIds.join(',')})`)
      }

      const itemsRes = await supabase
        .from('items')
        .select(
          'item_id, name, slug, price, discount_percent, qty_in_store, images, rating, review_count, maker, categories(name), sellers(business_name, state)'
        )
        .eq('published', true)
        .or(orParts.join(','))
        .limit(12)

      searchResults.retailItems = (itemsRes.data ?? []).map(row => {
        const seller = row.sellers as { business_name?: string; state?: string } | null
        const cat = row.categories as { name?: string } | null
        const finalPrice = applyItemDiscount(Number(row.price ?? 0), row.discount_percent)
        return {
          id: row.item_id,
          name: row.name,
          inStock: Number(row.qty_in_store ?? 0) > 0,
          image: row.images?.[0] || '',
          priceLabel: usePriceFormatter(finalPrice),
          storeName: seller?.business_name || 'Verified Store',
          category: cat?.name || 'General',
          state: seller?.state || 'Nigeria',
          rating: (row.review_count ?? 0) > 0 ? `${Number(row.rating ?? 5).toFixed(1)} ★` : 'New',
          to: `/${row.slug}`
        }
      })

      searchResults.retailStores = (storesRes.data ?? []).map(st => {
        const itemsArr = Array.isArray(st.items) ? st.items : []
        return {
          id: st.id,
          name: st.business_name || 'Trove Store',
          logo: st.logo_url || '',
          itemCount: itemsArr.length,
          state: st.state || 'Nigeria',
          rating: '',
          to: st.slug ? `/stores/${st.slug}` : '/stores'
        }
      })

      searchResults.retailCategories = (categoriesRes.data ?? []).slice(0, 4).map(cat => {
        const itemsArr = Array.isArray(cat.items) ? cat.items : []
        return {
          name: cat.name,
          itemCount: itemsArr.length,
          to: `/shop?category=${encodeURIComponent(cat.name)}`
        }
      })

      searchResults.retailMakers = (makersRes.data ?? []).slice(0, 4).map(mk => {
        const count = (itemsRes.data ?? []).filter(it => Number(it.maker) === Number(mk.id)).length
        return {
          name: mk.name,
          itemCount: count,
          to: `/shop?maker=${encodeURIComponent(mk.name)}`
        }
      })
    } else if (searchScope.value === 'kitchen') {
      const { data } = await supabase
        .from('kitchen_menu_items')
        .select(
          'id, name, price, images, category, prep_minutes, sellers(business_name, state, city)'
        )
        .eq('is_available', true)
        .or(buildMultiColumnOr(['name', 'description', 'category'], term))
        .limit(8)

      searchResults.kitchenDishes = (data ?? []).map(row => {
        const seller = row.sellers as {
          business_name?: string
          state?: string
          city?: string
        } | null
        return {
          id: row.id,
          name: row.name,
          image: row.images?.[0] || '',
          priceLabel: usePriceFormatter(Number(row.price ?? 0)),
          category: row.category || 'Fresh Meal',
          kitchenName: seller?.business_name || 'Trove Kitchen',
          state: [seller?.city, seller?.state].filter(Boolean).join(', ') || 'Nigeria',
          prepLabel: row.prep_minutes ? `${row.prep_minutes} mins` : 'Ready',
          to: `/kitchen?q=${encodeURIComponent(row.name)}`
        }
      })
    } else if (searchScope.value === 'rentals') {
      const { data } = await supabase
        .from('rental_listings')
        .select(
          'id, title, slug, category, rate_amount, rate_unit, city, state, images, sellers(business_name)'
        )
        .eq('published', true)
        .or(buildMultiColumnOr(['title', 'description', 'category', 'city', 'state'], term))
        .limit(8)

      searchResults.rentals = (data ?? []).map(row => {
        const host = row.sellers as { business_name?: string } | null
        return {
          id: row.id,
          title: row.title,
          image: row.images?.[0] || '',
          rateLabel: `${usePriceFormatter(Number(row.rate_amount ?? 0))} / ${row.rate_unit}`,
          state: [row.city, row.state].filter(Boolean).join(', ') || 'Nigeria',
          hostName: host?.business_name || 'Verified Host',
          to: `/rentals/${row.slug}`
        }
      })
    } else {
      const { data } = await supabase
        .from('job_listings')
        .select(
          'id, title, slug, company_name, company_logo_url, category, job_type, work_mode, state, city, salary_min, salary_max, salary_period, hide_salary'
        )
        .eq('published', true)
        .eq('status', 'open')
        .or(buildMultiColumnOr(['title', 'description', 'company_name', 'category', 'city'], term))
        .limit(8)

      searchResults.jobs = (data ?? []).map(row => ({
        id: row.id,
        title: row.title,
        salaryLabel: formatJobSalary(row),
        jobTypeLabel: `${getJobTypeLabel(row.job_type)} • ${getWorkModeLabel(row.work_mode)}`,
        state: [row.city, row.state].filter(Boolean).join(', ') || 'Nigeria',
        companyName: row.company_name || 'Verified Employer',
        companyLogo: row.company_logo_url || '',
        to: `/jobs/${row.slug}`
      }))
    }
  } finally {
    isSearchingLive.value = false
  }
}

watch([searchQuery, searchScope], () => {
  if (liveSearchTimer) {
    clearTimeout(liveSearchTimer)
  }
  liveSearchTimer = setTimeout(() => {
    void runLivePillarSearch()
  }, 220)
})

async function handleSelectPillar(tab: PillarTab) {
  await triggerHaptic('light')
  searchScope.value = tab
  if (searchQuery.value.trim().length >= 2) {
    void runLivePillarSearch()
  }
}

function handleSearchSubmit(presetTerm?: string) {
  const q = (presetTerm ?? searchQuery.value).trim()
  searchModalOpen.value = false
  const targetPath = searchScope.value === 'retail' ? '/shop' : activePillarRoute.value
  navigateTo(q ? { path: targetPath, query: { q } } : targetPath)
}

function handleClearSearch() {
  searchQuery.value = ''
  clearSearchResults()
  const inputEl = modalInputWrapRef.value?.querySelector('input')
  inputEl?.focus()
}
</script>
<template>
  <div class="md:hidden">
    <!-- Sticky Top Search Bar (No Logo/Header Row) -->
    <div
      class="sticky top-0 z-30 border-b border-default bg-default/95 px-3.5 pt-[calc(0.625rem+env(safe-area-inset-top))] pb-2.5 backdrop-blur-xl"
    >
      <button
        type="button"
        class="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2.5 rounded-full border border-default bg-elevated/55 px-3 text-left transition active:scale-[0.99]"
        @click="openSearchModal()"
      >
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <UIcon name="i-mdi-magnify" class="size-5 shrink-0 text-primary" />
          <span
            class="truncate text-xs sm:text-sm"
            :class="searchQuery ? 'font-bold text-highlighted' : 'text-muted'"
          >
            {{ searchQuery || searchPlaceholder }}
          </span>
        </div>

        <span
          class="grid size-7.5 shrink-0 place-items-center rounded-lg bg-primary text-white shadow-2xs"
        >
          <UIcon name="i-mdi-arrow-right" class="size-4" />
        </span>
      </button>
    </div>

    <section class="space-y-5 px-3.5 pt-3 pb-6">
      <!-- 1. Pillar Scope Selector Card -->
      <div class="space-y-2 rounded-2xl border border-default bg-default p-3 shadow-2xs">
        <div class="flex items-center justify-between px-0.5 text-[11px]">
          <span class="font-bold text-muted">
            Searching in:
            <strong class="font-extrabold text-highlighted uppercase">{{ searchScope }}</strong>
          </span>
          <NuxtLink :to="activePillarRoute" class="font-extrabold text-primary">
            Browse All {{ searchScope }} →
          </NuxtLink>
        </div>

        <div class="grid grid-cols-4 gap-1.5">
          <button
            v-for="pill in pillarChips"
            :key="pill.key"
            type="button"
            class="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border py-2 text-center transition active:scale-95"
            :class="
              searchScope === pill.key
                ? pill.activeBorder
                : 'border-default/70 bg-elevated/35 opacity-80 hover:opacity-100'
            "
            @click="handleSelectPillar(pill.key)"
          >
            <span class="grid size-8 place-items-center rounded-lg" :class="pill.iconCls">
              <UIcon :name="pill.icon" class="size-4.5" />
            </span>
            <span class="text-[11px] font-extrabold text-highlighted">{{ pill.label }}</span>
          </button>
        </div>
      </div>

      <!-- Keep your existing Hot Kitchen Meals Rail, Trending Retail Products Grid, and Full-Screen Search Modal right below here, closing </section> and </div> at the bottom -->

      <!-- 2. Hot Kitchen Meals Rail (Above the Fold!) -->
      <div v-if="liveDiscoveryFeed.dishes.length > 0" class="space-y-2.5">
        <div class="flex items-center justify-between">
          <div>
            <span class="text-[10px] font-extrabold tracking-wider text-warning uppercase">
              TROVE KITCHEN
            </span>
            <h2 class="text-base font-extrabold text-highlighted">Hot Meals Ready Now</h2>
          </div>
          <UButton
            to="/kitchen"
            size="xs"
            color="warning"
            variant="soft"
            label="Full Menu →"
            class="rounded-full font-extrabold"
          />
        </div>

        <div
          class="no-scrollbar -mx-3.5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3.5 pb-1 [scrollbar-width:none]"
        >
          <NuxtLink
            v-for="dish in liveDiscoveryFeed.dishes"
            :key="dish.id"
            to="/kitchen"
            class="flex w-44 shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl border border-default bg-default shadow-2xs transition active:scale-[0.98]"
          >
            <div>
              <div class="relative h-28 w-full bg-elevated">
                <img
                  :src="dish.images?.[0] || '/store/bg-1.jpg'"
                  :alt="dish.name"
                  class="size-full object-cover"
                />
                <UBadge
                  v-if="dish.prep_minutes"
                  color="warning"
                  variant="solid"
                  size="xs"
                  :label="`${dish.prep_minutes}m`"
                  class="absolute top-2 left-2 rounded-full font-extrabold"
                />
              </div>
              <div class="space-y-0.5 p-2.5">
                <div class="truncate text-[10px] font-bold text-warning">
                  {{
                    (dish.sellers as { business_name?: string } | null)?.business_name || 'Kitchen'
                  }}
                </div>
                <h3 class="line-clamp-1 text-xs font-extrabold text-highlighted">
                  {{ dish.name }}
                </h3>
              </div>
            </div>

            <div class="flex items-center justify-between border-t border-default px-2.5 py-2">
              <span class="text-xs font-extrabold text-primary">
                {{ usePriceFormatter(Number(dish.price ?? 0)) }}
              </span>
              <span
                class="rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-extrabold text-warning"
              >
                Order
              </span>
            </div>
          </NuxtLink>
        </div>
      </div>
      <!-- 3. Trending Retail Products (2-Column Dense App Grid Above the Fold!) -->
      <div v-if="liveDiscoveryFeed.items.length > 0" class="space-y-2.5">
        <div class="flex items-center justify-between">
          <div>
            <span class="text-[10px] font-extrabold tracking-wider text-primary uppercase">
              RETAIL MARKETPLACE
            </span>
            <h2 class="text-base font-extrabold text-highlighted">Trending Products</h2>
          </div>
          <UButton
            to="/retail"
            size="xs"
            color="primary"
            variant="soft"
            label="Shop All →"
            class="rounded-full font-extrabold"
          />
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <ViewsItemCard
            v-for="item in liveDiscoveryFeed.items"
            :key="item.item_id"
            :item="item"
            class="h-full"
          />
        </div>
      </div>

      <!-- FULL-SCREEN MOBILE SEARCH MODAL (Autofocus + Pillar Tabs + Live Grouped Results) -->
      <UModal v-model:open="searchModalOpen" fullscreen :ui="{ content: 'bg-default' }">
        <template #content>
          <div class="flex h-dvh flex-col bg-default pt-[env(safe-area-inset-top)]">
            <!-- Sticky Top Search Header Inside Modal -->
            <div class="space-y-2.5 border-b border-default bg-default px-3.5 py-3 shadow-2xs">
              <div ref="modalInputWrapRef">
                <form class="w-full" @submit.prevent="handleSearchSubmit()">
                  <UInput
                    v-model="searchQuery"
                    autofocus
                    size="xl"
                    :placeholder="searchPlaceholder"
                    class="w-full"
                    :ui="{
                      base: 'rounded-full focus:outline-none focus:ring-1 focus:ring-muted focus-visible:ring-muted border-neutral'
                    }"
                  >
                    <template #leading>
                      <UButton
                        type="button"
                        round
                        size="md"
                        color="neutral"
                        variant="ghost"
                        icon="i-mdi-arrow-left"
                        aria-label="Close search"
                        @click="searchModalOpen = false"
                      />
                    </template>

                    <template v-if="searchQuery" #trailing>
                      <UButton
                        type="button"
                        round
                        size="xs"
                        color="neutral"
                        variant="ghost"
                        icon="i-mdi-close"
                        aria-label="Clear search"
                        @click="handleClearSearch"
                      />
                    </template>
                  </UInput>
                </form>
              </div>

              <!-- Horizontal Pillar Switcher Pills -->
              <div
                class="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]"
              >
                <UButton
                  v-for="pill in pillarChips"
                  :key="pill.key"
                  type="button"
                  size="sm"
                  :color="searchScope === pill.key ? 'primary' : 'neutral'"
                  :variant="searchScope === pill.key ? 'solid' : 'soft'"
                  :icon="pill.icon"
                  :label="pill.label"
                  class="min-h-9 shrink-0 rounded-full px-3.5 font-extrabold"
                  @click="handleSelectPillar(pill.key)"
                />
              </div>
            </div>

            <!-- Scrollable Modal Body -->
            <div
              class="flex-1 overflow-y-auto px-3.5 py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
            >
              <!-- Empty Query State: Popular Suggestions -->
              <div v-if="searchQuery.trim().length < 2" class="space-y-4">
                <div class="space-y-2">
                  <p class="text-xs font-extrabold tracking-wider text-muted uppercase">
                    Popular in {{ searchScope }}
                  </p>
                  <div class="flex flex-wrap gap-2">
                    <button
                      v-for="term in quickSuggestions[searchScope]"
                      :key="term"
                      type="button"
                      class="min-h-9 cursor-pointer rounded-full border border-default bg-elevated/50 px-3.5 text-xs font-bold text-highlighted transition active:scale-95"
                      @click="searchQuery = term"
                    >
                      {{ term }}
                    </button>
                  </div>
                </div>
              </div>

              <!-- Loading Skeletons -->
              <div v-else-if="isSearchingLive" class="space-y-2.5">
                <USkeleton class="h-16 rounded-2xl" />
                <USkeleton class="h-16 rounded-2xl" />
                <USkeleton class="h-16 rounded-2xl" />
              </div>

              <!-- No Matches State -->
              <div
                v-else-if="totalLiveHits === 0"
                class="flex flex-col items-center justify-center gap-2 py-14 text-center"
              >
                <UIcon name="i-mdi-magnify-close" class="size-10 text-muted" />
                <p class="text-sm font-extrabold text-highlighted">
                  No {{ searchScope }} matches found
                </p>
                <p class="max-w-xs text-xs text-muted">
                  Nothing matched "<strong>{{ searchQuery.trim() }}</strong>" in {{ searchScope }}.
                  Try another keyword or switch pillar tabs above.
                </p>
              </div>

              <!-- Live Grouped Results -->
              <div v-else class="space-y-5">
                <!-- RETAIL: Categories & Brands -->
                <div
                  v-if="
                    searchScope === 'retail' &&
                    (searchResults.retailCategories.length > 0 ||
                      searchResults.retailMakers.length > 0)
                  "
                  class="space-y-3"
                >
                  <div v-if="searchResults.retailCategories.length > 0" class="space-y-1.5">
                    <div class="text-[11px] font-extrabold tracking-wider text-muted uppercase">
                      Categories
                    </div>
                    <div class="flex flex-wrap gap-1.5">
                      <NuxtLink
                        v-for="cat in searchResults.retailCategories"
                        :key="cat.name"
                        :to="cat.to"
                        class="inline-flex items-center gap-1.5 rounded-full border border-default bg-elevated/50 px-3 py-1.5 text-xs font-bold text-highlighted"
                        @click="searchModalOpen = false"
                      >
                        <UIcon name="i-mdi-tag-outline" class="size-3.5 text-primary" />
                        <span>{{ cat.name }}</span>
                        <UBadge color="neutral" variant="subtle" size="xs">{{
                          cat.itemCount
                        }}</UBadge>
                      </NuxtLink>
                    </div>
                  </div>

                  <div v-if="searchResults.retailMakers.length > 0" class="space-y-1.5">
                    <div class="text-[11px] font-extrabold tracking-wider text-muted uppercase">
                      Brands & Makers
                    </div>
                    <div class="flex flex-wrap gap-1.5">
                      <NuxtLink
                        v-for="mk in searchResults.retailMakers"
                        :key="mk.name"
                        :to="mk.to"
                        class="inline-flex items-center gap-1.5 rounded-full border border-default bg-elevated/50 px-3 py-1.5 text-xs font-bold text-highlighted"
                        @click="searchModalOpen = false"
                      >
                        <UIcon name="i-mdi-check-decagram-outline" class="size-3.5 text-primary" />
                        <span>{{ mk.name }}</span>
                        <UBadge color="neutral" variant="subtle" size="xs">{{
                          mk.itemCount
                        }}</UBadge>
                      </NuxtLink>
                    </div>
                  </div>
                </div>

                <!-- RETAIL: Stores -->
                <div
                  v-if="searchScope === 'retail' && searchResults.retailStores.length > 0"
                  class="space-y-2"
                >
                  <div class="text-[11px] font-extrabold tracking-wider text-muted uppercase">
                    Stores & Merchants
                  </div>
                  <div class="divide-y divide-default rounded-2xl border border-default bg-default">
                    <NuxtLink
                      v-for="st in searchResults.retailStores"
                      :key="st.id"
                      :to="st.to"
                      class="flex items-center gap-3 p-3"
                      @click="searchModalOpen = false"
                    >
                      <UAvatar
                        :src="st.logo || undefined"
                        :alt="st.name"
                        size="md"
                        class="shrink-0 rounded-xl"
                      />
                      <div class="min-w-0 flex-1">
                        <div class="truncate text-xs font-extrabold text-highlighted">
                          {{ st.name }}
                        </div>
                        <div class="truncate text-[11px] text-muted">
                          {{ st.itemCount }} item(s) • {{ st.state }}
                        </div>
                      </div>
                      <UIcon name="i-mdi-chevron-right" class="size-5 shrink-0 text-muted" />
                    </NuxtLink>
                  </div>
                </div>
                <!-- RETAIL: Products -->
                <div
                  v-if="searchScope === 'retail' && searchResults.retailItems.length > 0"
                  class="space-y-2"
                >
                  <div class="text-[11px] font-extrabold tracking-wider text-muted uppercase">
                    Products
                  </div>
                  <div class="divide-y divide-default rounded-2xl border border-default bg-default">
                    <NuxtLink
                      v-for="item in searchResults.retailItems"
                      :key="item.id"
                      :to="item.to"
                      class="flex items-center gap-3 p-3"
                      @click="searchModalOpen = false"
                    >
                      <img
                        :src="item.image || '/store/bg-1.jpg'"
                        :alt="item.name"
                        class="size-13 shrink-0 rounded-xl border border-default bg-white object-cover"
                      />
                      <div class="min-w-0 flex-1">
                        <div class="truncate text-xs font-extrabold text-highlighted">
                          {{ item.name }}
                        </div>
                        <div class="truncate text-[11px] text-muted">
                          {{ item.storeName }} • {{ item.category }}
                        </div>
                        <div class="text-[10px] font-semibold text-muted">
                          {{ item.state }} • {{ item.rating }}
                        </div>
                      </div>
                      <div class="flex shrink-0 flex-col items-end gap-0.5">
                        <span class="text-xs font-extrabold text-primary">{{
                          item.priceLabel
                        }}</span>
                        <UBadge
                          v-if="!item.inStock"
                          color="neutral"
                          variant="subtle"
                          size="xs"
                          label="Out of stock"
                        />
                      </div>
                    </NuxtLink>
                  </div>
                </div>

                <!-- KITCHEN: Menu Dishes -->
                <div
                  v-if="searchScope === 'kitchen' && searchResults.kitchenDishes.length > 0"
                  class="space-y-2"
                >
                  <div class="text-[11px] font-extrabold tracking-wider text-warning uppercase">
                    Kitchen Menu Dishes
                  </div>
                  <div class="divide-y divide-default rounded-2xl border border-default bg-default">
                    <NuxtLink
                      v-for="dish in searchResults.kitchenDishes"
                      :key="dish.id"
                      :to="dish.to"
                      class="flex items-center gap-3 p-3"
                      @click="searchModalOpen = false"
                    >
                      <img
                        :src="dish.image || '/store/bg-1.jpg'"
                        :alt="dish.name"
                        class="size-13 shrink-0 rounded-xl border border-default object-cover"
                      />
                      <div class="min-w-0 flex-1">
                        <div class="truncate text-xs font-extrabold text-highlighted">
                          {{ dish.name }}
                        </div>
                        <div class="truncate text-[11px] text-muted">
                          {{ dish.kitchenName }} • {{ dish.category }}
                        </div>
                        <div class="text-[10px] font-semibold text-muted">
                          {{ dish.state }} • {{ dish.prepLabel }}
                        </div>
                      </div>
                      <span class="shrink-0 text-xs font-extrabold text-warning">
                        {{ dish.priceLabel }}
                      </span>
                    </NuxtLink>
                  </div>
                </div>
                <!-- RENTALS: Available Listings -->
                <div
                  v-if="searchScope === 'rentals' && searchResults.rentals.length > 0"
                  class="space-y-2"
                >
                  <div class="text-[11px] font-extrabold tracking-wider text-accent uppercase">
                    Available Rentals
                  </div>
                  <div class="divide-y divide-default rounded-2xl border border-default bg-default">
                    <NuxtLink
                      v-for="r in searchResults.rentals"
                      :key="r.id"
                      :to="r.to"
                      class="flex items-center gap-3 p-3"
                      @click="searchModalOpen = false"
                    >
                      <img
                        :src="r.image || '/store/bg-1.jpg'"
                        :alt="r.title"
                        class="size-13 shrink-0 rounded-xl border border-default object-cover"
                      />
                      <div class="min-w-0 flex-1">
                        <div class="truncate text-xs font-extrabold text-highlighted">
                          {{ r.title }}
                        </div>
                        <div class="truncate text-[11px] text-muted">
                          Host: {{ r.hostName }} • {{ r.state }}
                        </div>
                      </div>
                      <span class="shrink-0 text-xs font-extrabold text-accent">
                        {{ r.rateLabel }}
                      </span>
                    </NuxtLink>
                  </div>
                </div>

                <!-- JOBS: Open Roles -->
                <div
                  v-if="searchScope === 'jobs' && searchResults.jobs.length > 0"
                  class="space-y-2"
                >
                  <div class="text-[11px] font-extrabold tracking-wider text-secondary uppercase">
                    Open Roles
                  </div>
                  <div class="divide-y divide-default rounded-2xl border border-default bg-default">
                    <NuxtLink
                      v-for="job in searchResults.jobs"
                      :key="job.id"
                      :to="job.to"
                      class="flex items-center gap-3 p-3"
                      @click="searchModalOpen = false"
                    >
                      <UAvatar
                        :src="job.companyLogo || undefined"
                        :alt="job.companyName"
                        size="md"
                        class="shrink-0 rounded-xl"
                      />
                      <div class="min-w-0 flex-1">
                        <div class="truncate text-xs font-extrabold text-highlighted">
                          {{ job.title }}
                        </div>
                        <div class="truncate text-[11px] text-muted">
                          {{ job.companyName }} • {{ job.state }}
                        </div>
                        <div class="text-[10px] font-semibold text-secondary">
                          {{ job.jobTypeLabel }}
                        </div>
                      </div>
                      <span class="shrink-0 text-xs font-extrabold text-success">
                        {{ job.salaryLabel }}
                      </span>
                    </NuxtLink>
                  </div>
                </div>

                <UButton
                  block
                  size="lg"
                  color="primary"
                  variant="soft"
                  trailing-icon="i-mdi-arrow-right"
                  :label="`See all ${searchScope} results for '${searchQuery.trim()}'`"
                  class="min-h-12 rounded-2xl font-extrabold"
                  @click="handleSearchSubmit()"
                />
              </div>
            </div>
          </div>
        </template>
      </UModal>
    </section>
  </div>
</template>
