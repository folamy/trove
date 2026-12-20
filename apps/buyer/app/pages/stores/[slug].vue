<script setup lang="ts">
type SellerRow = Database['public']['Tables']['sellers']['Row']
type ItemRow = Database['public']['Tables']['items']['Row']

const route = useRoute()
const supabase = useSupabaseClient<Database>()

const storeSlug = computed(() => String(route.params.slug || '').trim())
const search = ref('')
const debouncedSearch = ref('')
const sortBy = ref<'newest' | 'price_asc' | 'price_desc'>('newest')
const page = ref(1)
const pageSize = 12

const sortOptions = [
  { label: 'Newest Arrivals', value: 'newest' },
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

watch(sortBy, () => {
  page.value = 1
})

const { data: seller, status: sellerStatus } = await useAsyncData<SellerRow | null>(
  () => `public-store-${storeSlug.value}`,
  async () => {
    if (!storeSlug.value) {
      return null
    }
    const { data, error } = await supabase
      .from('sellers')
      .select('*')
      .eq('slug', storeSlug.value)
      .eq('is_active', true)
      .maybeSingle()

    if (error) {
      console.error('Error loading public store:', error.message)
      return null
    }
    return data
  },
  { watch: [storeSlug] }
)

const { data: catalogData, status: catalogStatus } = await useAsyncData<{
  items: ItemDetailWithSeller[]
  totalCount: number
}>(
  () =>
    `public-store-items-${storeSlug.value}-${page.value}-${sortBy.value}-${debouncedSearch.value}`,
  async () => {
    if (!seller.value?.id) {
      return { items: [], totalCount: 0 }
    }

    const from = (page.value - 1) * pageSize
    const to = from + pageSize - 1

    let query = supabase
      .from('items')
      .select('*, categories ( name )', { count: 'exact' })
      .eq('seller_id', seller.value.id)
      .eq('published', true)

    if (debouncedSearch.value) {
      query = query.ilike('name', `%${debouncedSearch.value}%`)
    }

    if (sortBy.value === 'price_asc') {
      query = query.order('price', { ascending: true })
    } else if (sortBy.value === 'price_desc') {
      query = query.order('price', { ascending: false })
    } else {
      query = query.order('created_at', { ascending: false })
    }

    const { data, count, error } = await query.range(from, to)
    if (error) {
      console.error('Error loading store products:', error.message)
      return { items: [], totalCount: 0 }
    }

    return {
      items: (data as unknown as ItemDetailWithSeller[]) ?? [],
      totalCount: count ?? 0
    }
  },
  {
    default: () => ({ items: [], totalCount: 0 }),
    watch: [() => seller.value?.id, page, sortBy, debouncedSearch]
  }
)

const sellerShareTitle = computed(() =>
  seller.value ? `${seller.value.business_name} | Trove e-Market` : 'Storefront | Trove e-Market'
)

const config = useRuntimeConfig()
const buyerBaseUrl = computed(() => String(config.public.buyerUrl || '').replace(/\/$/, ''))

const sellerShareImage = computed(() => {
  const logoOrBanner = seller.value?.logo_url || seller.value?.banner_url
  if (logoOrBanner && /^https?:\/\//i.test(logoOrBanner)) {
    return logoOrBanner
  }
  return `${String(buyerBaseUrl || '').replace(/\/$/, '')}/icons/favicon-512.png`
})

const sellerShareDesc = computed(
  () =>
    seller.value?.description?.slice(0, 160) ||
    `Shop products and rentals from ${seller.value?.business_name || 'this verified merchant'} on Trove e-Market.`
)

useSeoMeta({
  title: () => sellerShareTitle.value,
  ogTitle: () => sellerShareTitle.value,
  description: () => sellerShareDesc.value,
  ogDescription: () => sellerShareDesc.value,
  ogImage: () => sellerShareImage.value,
  twitterCard: 'summary_large_image',
  twitterTitle: () => sellerShareTitle.value,
  twitterDescription: () => sellerShareDesc.value,
  twitterImage: () => sellerShareImage.value
})

function formatPrice(amount: number | null): string {
  return new Intl.NumberFormat('pt-CV', {
    style: 'currency',
    currency: 'CVE',
    maximumFractionDigits: 0
  }).format(amount ?? 0)
}
</script>
<template>
  <div class="mx-auto max-w-7xl p-4 sm:p-6">
    <!-- Loading State -->
    <div v-if="sellerStatus === 'pending'" class="space-y-4">
      <USkeleton class="h-56 rounded-2xl" />
      <USkeleton class="h-80 rounded-2xl" />
    </div>

    <!-- Store Not Found / Inactive State -->
    <div
      v-else-if="!seller"
      class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-default bg-default px-4 py-16 text-center"
    >
      <UIcon name="i-mdi-store-off-outline" class="size-13 text-dimmed" />
      <h2 class="text-lg font-bold text-highlighted">Store not found</h2>
      <p class="text-xs text-muted">
        This store may be temporarily closed or the link is no longer active.
      </p>
      <UButton
        color="primary"
        variant="solid"
        label="Browse Marketplace"
        to="/retail"
        class="mt-2 rounded-full px-6 font-bold"
      />
    </div>

    <!-- Active Storefront -->
    <div v-else class="space-y-4">
      <!-- Storefront Header Card -->
      <div class="overflow-hidden rounded-2xl border border-default bg-default">
        <div class="h-44 w-full overflow-hidden bg-muted">
          <img
            :src="seller.banner_url || '/store/bg-1.jpg'"
            :alt="seller.business_name"
            class="size-full object-cover"
          />
        </div>

        <div class="flex flex-col justify-between gap-4 p-4 sm:p-6 md:flex-row md:items-center">
          <!-- Logo + Name + Location -->
          <div class="flex min-w-0 items-center gap-4">
            <img
              :src="seller.logo_url || '/icons/logo-light1.png'"
              :alt="seller.business_name"
              class="size-19 shrink-0 rounded-full border border-default bg-default object-cover"
            />

            <div class="min-w-0 space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="truncate text-xl font-bold text-highlighted sm:text-2xl">
                  {{ seller.business_name }}
                </h1>
                <UBadge
                  v-if="seller.is_verified"
                  color="primary"
                  variant="solid"
                  size="xs"
                  icon="i-mdi-check-decagram"
                  label="Verified Seller"
                />
              </div>

              <p
                v-if="seller.state || seller.city"
                class="flex items-center gap-1 text-xs text-muted"
              >
                <UIcon name="i-mdi-map-marker-outline" class="size-4" />
                <span>
                  {{ seller.state }}
                  <template v-if="seller.city"> • {{ seller.city }}</template>
                </span>
              </p>

              <p v-if="seller.description" class="text-sm text-muted">
                {{ seller.description }}
              </p>
            </div>
          </div>

          <!-- Store Contact & Item Count -->
          <div class="flex shrink-0 flex-wrap items-center gap-2">
            <UBadge
              color="primary"
              variant="outline"
              size="md"
              icon="i-mdi-package-variant-closed"
              :label="`${catalogData.totalCount} Products`"
            />
            <UButton
              v-if="seller.support_phone"
              size="sm"
              color="primary"
              variant="outline"
              icon="i-mdi-phone-outline"
              label="Contact Store"
              :href="`tel:${seller.support_phone}`"
              class="rounded-full px-4"
            />
          </div>
        </div>
      </div>

      <!-- Search & Sort Toolbar -->
      <div class="rounded-2xl border border-default bg-default p-3.5 sm:p-4">
        <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div class="w-full sm:max-w-sm">
            <UInput
              v-model="search"
              icon="i-mdi-magnify"
              :placeholder="`Search in ${seller.business_name}...`"
              class="w-full"
            />
          </div>

          <USelect v-model="sortBy" :items="sortOptions" class="w-full sm:w-48" />
        </div>
      </div>

      <!-- Product Grid -->
      <div
        v-if="catalogStatus === 'pending'"
        class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4"
      >
        <USkeleton v-for="n in 8" :key="n" class="h-60 rounded-2xl" />
      </div>

      <div
        v-else-if="catalogData.items.length === 0"
        class="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-default bg-default px-4 py-16 text-center"
      >
        <UIcon name="i-mdi-magnify-remove-outline" class="size-11 text-dimmed" />
        <h3 class="text-base font-bold text-highlighted">No products matched your search</h3>
        <p class="text-xs text-muted">
          Try clearing your search filter to see everything from {{ seller.business_name }}.
        </p>
      </div>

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
