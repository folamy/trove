<script setup lang="ts">
const ITEM_DETAIL_SELECT = `
  *,
  categories ( name ),
  sub_categories ( name ),
  group_categories ( name ),
  sellers!fk_items_seller_profile (
    id,
    business_name,
    slug,
    logo_url,
    is_verified,
    state,
    last_sign_in
  )
` as const

const client = useSupabaseClient<Database>()
const toast = useToast()
const config = useRuntimeConfig()
const { sellerUrl: urlSeller } = config.public
const sellerUrl = computed(() => urlSeller.replace(/\/$/, ''))
const { isLoggedIn } = storeToRefs(useUserStore())
const { wishlistCount } = storeToRefs(useUserWishlist())
const { cartLength } = storeToRefs(useUserCart())
const { fetchActiveSponsoredAds, trackAdClick } = useSponsoredAds()

const search = ref('')
const appliedSearch = ref('')

const activeCategory = ref<string | number>('All')
const activeCondition = ref<string>('all')

const conditionFilterTabs = [
  { label: 'All Conditions', value: 'all', icon: 'i-mdi-layers-outline' },
  ...ITEM_CONDITIONS
]

definePageMeta({
  middleware: ['reset-page-title']
})

const [{ data: retailData, status }, { data: sponsoredData }] = await Promise.all([
  useAsyncData(
    () => 'retail-storefront',
    async () => {
      const [categoriesRes, itemsRes] = await Promise.all([
        client.from('categories').select('*'),
        client
          .from('items')
          .select(ITEM_DETAIL_SELECT)
          .eq('published', true)
          .gt('qty_in_store', 0)
          .order('created_at', { ascending: false })
          .limit(24)
      ])

      if (itemsRes.error) {
        console.error('Error fetching item details:', itemsRes.error.message)
        toast.add({
          title: itemsRes.error.message,
          color: 'error',
          icon: 'i-mdi-alert-circle-outline'
        })
      }

      const rawCategories = (categoriesRes.data ?? []) as Category[]
      const categories = rawCategories.map(cat => ({
        id: cat.id as string | number,
        name: String(cat.name ?? ''),
        icon: cat.icon ? String(cat.icon) : null,
        image: cat.image ? String(cat.image) : null
      })) as Category[]

      return {
        categories,
        items: (itemsRes.data as unknown as ItemDetailWithSeller[] | null) ?? []
      }
    },
    { default: () => ({ categories: [], items: [] }) }
  ),
  useAsyncData('retail-sponsored-ads', () => fetchActiveSponsoredAds(), {
    default: () => ({ sponsoredItems: [], sponsoredRentals: [] })
  })
])

const { data: searchResults, status: searchStatus } = await useAsyncData(
  () => `retail-search-${appliedSearch.value}`,
  async () => {
    if (!appliedSearch.value) {
      return [] as ItemDetailWithSeller[]
    }

    const { data, error } = await client
      .from('items')
      .select(ITEM_DETAIL_SELECT)
      .eq('published', true)
      .gt('qty_in_store', 0)
      .ilike('name', `%${appliedSearch.value}%`)
      .order('created_at', { ascending: false })
      .limit(24)

    if (error) {
      toast.add({ title: error.message, color: 'error', icon: 'i-mdi-alert-circle-outline' })
      return [] as ItemDetailWithSeller[]
    }

    return (data as unknown as ItemDetailWithSeller[] | null) ?? []
  },
  {
    default: () => [],
    watch: [appliedSearch]
  }
)

const displayedItems = computed(() =>
  appliedSearch.value ? searchResults.value : retailData.value.items
)

const sponsoredItems = computed(() => sponsoredData.value.sponsoredItems)

const categoryCards = computed(() =>
  retailData.value.categories
    .filter(cat => cat.name.trim().toLowerCase() !== 'jobs & services')
    .slice(0, 7)
    .map(cat => ({
      id: cat.id,
      name: cat.name,
      icon: cat.icon
    }))
)

const quickFilterTabs = computed(() => [
  { label: 'All', value: 'All' as string | number },
  ...retailData.value.categories.slice(0, 4).map(cat => ({
    label: cat.name,
    value: cat.id as string | number
  }))
])

const filterDrawerOpen = ref(false)
const activeFilterCount = computed(() => {
  let count = 0
  if (activeCategory.value !== 'All') {
    count += 1
  }
  if (activeCondition.value !== 'all') {
    count += 1
  }
  return count
})

const filteredProducts = computed(() => {
  const term = appliedSearch.value.trim().toLowerCase()

  return displayedItems.value.filter(item => {
    const matchesCategory =
      activeCategory.value === 'All' || String(item.category_id) === String(activeCategory.value)
    if (!matchesCategory) {
      return false
    }

    const itemCond = (item as { condition?: string | null }).condition || 'new'
    if (activeCondition.value !== 'all' && itemCond !== activeCondition.value) {
      return false
    }

    if (!term) {
      return true
    }

    const categoryName = (item.categories?.name ?? '').toLowerCase()
    const sellerName = (item.sellers?.business_name ?? '').toLowerCase()

    return (
      item.name.toLowerCase().includes(term) ||
      categoryName.includes(term) ||
      sellerName.includes(term)
    )
  })
})

function handleApplySearch(query: string) {
  appliedSearch.value = query.trim()
  if (appliedSearch.value) {
    nextTick(() => {
      document.getElementById('trending')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }
}

const popularSearchChips = ['Sneakers', 'Phones', 'Watches', 'Laptops', 'Fashion', 'Home']

const heroSpotlightItem = computed(() => retailData.value.items[0] ?? null)

const featuredStores = computed(() => {
  const seen = new Set<string>()
  const stores: NonNullable<ItemDetailWithSeller['sellers']>[] = []

  for (const item of retailData.value.items) {
    const seller = item.sellers
    if (seller?.id && seller.slug && !seen.has(seller.id)) {
      seen.add(seller.id)
      stores.push(seller)
    }
    if (stores.length >= 6) {
      break
    }
  }
  return stores
})

const heroFeaturedItems = computed(() => {
  const slots: { item: ItemDetailWithSeller; adId: string | null }[] = []
  const seenIds = new Set<string>()

  for (const ad of sponsoredItems.value) {
    if (ad.item?.item_id && !seenIds.has(ad.item.item_id)) {
      seenIds.add(ad.item.item_id)
      slots.push({ item: ad.item, adId: ad.adId })
    }
    if (slots.length >= 3) {
      break
    }
  }

  for (const item of retailData.value.items) {
    if (slots.length >= 3) {
      break
    }
    if (item.item_id && !seenIds.has(item.item_id)) {
      seenIds.add(item.item_id)
      slots.push({ item, adId: null })
    }
  }

  return slots
})

useHead({
  title: 'Trove Retail — Discover more. Shop smarter.',
  meta: [
    {
      name: 'description',
      content: 'Discover products, brands and amazing deals across Nigeria on Trove Retail.'
    }
  ]
})
</script>

<template>
  <div>
    <!-- STICKY MOBILE RETAIL SEARCH & FILTER BAR (< md) -->
    <div
      class="sticky top-14 z-30 space-y-2 border-b border-default bg-default/95 px-3.5 py-2.5 backdrop-blur-xl md:hidden"
    >
      <div class="flex items-center gap-2">
        <div class="min-w-0 flex-1">
          <RetailSearchBar v-model="search" class="w-full" @search="handleApplySearch" />
        </div>

        <UButton
          type="button"
          size="lg"
          :color="activeFilterCount > 0 ? 'primary' : 'neutral'"
          :variant="activeFilterCount > 0 ? 'solid' : 'outline'"
          icon="i-mdi-tune-variant"
          aria-label="Filter products"
          class="relative min-h-12 min-w-12 shrink-0 justify-center rounded-xl"
          @click="filterDrawerOpen = true"
        >
          <span
            v-if="activeFilterCount > 0"
            class="absolute -top-1.5 -right-1.5 grid min-w-4.5 place-items-center rounded-full bg-warning px-1 text-[10px] font-extrabold text-white"
          >
            {{ activeFilterCount }}
          </span>
        </UButton>
      </div>

      <div
        class="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]"
      >
        <span
          class="inline-flex shrink-0 items-center gap-1 text-[11px] font-extrabold text-primary"
        >
          <UIcon name="i-mdi-fire" class="size-3.5" />
          <span>Hot:</span>
        </span>
        <button
          v-for="chip in popularSearchChips"
          :key="chip"
          type="button"
          class="min-h-7.5 shrink-0 cursor-pointer rounded-full border border-default bg-elevated/60 px-3 text-[11px] font-bold text-highlighted transition active:scale-95"
          @click="
            () => {
              search = chip
              handleApplySearch(chip)
            }
          "
        >
          {{ chip }}
        </button>
      </div>
    </div>

    <!-- Mobile Filter Bottom Slideover (< md) -->
    <USlideover v-model:open="filterDrawerOpen" title="Filter Retail Products" side="bottom">
      <template #body>
        <div class="space-y-5 pb-4">
          <div class="space-y-2">
            <div class="text-xs font-extrabold tracking-wider text-muted uppercase">
              Department / Category
            </div>
            <div class="flex flex-wrap gap-2">
              <UButton
                size="md"
                :color="activeCategory === 'All' ? 'primary' : 'neutral'"
                :variant="activeCategory === 'All' ? 'solid' : 'outline'"
                label="All Categories"
                class="min-h-10 rounded-full px-4 font-bold"
                @click="activeCategory = 'All'"
              />
              <UButton
                v-for="cat in retailData.categories"
                :key="cat.id"
                size="md"
                :color="String(activeCategory) === String(cat.id) ? 'primary' : 'neutral'"
                :variant="String(activeCategory) === String(cat.id) ? 'solid' : 'outline'"
                :label="cat.name"
                class="min-h-10 rounded-full px-4 font-bold"
                @click="activeCategory = cat.id"
              />
            </div>
          </div>

          <div class="space-y-2">
            <div class="text-xs font-extrabold tracking-wider text-muted uppercase">
              Item Condition
            </div>
            <div class="flex flex-wrap gap-2">
              <UButton
                v-for="cond in conditionFilterTabs"
                :key="cond.value"
                size="md"
                :color="activeCondition === cond.value ? 'secondary' : 'neutral'"
                :variant="activeCondition === cond.value ? 'solid' : 'outline'"
                :icon="cond.icon"
                :label="cond.label"
                class="min-h-10 rounded-full px-4 font-bold"
                @click="activeCondition = cond.value"
              />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2.5 border-t border-default pt-4">
            <UButton
              block
              size="lg"
              color="neutral"
              variant="outline"
              label="Reset All"
              class="min-h-12 rounded-full font-bold"
              @click="
                () => {
                  activeCategory = 'All'
                  activeCondition = 'all'
                  search = ''
                  appliedSearch = ''
                }
              "
            />
            <UButton
              block
              size="lg"
              color="primary"
              variant="solid"
              :label="`Show ${filteredProducts.length} Items`"
              class="min-h-12 rounded-full font-extrabold"
              @click="filterDrawerOpen = false"
            />
          </div>
        </div>
      </template>
    </USlideover>

    <!-- Flagship Centered Search-First Hero Stage (Desktop >= md) -->
    <section
      class="relative hidden overflow-hidden border-b border-default bg-elevated/35 py-10 sm:py-14 md:block"
    >
      <!-- Subtle Brand Mesh Glow -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute -top-28 -left-24 h-96 w-96 rounded-full bg-primary/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        class="pointer-events-none absolute top-12 right-0 h-80 w-80 rounded-full bg-secondary/10 blur-3xl"
      />

      <div
        class="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 sm:px-6 lg:grid-cols-12"
      >
        <!-- Left Stage: Asymmetric Editorial & Command Search (7 cols) -->
        <div class="min-w-0 space-y-6 lg:col-span-7">
          <div
            class="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-default/90 px-4 py-1.5 text-xs font-extrabold tracking-wider text-primary shadow-2xs backdrop-blur-md"
          >
            <span class="relative flex size-2">
              <span
                class="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-75"
              />
              <span class="relative inline-flex size-2 rounded-full bg-primary" />
            </span>
            <span>THE TROVE MARKETPLACE</span>
          </div>

          <h1
            class="font-display text-4xl text-center md:text-left font-extrabold tracking-tight text-highlighted sm:text-5xl lg:text-6xl lg:leading-[1.06]"
          >
            Everything you love,
            <span
              class="mt-1 block bg-linear-to-r from-primary via-primary to-secondary bg-clip-text text-transparent"
            >
              delivered with trust.
            </span>
          </h1>

          <div class="w-full text-center md:text-left">
            <p class="max-w-xl text-sm leading-relaxed text-muted sm:text-base">
              Shop brand-new, fairly used, and refurbished items from verified stores across tech,
              fashion, beauty, and home essentials—with every order protected by 6-digit PIN
              delivery escrow.
            </p>
          </div>

          <!-- Sculpted Search & Trending Tags Capsule -->
          <div
            class="max-w-2xl rounded-3xl border border-default bg-default/95 p-3 shadow-lg backdrop-blur-xl sm:p-4 space-y-4"
          >
            <div class="block">
              <RetailSearchBar v-model="search" class="w-full" @search="handleApplySearch" />
            </div>

            <div
              class="no-scrollbar flex items-center gap-2 overflow-x-auto md:mt-3 md:border-t md:border-default/70 md:pt-3 [scrollbar-width:none]"
            >
              <span
                class="inline-flex shrink-0 items-center gap-1 text-xs font-extrabold text-primary"
              >
                <UIcon name="i-mdi-fire" class="size-4" />
                <span>Hot:</span>
              </span>
              <button
                v-for="chip in popularSearchChips"
                :key="chip"
                type="button"
                class="min-h-9 shrink-0 cursor-pointer rounded-full border border-default bg-elevated/60 px-3.5 text-xs font-bold text-highlighted transition hover:-translate-y-0.5 hover:border-primary hover:bg-primary hover:text-white active:scale-95"
                @click="
                  () => {
                    search = chip
                    handleApplySearch(chip)
                  }
                "
              >
                {{ chip }}
              </button>
            </div>
          </div>

          <!-- Primary Action Buttons -->
          <div class="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
            <UButton
              to="/shop"
              size="xl"
              color="primary"
              variant="solid"
              label="Explore Full Catalog"
              trailing-icon="i-mdi-arrow-right"
              class="min-h-12 justify-center rounded-full px-8 font-extrabold shadow-md transition hover:-translate-y-0.5"
            />

            <UButton
              :to="sellerUrl"
              target="_blank"
              rel="noopener noreferrer"
              size="xl"
              color="neutral"
              variant="outline"
              icon="i-mdi-storefront-outline"
              label="Open a Store"
              class="min-h-12 justify-center rounded-full bg-default px-7 font-bold transition hover:-translate-y-0.5"
            />
          </div>
        </div>

        <!-- Right Stage: Interactive Super-App & Escrow Bento Card (5 cols) -->
        <div class="lg:col-span-5">
          <div
            class="space-y-4 rounded-3xl border border-default bg-default/90 p-5 shadow-xl backdrop-blur-xl sm:p-6"
          >
            <!-- Top Escrow Guarantee Header -->
            <div
              class="flex items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/8 p-4"
            >
              <div class="flex items-center gap-3">
                <span
                  class="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary text-white shadow-xs"
                >
                  <UIcon name="i-mdi-shield-lock-outline" class="size-6" />
                </span>
                <div>
                  <div class="text-sm font-extrabold text-highlighted"> 6-Digit PIN Escrow </div>
                  <div class="text-xs text-muted"> Payment releases only after delivery </div>
                </div>
              </div>
              <UBadge
                color="primary"
                variant="solid"
                size="xs"
                label="ACTIVE"
                class="rounded-full font-extrabold"
              />
            </div>

            <!-- 2 Interactive Stat / Action Tiles -->
            <div class="grid grid-cols-2 gap-3">
              <a
                href="#stores"
                class="group rounded-2xl border border-default bg-elevated/40 p-4 transition hover:-translate-y-0.5 hover:border-primary/50"
              >
                <div class="flex items-center justify-between">
                  <UIcon name="i-mdi-check-decagram" class="size-5 text-primary" />
                  <UIcon
                    name="i-mdi-arrow-top-right"
                    class="size-4 text-muted transition group-hover:text-primary"
                  />
                </div>
                <div class="mt-3 text-lg font-extrabold text-highlighted">
                  {{ featuredStores.length || '100%' }}
                </div>
                <div class="text-xs font-semibold text-muted">Verified Stores</div>
              </a>

              <a
                href="#trending"
                class="group rounded-2xl border border-default bg-elevated/40 p-4 transition hover:-translate-y-0.5 hover:border-primary/50"
              >
                <div class="flex items-center justify-between">
                  <UIcon name="i-mdi-moped-outline" class="size-5 text-secondary" />
                  <UIcon
                    name="i-mdi-arrow-top-right"
                    class="size-4 text-muted transition group-hover:text-primary"
                  />
                </div>
                <div class="mt-3 text-lg font-extrabold text-highlighted">Express</div>
                <div class="text-xs font-semibold text-muted">Rider Dispatch</div>
              </a>
            </div>

            <!-- Quick Ecosystem Vertical Switcher inside Bento -->
            <div class="space-y-2 border-t border-default pt-3.5">
              <div class="text-[11px] font-extrabold tracking-wider text-muted uppercase">
                Also on your Trove account
              </div>
              <div class="grid grid-cols-3 gap-2">
                <NuxtLink
                  to="/kitchen"
                  class="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-default bg-elevated/40 px-2.5 text-xs font-bold text-highlighted transition hover:border-primary hover:text-primary"
                >
                  <UIcon name="i-mdi-silverware-fork-knife" class="size-4 text-primary" />
                  <span>Kitchen</span>
                </NuxtLink>

                <NuxtLink
                  to="/rentals"
                  class="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-default bg-elevated/40 px-2.5 text-xs font-bold text-highlighted transition hover:border-primary hover:text-primary"
                >
                  <UIcon name="i-mdi-car-key" class="size-4 text-primary" />
                  <span>Rentals</span>
                </NuxtLink>

                <NuxtLink
                  to="/jobs"
                  class="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-default bg-elevated/40 px-2.5 text-xs font-bold text-highlighted transition hover:border-primary hover:text-primary"
                >
                  <UIcon name="i-mdi-briefcase-outline" class="size-4 text-primary" />
                  <span>Jobs</span>
                </NuxtLink>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Wide Interactive Bento Showcase Frame -->
      <div class="mx-auto mt-8 max-w-7xl px-4 sm:mt-12 sm:px-6">
        <div
          class="grid grid-cols-1 overflow-hidden rounded-3xl border border-default bg-default shadow-sm md:grid-cols-12"
        >
          <div class="relative h-64 sm:h-84 md:col-span-7">
            <img
              src="/images/retail.jpeg"
              alt="Curated retail storefront"
              class="size-full object-cover"
            />
            <div
              class="absolute bottom-3 left-3 flex items-center gap-2 rounded-full border border-default bg-default/90 px-3.5 py-1.5 text-xs font-bold text-highlighted backdrop-blur-md"
            >
              <UIcon name="i-mdi-shield-check" class="size-4 text-primary" />
              <span>6-Digit PIN Escrow Protected</span>
            </div>
          </div>

          <!-- Live 3-Item Interactive Sponsored / Featured Spotlight Card (5 cols) -->
          <div
            class="flex flex-col justify-between gap-3.5 border-t border-default bg-elevated/40 p-5 sm:p-6 md:col-span-5 md:border-t-0 md:border-l"
          >
            <div class="space-y-3">
              <div class="flex items-center justify-between">
                <UBadge
                  color="primary"
                  variant="soft"
                  size="sm"
                  icon="i-mdi-star-four-points"
                  :label="sponsoredItems.length ? 'SPONSORED SPOTLIGHT' : 'FEATURED PICKS'"
                  class="rounded-full font-extrabold"
                />
                <span class="text-xs font-semibold text-muted">
                  Top {{ heroFeaturedItems.length }} picks
                </span>
              </div>

              <div v-if="heroFeaturedItems.length" class="space-y-2.5">
                <NuxtLink
                  v-for="entry in heroFeaturedItems"
                  :key="entry.item.item_id"
                  :to="`/${entry.item.slug}`"
                  class="group flex items-center gap-3 rounded-2xl border border-default bg-default p-2.5 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-primary hover:shadow-md active:scale-[0.99]"
                  @click="entry.adId && trackAdClick(entry.adId)"
                >
                  <div class="size-15 shrink-0 overflow-hidden rounded-xl bg-muted">
                    <img
                      :src="entry.item.images?.[0] || '/images/retail.jpeg'"
                      :alt="entry.item.name"
                      class="size-full object-cover transition duration-300 group-hover:scale-110"
                    />
                  </div>

                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5 text-[11px] text-muted">
                      <span class="truncate">
                        {{ entry.item.sellers?.business_name || 'Trove Merchant' }}
                      </span>
                      <UIcon
                        v-if="entry.item.sellers?.is_verified"
                        name="i-mdi-check-decagram"
                        class="size-3.5 shrink-0 text-primary"
                      />
                      <UBadge
                        v-if="entry.adId"
                        color="warning"
                        variant="subtle"
                        size="xs"
                        label="Ad"
                        class="ml-auto shrink-0 font-bold"
                      />
                    </div>

                    <div
                      class="truncate text-sm font-extrabold text-highlighted transition group-hover:text-primary"
                    >
                      {{ entry.item.name }}
                    </div>

                    <div class="mt-0.5 text-xs font-extrabold text-primary">
                      {{ usePriceFormatter(Number(entry.item.price)) }}
                    </div>
                  </div>

                  <span
                    class="grid size-8 shrink-0 place-items-center rounded-full bg-elevated text-muted transition group-hover:bg-primary group-hover:text-white"
                  >
                    <UIcon name="i-mdi-arrow-top-right" class="size-4" />
                  </span>
                </NuxtLink>
              </div>
            </div>

            <div class="flex items-center justify-between border-t border-default pt-3.5 text-xs">
              <span class="text-muted">Promoted & verified stores</span>
              <NuxtLink
                to="/shop"
                class="inline-flex items-center gap-1 font-extrabold text-primary hover:underline"
              >
                <span>Explore All</span>
                <UIcon name="i-mdi-arrow-right" class="size-4" />
              </NuxtLink>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Sponsored Spotlights -->
    <section
      v-if="sponsoredItems.length > 0 && !appliedSearch"
      class="mx-auto my-8 max-w-7xl px-4 sm:px-6"
    >
      <div class="space-y-4 rounded-3xl border border-default bg-elevated/40 p-4 sm:p-6">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <span class="grid size-10 place-items-center rounded-2xl bg-primary/10 text-primary">
              <UIcon name="i-mdi-bullhorn-outline" class="size-5" />
            </span>
            <div>
              <h2 class="text-lg font-extrabold text-highlighted">Featured Spotlights</h2>
              <p class="text-xs text-muted">Promoted products from verified Trove sellers</p>
            </div>
          </div>
          <UBadge
            color="primary"
            variant="subtle"
            size="sm"
            label="Sponsored"
            class="rounded-full px-3 font-bold"
          />
        </div>

        <div class="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
          <div
            v-for="ad in sponsoredItems"
            :key="ad.adId"
            class="relative"
            @click.capture="trackAdClick(ad.adId)"
          >
            <UBadge
              color="primary"
              variant="solid"
              size="xs"
              label="Sponsored"
              class="absolute top-3 right-3 z-10 rounded-full font-bold"
            />
            <ViewsItemCard :item="ad.item" class="h-full" />
          </div>
        </div>
      </div>
    </section>
    <!-- Shop by Category -->
    <section id="categories" class="mx-auto max-w-7xl px-3.5 pt-4 pb-2 sm:px-6 sm:pt-8 sm:pb-4">
      <div class="mb-5 flex items-end justify-between gap-4">
        <div>
          <p class="text-[11px] font-extrabold tracking-widest text-primary uppercase">
            DEPARTMENTS
          </p>
          <h2 class="mt-0.5 text-xl font-extrabold tracking-tight text-highlighted sm:text-2xl">
            Shop by category
          </h2>
        </div>

        <UButton
          to="/shop"
          size="lg"
          color="primary"
          variant="ghost"
          trailing-icon="i-mdi-arrow-right"
          label="View all"
          class="min-h-11 rounded-full px-4 font-bold"
        />
      </div>

      <div
        class="no-scrollbar flex snap-x snap-mandatory items-stretch gap-3 overflow-x-auto pb-2 sm:grid sm:grid-cols-4 sm:overflow-visible lg:grid-cols-7 [scrollbar-width:none]"
      >
        <button
          v-for="category in categoryCards"
          :key="category.id"
          type="button"
          class="flex w-30 shrink-0 snap-start cursor-pointer flex-col items-center justify-center gap-2.5 rounded-3xl border p-4 text-center text-xs font-bold transition active:scale-[0.98] sm:w-auto"
          :class="
            activeCategory === category.id
              ? 'border-primary bg-primary text-white shadow-xs'
              : 'border-default bg-default text-highlighted hover:border-primary/50 hover:text-primary'
          "
          @click="activeCategory = activeCategory === category.id ? 'All' : category.id"
        >
          <span
            class="grid size-12 place-items-center rounded-2xl transition"
            :class="
              activeCategory === category.id
                ? 'bg-white/20 text-white'
                : 'bg-primary/10 text-primary'
            "
          >
            <UIcon
              :name="
                category.icon
                  ? category.icon.startsWith('i-')
                    ? category.icon
                    : `i-mdi-${category.icon}`
                  : 'i-mdi-tag-outline'
              "
              class="size-7"
            />
          </span>
          <span class="line-clamp-1">{{ category.name }}</span>
        </button>
      </div>
    </section>

    <!-- Verified Merchants Rail -->
    <section
      v-if="featuredStores.length > 0 && !appliedSearch"
      id="stores"
      class="mx-auto max-w-7xl px-4 pt-6 pb-2 sm:px-6"
    >
      <div class="mb-4 flex items-center justify-between gap-3">
        <div>
          <p class="text-[11px] font-extrabold tracking-widest text-primary uppercase">
            TRUSTED MERCHANTS
          </p>
          <h2 class="mt-0.5 text-lg font-extrabold tracking-tight text-highlighted sm:text-xl">
            Explore active stores
          </h2>
        </div>

        <UButton
          to="/stores"
          size="md"
          color="neutral"
          variant="outline"
          trailing-icon="i-mdi-arrow-right"
          label="All Stores"
          class="min-h-10 rounded-full px-4 font-bold"
        />
      </div>

      <div
        class="no-scrollbar flex items-stretch gap-3 overflow-x-auto pb-2 sm:grid sm:grid-cols-3 sm:overflow-visible lg:grid-cols-6 [scrollbar-width:none]"
      >
        <NuxtLink
          v-for="store in featuredStores"
          :key="store.id"
          :to="`/stores/${store.slug}`"
          class="flex w-44 shrink-0 items-center gap-3 rounded-2xl border border-default bg-default p-3 transition hover:border-primary/50 sm:w-auto"
        >
          <img
            :src="store.logo_url || '/icons/logo-light1.png'"
            :alt="store.business_name"
            class="size-11 shrink-0 rounded-xl border border-default object-cover"
          />
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1">
              <span class="truncate text-xs font-extrabold text-highlighted">
                {{ store.business_name }}
              </span>
              <UIcon
                v-if="store.is_verified"
                name="i-mdi-check-decagram"
                class="size-3.5 shrink-0 text-primary"
              />
            </div>
            <div class="truncate text-[11px] text-muted">Visit store →</div>
          </div>
        </NuxtLink>
      </div>
    </section>

    <!-- Trending Products & Search Results -->
    <section
      id="trending"
      class="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 scroll-mt-32 md:scroll-mt-24"
    >
      <div class="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p class="text-[11px] font-extrabold tracking-widest text-primary uppercase">
            {{ appliedSearch ? 'SEARCH RESULTS' : 'CURATED FOR YOU' }}
          </p>
          <h2 class="mt-0.5 text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl">
            {{ appliedSearch ? `Results for "${appliedSearch}"` : 'Trending right now' }}
          </h2>
        </div>

        <!-- Larger One-Thumb Filter Pills -->
        <div class="flex flex-col gap-2 lg:items-end">
          <div
            class="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0 [scrollbar-width:none]"
          >
            <UButton
              v-if="appliedSearch"
              size="lg"
              color="warning"
              variant="soft"
              icon="i-mdi-close"
              label="Clear search"
              class="min-h-11 shrink-0 rounded-full px-4 font-bold"
              @click="
                () => {
                  search = ''
                  appliedSearch = ''
                }
              "
            />
            <UButton
              v-for="tab in quickFilterTabs"
              :key="String(tab.value)"
              size="lg"
              :color="activeCategory === tab.value ? 'primary' : 'neutral'"
              :variant="activeCategory === tab.value ? 'solid' : 'outline'"
              class="min-h-11 shrink-0 rounded-full px-5 font-bold"
              @click="activeCategory = tab.value"
            >
              {{ tab.label }}
            </UButton>
          </div>

          <div
            class="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0 [scrollbar-width:none]"
          >
            <UButton
              v-for="cond in conditionFilterTabs"
              :key="cond.value"
              size="md"
              :color="activeCondition === cond.value ? 'secondary' : 'neutral'"
              :variant="activeCondition === cond.value ? 'soft' : 'ghost'"
              :icon="cond.icon"
              :label="cond.label"
              class="min-h-10 shrink-0 rounded-full px-4 font-semibold"
              @click="activeCondition = cond.value"
            />
          </div>
        </div>
      </div>

      <!-- Loading Skeletons -->
      <div
        v-if="(status === 'pending' || searchStatus === 'pending') && filteredProducts.length === 0"
        class="grid grid-cols-2 gap-2.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4"
      >
        <USkeleton v-for="n in 8" :key="n" class="h-72 rounded-3xl" />
      </div>

      <!-- Live Product Cards Grid -->
      <div
        v-else-if="filteredProducts.length"
        class="grid grid-cols-2 gap-2.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4"
      >
        <ViewsItemCard v-for="item in filteredProducts" :key="item.item_id" :item="item" />
      </div>

      <!-- Empty State -->
      <div
        v-else
        class="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-default bg-elevated/30 px-4 py-16 text-center"
      >
        <span class="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
          <UIcon name="i-mdi-magnify-close" class="size-8" />
        </span>
        <h3 class="text-base font-extrabold text-highlighted">No products found</h3>
        <p class="text-xs text-muted">Try clearing your filters or searching another keyword.</p>
        <UButton
          size="lg"
          color="primary"
          class="mt-2 min-h-11 rounded-full px-6 font-bold"
          label="Clear filters"
          @click="
            () => {
              search = ''
              appliedSearch = ''
              activeCategory = 'All'
              activeCondition = 'all'
            }
          "
        />
      </div>
    </section>
    <!-- Promotional Collection Banner -->
    <section id="deals" class="mx-auto max-w-7xl px-4 pb-14 sm:px-6 sm:pb-16">
      <div
        class="grid grid-cols-1 overflow-hidden rounded-3xl border border-default bg-elevated/50 shadow-xs lg:grid-cols-12"
      >
        <div class="flex flex-col justify-center space-y-4 p-7 sm:p-12 lg:col-span-5">
          <p class="text-[11px] font-extrabold tracking-widest text-primary uppercase">
            A BETTER WAY TO DISCOVER
          </p>
          <h2 class="text-3xl font-extrabold tracking-tight text-highlighted sm:text-4xl">
            Good finds.<br />Great prices.
          </h2>
          <p class="text-sm leading-relaxed text-muted">
            Explore verified sellers, compare item conditions, and enjoy protected doorstep
            delivery.
          </p>
          <div>
            <UButton
              to="/shop"
              color="primary"
              size="xl"
              trailing-icon="i-mdi-arrow-top-right"
              class="min-h-12 rounded-full px-7 font-bold"
            >
              Explore the collection
            </UButton>
          </div>
        </div>

        <div class="h-64 lg:col-span-7 lg:h-auto">
          <img
            src="/images/fashion.png"
            alt="Fashion shopping collection"
            class="size-full object-cover"
          />
        </div>
      </div>
    </section>

    <!-- Why Trove -->
    <section id="top-sellers" class="mx-auto max-w-7xl px-4 pb-16 sm:px-6 sm:pb-20">
      <div class="mb-8 text-center">
        <p class="mb-1 text-[11px] font-extrabold tracking-widest text-primary uppercase">
          THE TROVE EXPERIENCE
        </p>
        <h2 class="text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl">
          More than just shopping.
        </h2>
        <p class="mt-1 text-sm text-muted">
          A unified marketplace built for trust, speed, and convenience.
        </p>
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-3xl border border-default bg-default p-5">
          <span class="mb-4 grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary">
            <UIcon name="i-mdi-shield-lock-outline" class="size-5" />
          </span>
          <h3 class="text-sm font-extrabold text-highlighted">PIN-protected escrow</h3>
          <p class="mt-1.5 text-xs leading-relaxed text-muted">
            Sellers only receive funds after you verify delivery with your 6-digit PIN.
          </p>
        </div>

        <div class="rounded-3xl border border-default bg-default p-5">
          <span class="mb-4 grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary">
            <UIcon name="i-mdi-storefront-outline" class="size-5" />
          </span>
          <h3 class="text-sm font-extrabold text-highlighted">Verified merchants</h3>
          <p class="mt-1.5 text-xs leading-relaxed text-muted">
            Explore independent stores and KYC-verified brands across the platform.
          </p>
        </div>

        <div class="rounded-3xl border border-default bg-default p-5">
          <span class="mb-4 grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary">
            <UIcon name="i-mdi-heart-outline" class="size-5" />
          </span>
          <h3 class="text-sm font-extrabold text-highlighted">Save your favourites</h3>
          <p class="mt-1.5 text-xs leading-relaxed text-muted">
            Bookmark items to your wishlist and check back anytime.
          </p>
        </div>

        <div class="rounded-3xl border border-default bg-default p-5">
          <span class="mb-4 grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary">
            <UIcon name="i-mdi-shopping-outline" class="size-5" />
          </span>
          <h3 class="text-sm font-extrabold text-highlighted">One super-app</h3>
          <p class="mt-1.5 text-xs leading-relaxed text-muted">
            Shop retail, order hot meals, rent vehicles & stays, and find jobs in one place.
          </p>
        </div>
      </div>
    </section>
  </div>
</template>
