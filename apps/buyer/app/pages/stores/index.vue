<script setup lang="ts">
type SellerRow = Database['public']['Tables']['sellers']['Row']

const supabase = useSupabaseClient<Database>()
const { data: states } = await useGetNgState()

const search = ref('')
const debouncedSearch = ref('')
const selectedState = ref<string | undefined>(undefined)
const verifiedOnly = ref(false)
const page = ref(1)
const pageSize = 12

const config = useRuntimeConfig()
const sellerUrl = computed(() => String(config.public.sellerUrl || '').replace(/\/$/, ''))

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

watch([selectedState, verifiedOnly], () => {
  page.value = 1
})

const stateItems = computed(() => (states.value ?? []).map((s: { state: string }) => s.state))

const hasActiveFilters = computed(
  () => Boolean(debouncedSearch.value) || Boolean(selectedState.value) || verifiedOnly.value
)

const { data: storesData, status } = await useAsyncData<{
  stores: SellerRow[]
  totalCount: number
}>(
  () =>
    `public-stores-directory-${page.value}-${selectedState.value ?? 'all'}-${verifiedOnly.value}-${debouncedSearch.value}`,
  async () => {
    const from = (page.value - 1) * pageSize
    const to = from + pageSize - 1

    let query = supabase.from('sellers').select('*', { count: 'exact' }).eq('is_active', true)

    if (debouncedSearch.value) {
      query = query.or(
        `business_name.ilike.%${debouncedSearch.value}%,description.ilike.%${debouncedSearch.value}%,city.ilike.%${debouncedSearch.value}%`
      )
    }

    if (selectedState.value) {
      query = query.eq('state', selectedState.value)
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
    watch: [page, selectedState, verifiedOnly, debouncedSearch]
  }
)

function resetFilters() {
  search.value = ''
  debouncedSearch.value = ''
  selectedState.value = undefined
  verifiedOnly.value = false
  page.value = 1
}

useSeoMeta({
  title: 'Official Stores & Sellers | Trove Nigeria',
  description: 'Discover verified local stores and independent sellers across Nigeria on Trove.'
})
</script>
<template>
  <div>
    <!-- Asymmetric Merchant Directory Hero Stage -->
    <section
      class="relative overflow-hidden border-b border-default bg-linear-to-br from-primary/10 via-elevated/40 to-default py-10 sm:py-14"
    >
      <div
        aria-hidden="true"
        class="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-primary/12 blur-3xl"
      />

      <div
        class="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 sm:px-6 lg:grid-cols-12"
      >
        <!-- Left Directory Copy (6 cols) -->
        <div class="min-w-0 space-y-5 lg:col-span-6">
          <div class="flex flex-wrap items-center gap-2">
            <div
              class="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-default/90 px-4 py-1.5 text-xs font-extrabold tracking-wider text-primary shadow-2xs backdrop-blur-md"
            >
              <UIcon name="i-mdi-storefront-outline" class="size-4" />
              <span>VERIFIED MERCHANT DIRECTORY</span>
            </div>
            <span class="text-xs font-bold text-muted">
              {{ storesData.totalCount }} active store(s)
            </span>
          </div>

          <h1
            class="font-display text-4xl font-extrabold tracking-tight text-highlighted sm:text-5xl lg:leading-[1.08]"
          >
            Official stores &
            <span class="block text-primary">local brands on Trove.</span>
          </h1>

          <p class="max-w-lg text-sm leading-relaxed text-muted sm:text-base">
            Explore independent merchants, kitchens, and verified storefronts across Cabo
            Verde—backed by 6-digit PIN delivery escrow.
          </p>

          <div class="flex flex-wrap items-center gap-3 pt-1">
            <UButton
              size="xl"
              color="primary"
              variant="solid"
              icon="i-mdi-storefront-plus-outline"
              label="Open Your Store"
              :to="sellerUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="min-h-12 rounded-full px-6 font-extrabold shadow-sm"
            />
          </div>
        </div>

        <!-- Right Interactive Store Search & Filter Capsule (6 cols) -->
        <div class="min-w-0 lg:col-span-6">
          <div
            class="space-y-4 rounded-3xl border border-default bg-default/95 p-5 shadow-xl backdrop-blur-xl sm:p-6"
          >
            <div class="flex items-center justify-between">
              <div class="text-sm font-extrabold text-highlighted">
                Find Stores by Name or State
              </div>
              <UButton
                v-if="hasActiveFilters"
                size="sm"
                color="error"
                variant="ghost"
                icon="i-mdi-filter-remove-outline"
                label="Reset"
                class="min-h-9 rounded-full px-3 font-bold"
                @click="resetFilters"
              />
            </div>

            <UInput
              v-model="search"
              size="xl"
              icon="i-mdi-magnify"
              placeholder="Search stores by name, city, or keyword..."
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

            <div
              class="grid grid-cols-1 items-center gap-3 border-t border-default pt-3 sm:grid-cols-12"
            >
              <div class="flex items-center gap-1.5 sm:col-span-7">
                <USelect
                  v-model="selectedState"
                  size="lg"
                  :items="stateItems"
                  icon="i-mdi-island"
                  placeholder="All States"
                  class="flex-1"
                />
                <UButton
                  v-if="selectedState"
                  round
                  size="sm"
                  color="neutral"
                  variant="ghost"
                  icon="i-mdi-close"
                  aria-label="Clear location filter"
                  class="shrink-0"
                  @click="selectedState = undefined"
                />
              </div>

              <div class="sm:col-span-5">
                <div
                  class="flex min-h-11 items-center justify-center rounded-2xl border border-default px-3.5"
                >
                  <USwitch v-model="verifiedOnly" color="primary" size="md" label="Verified only" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <div class="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      <!-- Loading Skeletons -->
      <div v-if="status === 'pending'" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <USkeleton v-for="n in 6" :key="n" class="h-68 rounded-3xl" />
      </div>

      <!-- Empty State -->
      <div
        v-else-if="storesData.stores.length === 0"
        class="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-default bg-elevated/30 px-4 py-16 text-center"
      >
        <span class="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
          <UIcon name="i-mdi-store-search-outline" class="size-8" />
        </span>
        <h3 class="text-base font-extrabold text-highlighted">No stores match your filters</h3>
        <p class="max-w-sm text-xs text-muted">
          Try searching a different store name or clearing your location filter.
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

      <!-- Store Cards Grid -->
      <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <NuxtLink
          v-for="store in storesData.stores"
          :key="store.id"
          :to="`/stores/${store.slug}`"
          class="group flex flex-col overflow-hidden rounded-3xl border border-default bg-default shadow-2xs transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md"
        >
          <!-- Cover Banner -->
          <div class="relative h-28 w-full overflow-hidden bg-muted">
            <img
              :src="store.banner_url || '/store/bg-1.jpg'"
              :alt="store.business_name"
              class="size-full aspect-square transition duration-500 group-hover:scale-105"
            />
            <UBadge
              v-if="store.is_verified"
              color="primary"
              variant="solid"
              size="xs"
              icon="i-mdi-check-decagram"
              label="Verified"
              class="absolute top-3 right-3 rounded-full font-extrabold shadow-xs"
            />
          </div>

          <div class="flex flex-1 flex-col justify-between p-4 pt-0 sm:p-5 sm:pt-0">
            <div class="space-y-2.5">
              <!-- Overlapping Store Avatar + Name (z-10 keeps it crisp above the banner) -->
              <div class="relative z-10 -mt-8 flex items-end gap-3">
                <img
                  :src="store.logo_url || '/icons/logo-light1.png'"
                  :alt="store.business_name"
                  class="size-16 shrink-0 rounded-2xl border-4 border-default bg-default object-cover shadow-md"
                />

                <div class="min-w-0 flex-1 pt-9">
                  <div class="flex items-center gap-1">
                    <span
                      class="truncate text-base font-extrabold text-highlighted transition group-hover:text-primary"
                    >
                      {{ store.business_name }}
                    </span>
                    <UIcon
                      v-if="store.is_verified"
                      name="i-mdi-check-decagram"
                      class="size-4.5 shrink-0 text-primary"
                    />
                  </div>

                  <p v-if="store.state || store.city" class="truncate text-xs text-muted">
                    {{ [store.city, store.state].filter(Boolean).join(', ') }}
                  </p>
                </div>
              </div>

              <!-- Short Description -->
              <p class="line-clamp-2 min-h-9 text-xs leading-relaxed text-muted">
                {{ store.description || 'Explore products available from this store on Trove.' }}
              </p>
            </div>

            <div>
              <USeparator class="my-3.5" />
              <div class="flex items-center justify-between text-xs font-extrabold text-primary">
                <span>Visit Storefront</span>
                <UIcon
                  name="i-mdi-arrow-right"
                  class="size-4 transition group-hover:translate-x-1"
                />
              </div>
            </div>
          </div>
        </NuxtLink>
      </div>

      <!-- Pagination -->
      <div v-if="storesData.totalCount > pageSize" class="flex justify-center pt-2">
        <UPagination
          v-model:page="page"
          :total="storesData.totalCount"
          :items-per-page="pageSize"
        />
      </div>
    </div>
  </div>
</template>
