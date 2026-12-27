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

const search = ref(typeof route.query.q === 'string' ? route.query.q : '')
const debouncedSearch = ref(search.value.trim())
const selectedCategory = ref<string | number>(
  typeof route.query.category === 'string' && route.query.category ? route.query.category : 'all'
)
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

const hasActiveFilters = computed(
  () =>
    Boolean(debouncedSearch.value) ||
    selectedCategory.value !== 'all' ||
    inStockOnly.value ||
    sortBy.value !== 'newest'
)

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
      query = query.eq(
        'category_id',
        Number(selectedCategory.value as any) || (selectedCategory.value as any)
      )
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

function resetFilters() {
  search.value = ''
  debouncedSearch.value = ''
  selectedCategory.value = 'all'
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
  <div class="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <!-- Dark Retail Discovery Hero Banner -->
    <section
      class="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7"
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
            Shop verified merchants with 6-digit PIN delivery escrow and fast Trove Rider dispatch.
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

      <!-- Integrated Hero Search Bar -->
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

    <!-- Category Pills & Sort Controls -->
    <section class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs">
      <!-- Swipeable Mobile Category Strip / Wrapped Desktop Pills -->
      <div
        class="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0 [scrollbar-width:none]"
      >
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

      <!-- Sort, In-Stock Switch & Reset -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-3">
          <div class="flex min-h-10 items-center rounded-full border border-default px-3.5">
            <USwitch v-model="inStockOnly" color="primary" size="md" label="In stock only" />
          </div>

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

        <USelect
          v-model="sortBy"
          size="md"
          :items="sortOptions"
          value-key="value"
          class="w-full sm:w-56"
        />
      </div>
    </section>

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
      <UPagination v-model:page="page" :total="catalogData.totalCount" :items-per-page="pageSize" />
    </div>
  </div>
</template>
