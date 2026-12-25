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
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-highlighted sm:text-3xl">Explore Catalog</h1>
        <p class="mt-0.5 text-xs text-muted">
          Showing {{ catalogData.totalCount }} verified products
        </p>
      </div>

      <UButton
        to="/retail"
        color="neutral"
        variant="ghost"
        icon="i-mdi-arrow-left"
        label="Back to Storefront"
      />
    </div>

    <!-- Search, Category Pills, Sort & Stock Filter -->
    <div class="space-y-3 rounded-2xl border border-default bg-default p-3.5 sm:p-4">
      <div class="grid grid-cols-1 items-center gap-3 sm:grid-cols-12">
        <div class="sm:col-span-6">
          <UInput
            v-model="search"
            icon="i-mdi-magnify"
            placeholder="Search products by name or keyword..."
            class="w-full"
          />
        </div>

        <div class="sm:col-span-3">
          <USelect v-model="sortBy" :items="sortOptions" class="w-full" />
        </div>

        <div class="flex items-center sm:col-span-3 sm:justify-end">
          <USwitch v-model="inStockOnly" color="primary" label="In stock only" />
        </div>
      </div>

      <!-- Category Filter Chips -->
      <div class="flex flex-wrap gap-1.5 border-t border-default pt-3">
        <UButton
          size="xs"
          :color="selectedCategory === 'all' ? 'primary' : 'neutral'"
          :variant="selectedCategory === 'all' ? 'solid' : 'outline'"
          class="rounded-full px-3.5 font-medium"
          @click="selectedCategory = 'all'"
        >
          All Categories
        </UButton>

        <UButton
          v-for="cat in categories"
          :key="cat.id"
          size="sm"
          :color="String(selectedCategory) === String(cat.id) ? 'primary' : 'neutral'"
          :variant="String(selectedCategory) === String(cat.id) ? 'solid' : 'outline'"
          class="rounded-full px-3.5 font-medium"
          @click="selectedCategory = cat.id"
        >
          {{ cat.name }}
        </UButton>
      </div>
    </div>

    <!-- Loading Skeletons -->
    <div
      v-if="status === 'pending'"
      class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4"
    >
      <USkeleton v-for="n in 8" :key="n" class="h-72 rounded-2xl" />
    </div>

    <!-- Empty State -->
    <div
      v-else-if="catalogData.items.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-default bg-default px-4 py-16 text-center"
    >
      <UIcon name="i-mdi-shopping-search-outline" class="size-12 text-dimmed" />
      <h3 class="text-base font-bold text-highlighted">No products matched your filters</h3>
      <p class="text-xs text-muted">
        Try adjusting your search keywords, category, or stock filter.
      </p>
      <UButton
        color="primary"
        variant="outline"
        label="Reset Filters"
        class="mt-2 rounded-full px-5"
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
