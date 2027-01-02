<script setup lang="ts">
const route = useRoute()
const supabase = useSupabaseClient<Database>()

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

definePageMeta({
  middleware: ['reset-page-title']
})

const search = ref(typeof route.query.q === 'string' ? route.query.q : '')
const debouncedSearch = ref(search.value.trim())
const selectedCategory = ref<string | number>(
  typeof route.query.category === 'string' && route.query.category ? route.query.category : 'all'
)

const selectedMaker = ref(typeof route.query.maker === 'string' ? route.query.maker.trim() : '')
const inStockOnly = ref(false)
const sortBy = ref<'newest' | 'price_asc' | 'price_desc' | 'rating'>('newest')
const page = ref(1)
const pageSize = 12

const sortOptions = [
  { label: 'Newest Arrivals', value: 'newest' },
  { label: 'Top Rated', value: 'rating' },
  { label: 'Price: Low to High', value: 'price_asc' },
  { label: 'Price: High to Low', value: 'price_desc' }
]

let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(search, val => {
  if (searchTimer) {
    clearTimeout(searchTimer)
  }
  searchTimer = setTimeout(() => {
    debouncedSearch.value = val.trim()
    page.value = 1
  }, 350)
})

watch([selectedCategory, inStockOnly, sortBy], () => {
  page.value = 1
})

const { setPageTitle } = usePageTitle()
setPageTitle({ title: 'Shop Catalog' })

const filterDrawerOpen = ref(false)

const { data: categories } = await useAsyncData(
  'shop-categories',
  async () => {
    const { data } = await supabase
      .from('categories')
      .select('*')
      .order('name', { ascending: true })

    return ((data ?? []) as Record<string, unknown>[])
      .map(cat => ({
        id: (cat.category_id ?? cat.id) as string | number,
        name: String(cat.name ?? '')
      }))
      .filter(cat => cat.name.trim().toLowerCase() !== 'jobs & services')
  },
  { default: () => [] }
)

const { data: catalogData, status } = await useAsyncData<{
  items: ItemDetailWithSeller[]
  totalCount: number
}>(
  () =>
    `shop-catalog-${page.value}-${selectedCategory.value}-${inStockOnly.value}-${sortBy.value}-${debouncedSearch.value}`,
  async () => {
    const from = (page.value - 1) * pageSize
    const to = from + pageSize - 1

    let query = supabase
      .from('items')
      .select(ITEM_DETAIL_SELECT, { count: 'exact' })
      .eq('published', true)

    if (selectedCategory.value !== 'all') {
      const asNum = Number(selectedCategory.value)
      if (Number.isFinite(asNum)) {
        query = query.eq('category_id', asNum)
      } else {
        const matchedCat = (categories.value ?? []).find(
          c => c.name.toLowerCase() === String(selectedCategory.value).toLowerCase()
        )
        if (matchedCat) {
          query = query.eq('category_id', Number(matchedCat.id))
        }
      }
    }

    if (selectedMaker.value) {
      const asMakerId = Number(selectedMaker.value)
      if (Number.isFinite(asMakerId)) {
        query = query.eq('maker', asMakerId)
      } else {
        const { data: matchedMakers } = await supabase
          .from('makers')
          .select('id')
          .ilike('name', selectedMaker.value)

        const makerIds = (matchedMakers ?? []).map(m => m.id)
        if (makerIds.length > 0) {
          query = query.in('maker', makerIds)
        } else {
          return { items: [], totalCount: 0 }
        }
      }
    }

    if (inStockOnly.value) {
      query = query.gt('qty_in_store', 0)
    }

    if (debouncedSearch.value) {
      query = query.or(
        `name.ilike.%${debouncedSearch.value}%,description.ilike.%${debouncedSearch.value}%`
      )
    }

    if (sortBy.value === 'price_asc') {
      query = query.order('price', { ascending: true })
    } else if (sortBy.value === 'price_desc') {
      query = query.order('price', { ascending: false })
    } else if (sortBy.value === 'rating') {
      query = query.order('rating', { ascending: false, nullsFirst: false })
    } else {
      query = query.order('created_at', { ascending: false })
    }

    const { data, count, error } = await query.range(from, to)
    if (error) {
      console.error('Error loading shop catalog:', error.message)
      return { items: [], totalCount: 0 }
    }

    return {
      items: (data as unknown as ItemDetailWithSeller[]) ?? [],
      totalCount: count ?? 0
    }
  },
  {
    default: () => ({ items: [], totalCount: 0 }),
    watch: [page, selectedCategory, inStockOnly, sortBy, debouncedSearch]
  }
)

const hasActiveFilters = computed(
  () =>
    Boolean(debouncedSearch.value) ||
    selectedCategory.value !== 'all' ||
    Boolean(selectedMaker.value) ||
    inStockOnly.value ||
    sortBy.value !== 'newest'
)

watch([selectedCategory, selectedMaker, inStockOnly, sortBy], () => {
  page.value = 1
})

const activeFilterCount = computed(() => {
  let count = 0
  if (selectedCategory.value !== 'all') {
    count += 1
  }
  if (selectedMaker.value) {
    count += 1
  }
  if (inStockOnly.value) {
    count += 1
  }
  if (sortBy.value !== 'newest') {
    count += 1
  }
  return count
})

function resetFilters() {
  search.value = ''
  debouncedSearch.value = ''
  selectedCategory.value = 'all'
  selectedMaker.value = ''
  inStockOnly.value = false
  sortBy.value = 'newest'
  page.value = 1
}

useSeoMeta({
  title: 'Shop All Products | Trove',
  description: 'Browse verified products across every category on Trove.'
})
</script>
<template>
  <div>
    <!-- STICKY MOBILE CATALOG SEARCH, FILTER & CATEGORY BAR (< md) -->
    <div
      class="sticky top-14 z-30 space-y-2 border-b border-default bg-default/95 px-3.5 py-2.5 backdrop-blur-xl md:hidden"
    >
      <div class="flex items-center gap-2">
        <UInput
          v-model="search"
          size="lg"
          icon="i-mdi-magnify"
          placeholder="Search catalog..."
          class="min-w-0 flex-1"
        >
          <template v-if="search" #trailing>
            <UButton
              round
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-mdi-close"
              aria-label="Clear search"
              @click="search = ''"
            />
          </template>
        </UInput>

        <UButton
          type="button"
          size="lg"
          :color="activeFilterCount > 0 ? 'primary' : 'neutral'"
          :variant="activeFilterCount > 0 ? 'solid' : 'outline'"
          icon="i-mdi-tune-variant"
          aria-label="Filter and sort"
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

      <!-- Horizontal Quick Category Strip -->
      <div
        class="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]"
      >
        <UButton
          size="sm"
          :color="selectedCategory === 'all' ? 'primary' : 'neutral'"
          :variant="selectedCategory === 'all' ? 'solid' : 'soft'"
          label="All"
          class="min-h-8.5 shrink-0 rounded-full px-3.5 font-extrabold"
          @click="selectedCategory = 'all'"
        />
        <UButton
          v-for="cat in categories"
          :key="cat.id"
          size="sm"
          :color="String(selectedCategory) === String(cat.id) ? 'primary' : 'neutral'"
          :variant="String(selectedCategory) === String(cat.id) ? 'solid' : 'soft'"
          :label="cat.name"
          class="min-h-8.5 shrink-0 rounded-full px-3.5 font-bold"
          @click="selectedCategory = cat.id"
        />
      </div>
    </div>

    <!-- Mobile Filter & Sort Bottom Slideover (< md) -->
    <USlideover v-model:open="filterDrawerOpen" title="Sort & Filter Catalog" side="bottom">
      <template #body>
        <div class="space-y-5 pb-4">
          <div class="space-y-2">
            <div class="text-xs font-extrabold tracking-wider text-muted uppercase">Sort By</div>
            <div class="grid grid-cols-2 gap-2">
              <UButton
                v-for="opt in sortOptions"
                :key="opt.value"
                size="md"
                :color="sortBy === opt.value ? 'primary' : 'neutral'"
                :variant="sortBy === opt.value ? 'solid' : 'outline'"
                :label="opt.label"
                class="min-h-10 justify-center rounded-xl px-3 text-xs font-bold"
                @click="sortBy = opt.value as typeof sortBy"
              />
            </div>
          </div>

          <div class="flex items-center justify-between rounded-2xl border border-default p-3.5">
            <div>
              <div class="text-sm font-extrabold text-highlighted">In Stock Only</div>
              <div class="text-xs text-muted">Hide currently sold-out products</div>
            </div>
            <USwitch v-model="inStockOnly" color="primary" size="md" />
          </div>

          <div class="grid grid-cols-2 gap-2.5 border-t border-default pt-4">
            <UButton
              block
              size="lg"
              color="neutral"
              variant="outline"
              label="Reset All"
              class="min-h-12 rounded-full font-bold"
              @click="resetFilters"
            />
            <UButton
              block
              size="lg"
              color="primary"
              variant="solid"
              :label="`Show ${catalogData.totalCount} Items`"
              class="min-h-12 rounded-full font-extrabold"
              @click="filterDrawerOpen = false"
            />
          </div>
        </div>
      </template>
    </USlideover>

    <div class="mx-auto max-w-7xl space-y-5 px-3.5 py-4 sm:p-6">
      <!-- Dark Retail Discovery Hero Banner (Desktop >= md) -->
      <section
        class="relative hidden overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7 md:block"
      >
        <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div class="space-y-1.5">
            <div class="flex flex-wrap items-center gap-2">
              <UBadge
                color="primary"
                variant="subtle"
                size="sm"
                icon="i-mdi-shopping-outline"
                label="VERIFIED RETAIL MARKETPLACE"
                class="font-extrabold"
              />
              <span class="text-xs font-semibold text-slate-400">
                {{ catalogData.totalCount }} product(s)
              </span>
            </div>

            <h1 class="font-display text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
              Explore Trove Catalog
            </h1>

            <p class="max-w-xl text-xs text-slate-300 sm:text-sm">
              Shop verified merchants with 6-digit PIN delivery escrow and fast Trove Rider
              dispatch.
            </p>
          </div>

          <UButton
            to="/retail"
            size="md"
            color="neutral"
            variant="ghost"
            icon="i-mdi-arrow-left"
            label="Storefront"
            class="min-h-10 self-start rounded-full border border-white/25 bg-white/10 px-4 font-bold text-white hover:bg-white/20 sm:self-center"
          />
        </div>

        <div class="mt-5">
          <UInput
            v-model="search"
            size="xl"
            icon="i-mdi-magnify"
            placeholder="Search phones, fashion, home essentials, gadgets..."
            class="w-full"
          >
            <template v-if="search" #trailing>
              <UButton
                round
                size="sm"
                color="neutral"
                variant="ghost"
                icon="i-mdi-close"
                aria-label="Clear search"
                @click="search = ''"
              />
            </template>
          </UInput>
        </div>
      </section>

      <!-- Desktop Category Pills & Sort Controls (Desktop >= md) -->
      <section
        class="hidden space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs md:block"
      >
        <div class="flex flex-wrap items-center gap-2">
          <UButton
            size="md"
            :color="selectedCategory === 'all' ? 'primary' : 'neutral'"
            :variant="selectedCategory === 'all' ? 'solid' : 'outline'"
            label="All Categories"
            class="min-h-10 shrink-0 rounded-full px-4 font-bold"
            @click="selectedCategory = 'all'"
          />

          <UButton
            v-for="cat in categories"
            :key="cat.id"
            size="md"
            :color="String(selectedCategory) === String(cat.id) ? 'primary' : 'neutral'"
            :variant="String(selectedCategory) === String(cat.id) ? 'solid' : 'outline'"
            :label="cat.name"
            class="min-h-10 shrink-0 rounded-full px-4 font-bold"
            @click="selectedCategory = cat.id"
          />
        </div>

        <USeparator />

        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-3">
            <div class="flex min-h-10 items-center rounded-full border border-default px-3.5">
              <USwitch v-model="inStockOnly" color="primary" size="md" label="In stock only" />
            </div>

            <UButton
              v-if="selectedMaker"
              size="md"
              color="primary"
              variant="soft"
              trailing-icon="i-mdi-close"
              :label="`Brand: ${selectedMaker}`"
              class="min-h-10 rounded-full px-3.5 font-bold"
              @click="selectedMaker = ''"
            />

            <UButton
              v-if="hasActiveFilters"
              size="md"
              color="error"
              variant="ghost"
              icon="i-mdi-filter-remove-outline"
              label="Reset"
              class="min-h-10 rounded-full px-3.5 font-bold"
              @click="resetFilters"
            />
          </div>

          <USelect v-model="sortBy" size="md" :items="sortOptions" value-key="value" class="w-56" />
        </div>
      </section>

      <!-- Compact Mobile Result Count & Active Reset Strip (< md) -->
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs md:hidden">
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-bold text-muted">
            Showing <strong class="text-highlighted">{{ catalogData.items.length }}</strong> of
            {{ catalogData.totalCount }} product(s)
          </span>

          <UButton
            v-if="selectedMaker"
            size="xs"
            color="primary"
            variant="soft"
            trailing-icon="i-mdi-close"
            :label="`Brand: ${selectedMaker}`"
            class="rounded-full px-2.5 font-bold"
            @click="selectedMaker = ''"
          />
        </div>

        <button
          v-if="hasActiveFilters"
          type="button"
          class="cursor-pointer font-extrabold text-error"
          @click="resetFilters"
        >
          Reset filters
        </button>
      </div>

      <!-- Loading Skeletons -->
      <div
        v-if="status === 'pending'"
        class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4"
      >
        <USkeleton v-for="n in 8" :key="n" class="h-72 rounded-3xl" />
      </div>

      <!-- Empty State -->
      <div
        v-else-if="catalogData.items.length === 0"
        class="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-xs"
      >
        <span class="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
          <UIcon name="i-mdi-shopping-search-outline" class="size-8" />
        </span>
        <h3 class="text-base font-extrabold text-highlighted">No products matched your filters</h3>
        <p class="max-w-sm text-xs text-muted">
          Try adjusting your search keywords, category, or stock filter.
        </p>
        <UButton
          size="lg"
          color="primary"
          variant="solid"
          label="Reset All Filters"
          class="mt-2 min-h-11 rounded-full px-6 font-extrabold"
          @click="resetFilters"
        />
      </div>

      <!-- Product Grid -->
      <div v-else class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        <ViewsItemCard v-for="item in catalogData.items" :key="item.item_id" :item="item" />
      </div>

      <!-- Pagination -->
      <div v-if="catalogData.totalCount > pageSize" class="flex justify-center pt-2">
        <UPagination
          v-model:page="page"
          :total="catalogData.totalCount"
          :items-per-page="pageSize"
        />
      </div>
    </div>
  </div>
</template>
