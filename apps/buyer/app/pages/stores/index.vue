<script setup lang="ts">
type SellerRow = Database['public']['Tables']['sellers']['Row']

const supabase = useSupabaseClient<Database>()
const { data: states } = await useGetNgState()

const search = ref('')
const debouncedSearch = ref('')
const selectedIsland = ref<string | undefined>(undefined)
const verifiedOnly = ref(false)
const page = ref(1)
const pageSize = 12

const config = useRuntimeConfig()
const { sellerUrl } = config.public
// const buyerBaseUrl = computed(() => String(buyerUrl || '').replace(/\/$/, ''))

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

watch([selectedIsland, verifiedOnly], () => {
  page.value = 1
})

const stateItems = computed(() => (states.value ?? []).map((s: { state: string }) => s.state))

const { data: storesData, status } = await useAsyncData<{
  stores: SellerRow[]
  totalCount: number
}>(
  () =>
    `public-stores-directory-${page.value}-${selectedIsland.value ?? 'all'}-${verifiedOnly.value}-${debouncedSearch.value}`,
  async () => {
    const from = (page.value - 1) * pageSize
    const to = from + pageSize - 1

    let query = supabase.from('sellers').select('*', { count: 'exact' }).eq('is_active', true)

    if (debouncedSearch.value) {
      query = query.or(
        `business_name.ilike.%${debouncedSearch.value}%,description.ilike.%${debouncedSearch.value}%,city.ilike.%${debouncedSearch.value}%`
      )
    }

    if (selectedIsland.value) {
      query = query.eq('state', selectedIsland.value)
    }

    if (verifiedOnly.value) {
      query = query.eq('is_verified', true)
    }

    const { data, count, error } = await query
      .order('is_verified', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) {
      console.error('Error fetching stores directory:', error.message)
      return { stores: [], totalCount: 0 }
    }

    return {
      stores: data ?? [],
      totalCount: count ?? 0
    }
  },
  {
    default: () => ({ stores: [], totalCount: 0 }),
    watch: [page, selectedIsland, verifiedOnly, debouncedSearch]
  }
)

function resetFilters() {
  search.value = ''
  debouncedSearch.value = ''
  selectedIsland.value = undefined
  verifiedOnly.value = false
  page.value = 1
}

useSeoMeta({
  title: 'Official Stores & Sellers | Trove Cabo Verde',
  description: 'Discover verified local stores and independent sellers across Cabo Verde on Trove.'
})
</script>
<template>
  <div class="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <!-- Directory Header -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-highlighted sm:text-3xl">Stores on Trove</h1>
        <p class="mt-0.5 text-xs text-muted">
          Browse {{ storesData.totalCount }} active stores across Cabo Verde
        </p>
      </div>

      <UButton
        color="primary"
        variant="outline"
        icon="i-mdi-storefront-plus-outline"
        label="Open Your Store"
        :href="sellerUrl as string"
        class="rounded-full px-5 font-semibold"
      />
    </div>

    <!-- Search & Island Filter Toolbar -->
    <div class="rounded-2xl border border-default bg-default p-3.5 sm:p-4">
      <div class="grid grid-cols-1 items-center gap-3 sm:grid-cols-12">
        <div class="sm:col-span-5">
          <UInput
            v-model="search"
            icon="i-mdi-magnify"
            placeholder="Search stores by name or city..."
            class="w-full"
          />
        </div>

        <div class="flex items-center gap-1.5 sm:col-span-4">
          <USelect
            v-model="selectedIsland"
            :items="stateItems"
            icon="i-mdi-island"
            placeholder="Filter by Island"
            class="flex-1"
          />
          <UButton
            v-if="selectedIsland"
            round
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-mdi-close"
            aria-label="Clear island filter"
            @click="selectedIsland = undefined"
          />
        </div>

        <div class="flex items-center sm:col-span-3 sm:justify-end">
          <USwitch v-model="verifiedOnly" color="primary" label="Verified only" />
        </div>
      </div>
    </div>

    <!-- Loading Skeletons -->
    <div v-if="status === 'pending'" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <USkeleton v-for="n in 6" :key="n" class="h-60 rounded-2xl" />
    </div>

    <!-- Empty State -->
    <div
      v-else-if="storesData.stores.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-default bg-default px-4 py-16 text-center"
    >
      <UIcon name="i-mdi-store-search-outline" class="size-12 text-dimmed" />
      <h3 class="text-base font-bold text-highlighted">No stores match your filters</h3>
      <p class="text-xs text-muted">
        Try searching a different store name or clearing your island filter.
      </p>
      <UButton
        color="primary"
        variant="outline"
        label="Reset Filters"
        class="mt-2 rounded-full px-5"
        @click="resetFilters"
      />
    </div>

    <!-- Store Cards Grid -->
    <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <NuxtLink
        v-for="store in storesData.stores"
        :key="store.id"
        :to="`/stores/${store.slug}`"
        class="group flex flex-col overflow-hidden rounded-2xl border border-default bg-default transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
      >
        <!-- Mini Banner -->
        <div class="h-24 w-full overflow-hidden bg-muted">
          <img
            :src="store.banner_url || '/store/bg-1.jpg'"
            :alt="store.business_name"
            class="size-full object-fill transition duration-500 group-hover:scale-105"
          />
        </div>

        <div class="flex flex-1 flex-col justify-between p-4">
          <div class="space-y-2.5">
            <!-- Logo + Name + Verified Badge -->
            <div class="flex items-center gap-3">
              <img
                :src="store.logo_url || '/icons/logo-light1.png'"
                :alt="store.business_name"
                class="size-13 shrink-0 rounded-full border border-default bg-default object-cover"
              />

              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1">
                  <span class="truncate text-base font-bold text-highlighted">
                    {{ store.business_name }}
                  </span>
                  <UIcon
                    v-if="store.is_verified"
                    name="i-mdi-check-decagram"
                    class="size-4.5 shrink-0 text-primary"
                  />
                </div>

                <p v-if="store.state || store.city" class="truncate text-xs text-muted">
                  {{ store.state }}
                  <template v-if="store.city"> • {{ store.city }}</template>
                </p>
              </div>
            </div>

            <!-- Short Description -->
            <p class="line-clamp-2 min-h-9 text-xs leading-relaxed text-muted">
              {{ store.description || 'Explore products available from this store on Trove.' }}
            </p>
          </div>

          <div>
            <USeparator class="my-3" />
            <div class="flex items-center justify-between text-xs font-bold text-primary">
              <span>Visit Storefront</span>
              <UIcon name="i-mdi-arrow-right" class="size-4 transition group-hover:translate-x-1" />
            </div>
          </div>
        </div>
      </NuxtLink>
    </div>

    <!-- Pagination -->
    <div v-if="storesData.totalCount > pageSize" class="flex justify-center pt-2">
      <UPagination v-model:page="page" :total="storesData.totalCount" :items-per-page="pageSize" />
    </div>
  </div>
</template>
