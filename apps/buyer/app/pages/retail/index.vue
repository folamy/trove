<script setup lang="ts">
definePageMeta({ layout: false })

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
const mobileMenuOpen = ref(false)
const activeCondition = ref<string>('all')

const conditionFilterTabs = [
  { label: 'All Conditions', value: 'all', icon: 'i-mdi-layers-outline' },
  ...ITEM_CONDITIONS
]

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
    document.getElementById('trending')?.scrollIntoView({ behavior: 'smooth' })
  }
}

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
  <UApp>
    <PwaInstallBanner app-name="Trove e-Market" />
    <div class="min-h-dvh bg-default text-default">
      <div
        class="flex min-h-8 flex-wrap items-center justify-center gap-2 bg-slate-950 px-3 text-center text-[11px] font-medium text-white dark:border-b dark:border-default"
      >
        <span>Discover more. Shop smarter.</span>
        <span class="text-primary">•</span>
        <span class="text-slate-300">Explore amazing finds across Nigeria</span>
      </div>

      <header class="sticky top-0 z-40 border-b border-default bg-default/90 backdrop-blur-md">
        <div class="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <NuxtLink to="/retail" class="inline-flex shrink-0 items-center">
            <img src="/icons/light-logo.png" alt="Trove" class="h-10 w-auto dark:hidden" />
            <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-10 w-auto dark:block" />
          </NuxtLink>

          <div class="hidden max-w-lg flex-1 md:block">
            <RetailSearchBar v-model="search" class="max-w-xl" @search="handleApplySearch" />
          </div>

          <div class="hidden items-center gap-1.5 md:flex">
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-mdi-heart-outline"
              label="Wishlist"
              :to="isLoggedIn ? '/users/wishlist' : '/wishlist'"
            >
              <template v-if="wishlistCount" #trailing>
                <UBadge color="primary" size="xs">{{ wishlistCount }}</UBadge>
              </template>
            </UButton>

            <UButton
              color="neutral"
              variant="ghost"
              icon="i-mdi-shopping-outline"
              label="Bag"
              to="/cart"
            >
              <template v-if="cartLength" #trailing>
                <UBadge color="primary" size="xs">{{ cartLength }}</UBadge>
              </template>
            </UButton>

            <NotificationsBell portal="buyer" />

            <DarkModeSwitch color="neutral" variant="ghost" />

            <UButton color="primary" variant="solid" to="/users" class="ml-1 rounded-full px-5">
              Sign in
            </UButton>
          </div>

          <div class="flex items-center gap-1 md:hidden">
            <DarkModeSwitch color="neutral" variant="ghost" />
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-mdi-menu"
              aria-label="Open menu"
              @click="mobileMenuOpen = !mobileMenuOpen"
            />
          </div>
        </div>

        <!-- Vertical Switcher Sub-nav -->
        <div class="hidden border-t border-default md:block">
          <div class="mx-auto flex h-12 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6">
            <div class="flex items-center gap-1 rounded-lg bg-muted p-1">
              <NuxtLink
                to="/retail"
                class="inline-flex items-center gap-1.5 rounded-md bg-default px-3 py-2.5 text-sm font-bold text-primary shadow-xs"
              >
                <UIcon name="i-mdi-shopping-outline" class="size-4" />
                Retail
              </NuxtLink>
              <NuxtLink
                to="/rentals"
                class="inline-flex items-center gap-1.5 rounded-md px-3 py-2.5 text-sm font-semibold text-muted transition hover:text-primary"
              >
                <UIcon name="i-mdi-car-key" class="size-4" />
                Rentals
              </NuxtLink>
              <NuxtLink
                to="/kitchen"
                class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-muted transition hover:text-primary"
              >
                <UIcon name="i-mdi-silverware-fork-knife" class="size-4" />
                Kitchen
              </NuxtLink>
              <NuxtLink
                to="/jobs"
                class="inline-flex items-center gap-1.5 rounded-md px-3 py-2.5 text-sm font-semibold text-muted transition hover:text-primary"
              >
                <UIcon name="i-mdi-briefcase-outline" class="size-4" />
                Jobs
              </NuxtLink>
            </div>

            <nav class="flex items-center gap-6 text-sm font-medium text-muted">
              <a href="#categories" class="transition hover:text-primary">Categories</a>
              <a href="#trending" class="transition hover:text-primary">Trending</a>
              <a href="#deals" class="transition hover:text-primary">Special offers</a>
              <a href="#top-sellers" class="transition hover:text-primary">Why Trove</a>
            </nav>

            <div class="flex items-center gap-4">
              <NuxtLink
                :to="sellerUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1.5 text-sm font-semibold text-primary transition hover:opacity-80"
              >
                <UIcon name="i-mdi-storefront-outline" class="size-6" />
                <span>Sell on Trove</span>
              </NuxtLink>

              <span class="h-3.5 w-px bg-default" aria-hidden="true" />

              <div class="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                <UIcon name="i-mdi-map-marker-outline" class="size-4 text-primary" />
                <span>Nigeria</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Mobile Slide-down Menu -->
        <div
          v-if="mobileMenuOpen"
          class="space-y-3 border-t border-default bg-default px-4 py-4 md:hidden"
        >
          <RetailSearchBar
            v-model="search"
            @search="
              (q: string) => {
                handleApplySearch(q)
                mobileMenuOpen = false
              }
            "
          />
          <!-- Change grid-cols-3 to grid-cols-4 and add the Kitchen link -->
          <div class="grid grid-cols-4 gap-1.5">
            <NuxtLink
              to="/retail"
              class="rounded-lg bg-primary/10 py-2 text-center text-xs font-bold text-primary"
              @click="mobileMenuOpen = false"
            >
              Retail
            </NuxtLink>
            <NuxtLink
              to="/rentals"
              class="rounded-lg bg-muted py-2 text-center text-xs font-semibold text-muted"
              @click="mobileMenuOpen = false"
            >
              Rentals
            </NuxtLink>
            <NuxtLink
              to="/kitchen"
              class="rounded-lg bg-muted py-2 text-center text-xs font-semibold text-muted"
              @click="mobileMenuOpen = false"
            >
              Kitchen
            </NuxtLink>
            <NuxtLink
              to="/jobs"
              class="rounded-lg bg-muted py-2 text-center text-xs font-semibold text-muted"
              @click="mobileMenuOpen = false"
            >
              Jobs
            </NuxtLink>
          </div>

          <nav class="flex flex-col divide-y divide-default text-sm">
            <a href="#categories" class="py-2.5 text-muted" @click="mobileMenuOpen = false">
              Categories
            </a>
            <a href="#trending" class="py-2.5 text-muted" @click="mobileMenuOpen = false">
              Trending products
            </a>
            <NuxtLink
              :to="sellerUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-2 py-2.5 font-medium text-muted hover:text-primary"
              @click="mobileMenuOpen = false"
            >
              <UIcon name="i-mdi-storefront-outline" class="size-4 text-primary" />
              <span>Sell on Trove</span>
            </NuxtLink>
            <NuxtLink
              to="/users"
              class="py-2.5 font-semibold text-primary"
              @click="mobileMenuOpen = false"
            >
              Sign in
            </NuxtLink>
          </nav>
        </div>
      </header>
      <main>
        <!-- Hero Section -->
        <section class="border-b border-default bg-muted/60 py-10 sm:py-16">
          <div
            class="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12"
          >
            <div class="space-y-5 lg:col-span-6">
              <UBadge color="primary" variant="subtle" class="tracking-widest uppercase">
                THE TROVE MARKETPLACE
              </UBadge>

              <h1
                class="text-4xl font-extrabold tracking-tight text-highlighted sm:text-5xl lg:text-6xl"
              >
                Find your next
                <span class="block text-primary">favourite thing.</span>
              </h1>

              <p class="max-w-md text-sm leading-relaxed text-muted sm:text-base">
                From everyday essentials to extraordinary finds. Discover products from verified
                sellers across Nigeria.
              </p>

              <div class="flex flex-wrap items-center gap-3 pt-1">
                <UButton
                  to="/shop"
                  color="primary"
                  size="xl"
                  trailing-icon="i-mdi-arrow-top-right"
                  class="rounded-full px-6 font-bold"
                >
                  Explore full catalog
                </UButton>

                <UButton
                  to="#categories"
                  color="neutral"
                  variant="outline"
                  size="xl"
                  class="rounded-full px-6"
                >
                  Browse categories
                </UButton>
              </div>
            </div>

            <div class="relative lg:col-span-6">
              <div
                class="h-72 overflow-hidden rounded-2xl rounded-tr-[88px] border border-default bg-elevated shadow-lg sm:h-96"
              >
                <img
                  src="/images/retail.jpeg"
                  alt="Modern fashion and retail store"
                  class="size-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        <!-- Sponsored Picks Section -->
        <section
          v-if="sponsoredItems.length > 0 && !appliedSearch"
          class="mx-auto my-10 max-w-full px-4 sm:px-6"
        >
          <div class="space-y-4 rounded-2xl border border-warning/30 bg-warning/5 p-4 sm:p-6">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <UIcon name="i-mdi-bullhorn-outline" class="size-5 text-warning" />
                <div>
                  <h2 class="text-lg font-extrabold text-highlighted">Sponsored Picks</h2>
                  <p class="text-xs text-muted">Promoted products from verified Trove sellers</p>
                </div>
              </div>
              <UBadge color="warning" variant="subtle" size="xs" label="Sponsored" />
            </div>

            <div class="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
              <div
                v-for="ad in sponsoredItems"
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
          </div>
        </section>

        <!-- Category Section -->
        <section id="categories" class="mx-auto max-w-full px-4 py-4 sm:px-6 sm:py-6 my-8">
          <div class="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p class="mb-1 text-[11px] font-extrabold tracking-widest text-primary uppercase">
                EXPLORE THE MARKETPLACE
              </p>
              <h2 class="text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl">
                Shop by category
              </h2>
              <p class="mt-1 text-sm text-muted">
                Everything you're looking for, all in one place.
              </p>
            </div>

            <UButton
              to="/shop"
              color="accent"
              variant="ghost"
              trailing-icon="i-mdi-arrow-right"
              label="View all products"
            />
          </div>

          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            <button
              v-for="category in categoryCards"
              :key="category.id"
              type="button"
              class="flex cursor-pointer flex-col items-center justify-center gap-2.5 rounded-xl border p-4 text-center text-xs font-semibold transition"
              :class="
                activeCategory === category.id
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-default bg-elevated/60 text-highlighted hover:border-primary/50 hover:text-primary'
              "
              @click="activeCategory = activeCategory === category.id ? 'All' : category.id"
            >
              <span class="grid size-11 place-items-center rounded-full bg-muted text-primary">
                <UIcon
                  :name="
                    category.icon
                      ? category.icon.startsWith('i-')
                        ? category.icon
                        : `i-mdi-${category.icon}`
                      : 'i-mdi-tag-outline'
                  "
                  class="size-8"
                />
              </span>
              <span class="line-clamp-1">{{ category.name }}</span>
            </button>
          </div>
        </section>
        <!-- Trending Products & Search Results Section -->
        <section id="trending" class="mx-auto max-w-7xl px-4 pb-10 sm:px-6 sm:pb-20">
          <div class="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p class="mb-1 text-[11px] font-extrabold tracking-widest text-primary uppercase">
                {{ appliedSearch ? 'SEARCH RESULTS' : 'CURATED FOR YOU' }}
              </p>
              <h2 class="text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl">
                {{ appliedSearch ? `Results for "${appliedSearch}"` : 'Trending right now' }}
              </h2>
              <p class="mt-1 text-sm text-muted">
                {{
                  appliedSearch
                    ? `Showing ${filteredProducts.length} matching product(s)`
                    : "Products everyone's talking about."
                }}
              </p>
            </div>

            <!-- Quick Filter Pills (Category + Condition) -->
            <div class="flex flex-col items-start gap-2 sm:items-end">
              <div class="flex flex-wrap gap-1.5">
                <UButton
                  v-if="appliedSearch"
                  size="xs"
                  color="warning"
                  variant="soft"
                  icon="i-mdi-close"
                  label="Clear search"
                  class="rounded-full px-3"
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
                  size="sm"
                  :color="activeCategory === tab.value ? 'primary' : 'neutral'"
                  :variant="activeCategory === tab.value ? 'solid' : 'outline'"
                  class="rounded-full px-3.5"
                  @click="activeCategory = tab.value"
                >
                  {{ tab.label }}
                </UButton>
              </div>

              <div class="flex flex-wrap gap-1.5">
                <UButton
                  v-for="cond in conditionFilterTabs"
                  :key="cond.value"
                  size="xs"
                  :color="activeCondition === cond.value ? 'secondary' : 'neutral'"
                  :variant="activeCondition === cond.value ? 'soft' : 'ghost'"
                  :icon="cond.icon"
                  :label="cond.label"
                  class="rounded-full px-3"
                  @click="activeCondition = cond.value"
                />
              </div>
            </div>
          </div>

          <!-- Loading Skeletons -->
          <div
            v-if="
              (status === 'pending' || searchStatus === 'pending') && filteredProducts.length === 0
            "
            class="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4"
          >
            <USkeleton v-for="n in 8" :key="n" class="h-72 rounded-xl" />
          </div>

          <!-- Live Product Cards Grid -->
          <div
            v-else-if="filteredProducts.length"
            class="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4"
          >
            <ViewsItemCard v-for="item in filteredProducts" :key="item.item_id" :item="item" />
          </div>

          <!-- Empty State -->
          <div
            v-else
            class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-default bg-elevated/40 px-4 py-16 text-center"
          >
            <UIcon name="i-mdi-magnify-close" class="size-10 text-muted" />
            <h3 class="text-base font-bold text-highlighted">No products found</h3>
            <p class="text-xs text-muted">Try another search term or category.</p>
            <UButton
              color="primary"
              class="mt-2"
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
        <!-- Promotional Banner -->
        <section id="deals" class="mx-auto max-w-7xl px-4 pb-14 sm:px-6 sm:pb-20">
          <div
            class="grid grid-cols-1 overflow-hidden rounded-2xl border border-primary/20 bg-orange-50 lg:grid-cols-12 dark:bg-orange-950/35"
          >
            <div class="flex flex-col justify-center space-y-4 p-8 sm:p-12 lg:col-span-5">
              <p class="text-[11px] font-extrabold tracking-widest text-primary uppercase">
                A BETTER WAY TO DISCOVER
              </p>
              <h2 class="text-3xl font-extrabold tracking-tight text-highlighted sm:text-4xl">
                Good finds.<br />Great prices.
              </h2>
              <p class="text-sm leading-relaxed text-muted">
                Explore exciting products and discover verified sellers offering special deals
                across Nigeria.
              </p>
              <div>
                <UButton
                  to="/shop"
                  color="primary"
                  size="lg"
                  trailing-icon="i-mdi-arrow-top-right"
                  class="rounded-full px-6"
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
        <section id="top-sellers" class="mx-auto max-w-7xl px-4 pb-16 sm:px-6 sm:pb-24">
          <div class="mb-10 text-center">
            <p class="mb-1 text-[11px] font-extrabold tracking-widest text-primary uppercase">
              THE TROVE EXPERIENCE
            </p>
            <h2 class="text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl">
              More than just shopping.
            </h2>
            <p class="mt-1 text-sm text-muted">
              A marketplace designed around the way you discover and shop.
            </p>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div class="rounded-xl border border-default bg-elevated/50 p-5">
              <span
                class="mb-4 grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"
              >
                <UIcon name="i-mdi-storefront-outline" class="size-5" />
              </span>
              <h3 class="text-sm font-bold text-highlighted">Discover sellers</h3>
              <p class="mt-1.5 text-xs leading-relaxed text-muted">
                Explore products from independent businesses and trusted brands.
              </p>
            </div>

            <div class="rounded-xl border border-default bg-elevated/50 p-5">
              <span
                class="mb-4 grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"
              >
                <UIcon name="i-mdi-magnify" class="size-5" />
              </span>
              <h3 class="text-sm font-bold text-highlighted">Find more easily</h3>
              <p class="mt-1.5 text-xs leading-relaxed text-muted">
                Search and filter products across every category effortlessly.
              </p>
            </div>

            <div class="rounded-xl border border-default bg-elevated/50 p-5">
              <span
                class="mb-4 grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"
              >
                <UIcon name="i-mdi-heart-outline" class="size-5" />
              </span>
              <h3 class="text-sm font-bold text-highlighted">Save your favourites</h3>
              <p class="mt-1.5 text-xs leading-relaxed text-muted">
                Keep the products you love saved to your wishlist anytime.
              </p>
            </div>

            <div class="rounded-xl border border-default bg-elevated/50 p-5">
              <span
                class="mb-4 grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"
              >
                <UIcon name="i-mdi-shopping-outline" class="size-5" />
              </span>
              <h3 class="text-sm font-bold text-highlighted">One marketplace</h3>
              <p class="mt-1.5 text-xs leading-relaxed text-muted">
                Shop retail, rent vehicles & homes, and find jobs on one platform.
              </p>
            </div>
          </div>
        </section>
      </main>

      <!-- Footer -->
      <footer class="border-t border-default bg-elevated/40 px-4 pt-12 pb-6 sm:px-6">
        <div class="mx-auto grid max-w-7xl grid-cols-2 gap-8 pb-10 md:grid-cols-5">
          <div class="col-span-2 space-y-3">
            <NuxtLink to="/retail" class="inline-flex items-center">
              <img src="/icons/light-logo.png" alt="Trove" class="h-9 w-auto dark:hidden" />
              <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-9 w-auto dark:block" />
            </NuxtLink>
            <p class="max-w-xs text-xs leading-relaxed text-muted">
              More than a marketplace. Discover products, rentals, and career opportunities across
              Nigeria.
            </p>
          </div>

          <div class="flex flex-col gap-2.5 text-xs">
            <h4 class="font-bold text-highlighted">Marketplace</h4>
            <NuxtLink to="/retail" class="text-muted hover:text-primary">Retail</NuxtLink>
            <NuxtLink to="/rentals" class="text-muted hover:text-primary">Rentals</NuxtLink>
            <NuxtLink to="/jobs" class="text-muted hover:text-primary">Jobs</NuxtLink>
          </div>

          <div class="flex flex-col gap-2.5 text-xs">
            <h4 class="font-bold text-highlighted">Explore</h4>
            <a href="#categories" class="text-muted hover:text-primary">Categories</a>
            <a href="#trending" class="text-muted hover:text-primary">Trending</a>
            <a href="#deals" class="text-muted hover:text-primary">Special offers</a>
          </div>

          <div class="flex flex-col gap-2.5 text-xs">
            <h4 class="font-bold text-highlighted">Account</h4>
            <NuxtLink to="/users" class="text-muted hover:text-primary">Sign in</NuxtLink>
            <NuxtLink
              :to="isLoggedIn ? '/users/wishlist' : '/wishlist'"
              class="text-muted hover:text-primary"
              >Wishlist</NuxtLink
            >
            <NuxtLink to="/users/orders" class="text-muted hover:text-primary">My orders</NuxtLink>
          </div>
        </div>

        <div
          class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 border-t border-default pt-5 text-[11px] text-dimmed"
        >
          <span>© {{ new Date().getFullYear() }} Trove. All rights reserved.</span>
          <span>Made for Nigeria 🇳🇬</span>
        </div>
      </footer>
    </div>
  </UApp>
</template>
