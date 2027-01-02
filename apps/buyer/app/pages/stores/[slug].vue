<script setup lang="ts">
type SellerRow = Database['public']['Tables']['sellers']['Row']

const route = useRoute()
const supabase = useSupabaseClient<Database>()
const toast = useToast()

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

definePageMeta({
  middleware: ['reset-page-title']
})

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
  return `${buyerBaseUrl.value}/icons/favicon-512.png`
})

const sellerShareDesc = computed(
  () =>
    seller.value?.description?.slice(0, 160) ||
    `Shop products and rentals from ${seller.value?.business_name || 'this verified merchant'} on Trove e-Market.`
)

async function handleShareStore() {
  if (!import.meta.client || !seller.value) {
    return
  }
  const shareUrl = `${buyerBaseUrl.value || globalThis.window.location.origin}/stores/${seller.value.slug}`
  if (navigator.share) {
    try {
      await navigator.share({
        title: seller.value.business_name,
        text: sellerShareDesc.value,
        url: shareUrl
      })
      return
    } catch {
      // Fall back to clipboard copy
    }
  }
  await navigator.clipboard.writeText(shareUrl)
  toast.add({
    title: 'Store link copied to clipboard',
    color: 'success',
    icon: 'i-mdi-content-copy'
  })
}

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
</script>
<template>
  <div class="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
    <!-- Loading State -->
    <div v-if="sellerStatus === 'pending'" class="space-y-4">
      <USkeleton class="h-64 rounded-3xl" />
      <USkeleton class="h-80 rounded-3xl" />
    </div>

    <!-- Store Not Found / Inactive State -->
    <div
      v-else-if="!seller"
      class="flex flex-col items-center justify-center gap-3 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-xs"
    >
      <span class="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
        <UIcon name="i-mdi-store-off-outline" class="size-8" />
      </span>
      <h2 class="text-lg font-extrabold text-highlighted">Store not found</h2>
      <p class="max-w-sm text-xs text-muted">
        This store may be temporarily closed or the link is no longer active.
      </p>
      <UButton
        size="lg"
        color="primary"
        variant="solid"
        label="Browse Marketplace"
        to="/retail"
        class="mt-2 min-h-11 rounded-full px-6 font-extrabold"
      />
    </div>

    <!-- Active Storefront -->
    <div v-else class="space-y-6">
      <!-- Flagship Storefront Profile Card -->
      <section class="overflow-hidden rounded-3xl border border-default bg-default shadow-xs">
        <!-- Cover Banner -->
        <div class="relative h-44 w-full overflow-hidden bg-muted sm:h-56">
          <img
            :src="seller.banner_url || '/store/bg-1.jpg'"
            :alt="seller.business_name"
            class="size-full object-cover"
          />
          <div
            aria-hidden="true"
            class="pointer-events-none absolute inset-0 bg-linear-to-t from-black/35 via-transparent to-transparent"
          />

          <div class="absolute top-3 left-3">
            <UButton
              to="/stores"
              size="md"
              color="neutral"
              variant="solid"
              icon="i-mdi-arrow-left"
              label="All Stores"
              class="min-h-10 rounded-full bg-default/90 px-4 font-bold text-highlighted backdrop-blur-md hover:bg-default"
            />
          </div>
        </div>

        <div class="px-4 pb-5 sm:px-7 sm:pb-7">
          <div class="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <!-- Overlapping Logo + Name + Location (z-10 keeps avatar crisp above banner) -->
            <div
              class="relative z-10 -mt-10 flex min-w-0 flex-col gap-3 sm:-mt-12 sm:flex-row sm:items-end sm:gap-4"
            >
              <img
                :src="seller.logo_url || '/icons/logo-light1.png'"
                :alt="seller.business_name"
                class="size-20 shrink-0 rounded-3xl border-4 border-default bg-default object-cover shadow-md sm:size-24"
              />

              <div class="min-w-0 space-y-1 sm:pt-12">
                <div class="flex flex-wrap items-center gap-2">
                  <h1
                    class="truncate text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl"
                  >
                    {{ seller.business_name }}
                  </h1>
                  <UBadge
                    v-if="seller.is_verified"
                    color="primary"
                    variant="solid"
                    size="sm"
                    icon="i-mdi-check-decagram"
                    label="Verified Merchant"
                    class="rounded-full font-extrabold"
                  />
                </div>

                <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span
                    v-if="seller.state || seller.city"
                    class="inline-flex items-center gap-1 font-semibold"
                  >
                    <UIcon name="i-mdi-map-marker-outline" class="size-4 text-primary" />
                    <span>
                      {{ [seller.city, seller.state].filter(Boolean).join(', ') }}
                    </span>
                  </span>

                  <span class="inline-flex items-center gap-1 font-semibold">
                    <UIcon name="i-mdi-package-variant-closed" class="size-4 text-primary" />
                    <span>{{ catalogData.totalCount }} product(s)</span>
                  </span>

                  <span class="inline-flex items-center gap-1 font-semibold text-primary">
                    <UIcon name="i-mdi-shield-check-outline" class="size-4" />
                    <span>PIN-Protected Escrow</span>
                  </span>
                </div>
              </div>
            </div>

            <!-- Thumb-Friendly Store Actions -->
            <div class="flex shrink-0 flex-wrap items-center gap-2.5">
              <UButton
                size="md"
                color="neutral"
                variant="outline"
                icon="i-mdi-share-variant-outline"
                label="Share Store"
                class="min-h-11 rounded-full px-4 font-bold"
                @click="handleShareStore"
              />

              <UButton
                v-if="seller.support_phone"
                size="md"
                color="primary"
                variant="solid"
                icon="i-mdi-phone-outline"
                label="Contact Store"
                :href="`tel:${seller.support_phone}`"
                class="min-h-11 rounded-full px-5 font-extrabold"
              />
            </div>
          </div>

          <p
            v-if="seller.description"
            class="mt-4 max-w-3xl border-t border-default pt-4 text-xs leading-relaxed text-muted sm:text-sm"
          >
            {{ seller.description }}
          </p>
        </div>
      </section>

      <!-- Search & Sort Toolbar -->
      <div class="rounded-3xl border border-default bg-default p-4 shadow-2xs">
        <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div class="w-full sm:max-w-md">
            <UInput
              v-model="search"
              size="lg"
              icon="i-mdi-magnify"
              :placeholder="`Search in ${seller.business_name}...`"
              class="w-full"
            >
              <template v-if="search" #trailing>
                <UButton
                  round
                  size="sm"
                  color="neutral"
                  variant="ghost"
                  icon="i-mdi-close"
                  @click="search = ''"
                />
              </template>
            </UInput>
          </div>

          <USelect
            v-model="sortBy"
            size="lg"
            :items="sortOptions"
            value-key="value"
            class="w-full sm:w-52"
          />
        </div>
      </div>

      <!-- Product Grid -->
      <div
        v-if="catalogStatus === 'pending'"
        class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4"
      >
        <USkeleton v-for="n in 8" :key="n" class="h-68 rounded-3xl" />
      </div>

      <div
        v-else-if="catalogData.items.length === 0"
        class="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-default bg-elevated/30 px-4 py-16 text-center"
      >
        <span class="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
          <UIcon name="i-mdi-magnify-remove-outline" class="size-8" />
        </span>
        <h3 class="text-base font-extrabold text-highlighted">No products matched your search</h3>
        <p class="max-w-sm text-xs text-muted">
          Try clearing your search filter to see everything from {{ seller.business_name }}.
        </p>
        <UButton
          v-if="search"
          size="md"
          color="primary"
          variant="soft"
          label="Clear Search"
          class="mt-1 min-h-10 rounded-full px-5 font-bold"
          @click="search = ''"
        />
      </div>

      <div v-else class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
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
