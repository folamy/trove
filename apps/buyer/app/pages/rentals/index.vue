<script setup lang="ts">
const { pageTitle, setPageTitle } = usePageTitle()

definePageMeta({
  layout: 'account',
  middleware: ['auth', 'reset-page-title']
})

const route = useRoute()
const search = ref(typeof route.query.q === 'string' ? route.query.q : '')
const category = ref('all')

const { data: userBookedIds } = await useUserActiveRentalIds()
const { fetchActiveSponsoredAds, trackAdClick } = useSponsoredAds()

function hasUserBooked(listingId: string): boolean {
  return userBookedIds.value.includes(listingId)
}

const [{ data: rentals, status, refresh }, { data: sponsoredData }] = await Promise.all([
  useRentals({ category, search }),
  useAsyncData('rentals-sponsored-ads', () => fetchActiveSponsoredAds(), {
    default: () => ({ sponsoredItems: [], sponsoredRentals: [] })
  })
])

const sponsoredRentals = computed(() =>
  sponsoredData.value.sponsoredRentals.filter(
    ad => category.value === 'all' || ad.rental.category === category.value
  )
)

const categories = [
  { label: 'All Rentals', value: 'all' },
  { label: 'Cars', value: 'car' },
  { label: 'Motorcycles', value: 'motorcycle' },
  { label: 'Houses & Property', value: 'property' },
  { label: 'Equipment', value: 'equipment' },
  { label: 'Event Gear', value: 'event_gear' }
]

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'Rental Services',
    caption: 'Book verified cars, motorcycles, power tools, and event equipment'
  })
})
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <!-- Search & Category Chips Bar -->
    <div class="rounded-2xl border border-default bg-default p-3.5">
      <div class="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
        <div class="flex-1 space-y-2.5">
          <UInput
            v-model="search"
            icon="i-mdi-magnify"
            placeholder="Search by vehicle, tool, city, or state..."
            class="w-full"
          />

          <div class="flex flex-wrap gap-1.5">
            <UButton
              v-for="cat in categories"
              :key="cat.value"
              size="sm"
              :color="category === cat.value ? 'accent' : 'neutral'"
              :variant="category === cat.value ? 'solid' : 'outline'"
              class="rounded-full px-3 font-medium"
              @click="category = cat.value"
            >
              {{ cat.label }}
            </UButton>
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 lg:justify-end">
          <ClientOnly>
            <UButton
              round
              color="accent"
              variant="outline"
              icon="i-mdi-refresh"
              aria-label="Refresh rentals"
              :loading="status === 'pending'"
              @click="refresh()"
            />
          </ClientOnly>

          <UButton
            color="accent"
            variant="solid"
            label="View Booked Items"
            to="/rentals/booking"
            class="rounded-full px-4 font-semibold"
          />
        </div>
      </div>
    </div>

    <!-- Sponsored Rentals Section -->
    <section
      v-if="sponsoredRentals.length > 0 && !search.trim()"
      class="space-y-3 rounded-2xl border border-warning/30 bg-warning/5 p-4"
    >
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <UIcon name="i-mdi-bullhorn-outline" class="size-5 text-warning" />
          <h2 class="text-sm font-extrabold tracking-wide text-highlighted uppercase">
            Sponsored Rentals
          </h2>
        </div>
        <UBadge color="warning" variant="subtle" size="xs" label="Promoted" />
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <article
          v-for="ad in sponsoredRentals"
          :key="ad.adId"
          class="flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-warning/40 bg-default transition hover:shadow-md"
          @click="
            () => {
              trackAdClick(ad.adId)
              navigateTo(`/rentals/${ad.rental.slug}`)
            }
          "
        >
          <div class="relative aspect-16/10 w-full overflow-hidden bg-muted">
            <img
              :src="ad.rental.images?.[0] || '/store/bg-1.jpg'"
              :alt="ad.rental.title"
              class="size-full object-cover"
            />
            <div class="absolute top-3 left-3 flex flex-wrap gap-1.5">
              <UBadge color="warning" variant="solid" size="xs" class="font-bold uppercase">
                Sponsored
              </UBadge>
              <UBadge color="accent" variant="solid" size="xs" class="font-bold uppercase">
                {{ ad.rental.category.replace('_', ' ') }}
              </UBadge>
            </div>
          </div>

          <div class="flex flex-1 flex-col justify-between p-4">
            <div class="space-y-1">
              <h3 class="truncate text-base font-bold text-highlighted">{{ ad.rental.title }}</h3>
              <div class="flex items-center gap-1 text-xs text-muted">
                <UIcon name="i-mdi-map-marker" class="size-4 shrink-0 text-accent" />
                <span class="truncate">
                  {{ [ad.rental.city, ad.rental.state].filter(Boolean).join(', ') || 'Nigeria' }}
                </span>
              </div>
            </div>

            <div>
              <USeparator class="my-3" />
              <div class="flex items-baseline justify-between gap-2">
                <div>
                  <span class="text-lg font-extrabold text-primary">
                    {{ usePriceFormatter(Number(ad.rental.rate_amount)) }}
                  </span>
                  <span class="text-xs text-muted"> / {{ ad.rental.rate_unit }}</span>
                </div>

                <UButton
                  size="sm"
                  color="accent"
                  variant="solid"
                  label="Book Dates"
                  class="rounded-full test px-4 font-semibold"
                />
              </div>
            </div>
          </div>
        </article>
      </div>
    </section>
    <!-- Loading Skeletons -->
    <div v-if="status === 'pending'" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <USkeleton v-for="n in 6" :key="n" class="h-80 rounded-2xl" />
    </div>

    <!-- Empty State -->
    <div
      v-else-if="rentals.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-default bg-default px-4 py-16 text-center"
    >
      <UIcon name="i-mdi-car-key" class="size-12 text-dimmed" />
      <h3 class="text-base font-bold text-highlighted">No rentals found</h3>
      <p class="text-xs text-muted">
        Try clearing your search or switching to another rental category.
      </p>
    </div>

    <!-- Rentals Grid -->
    <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <article
        v-for="item in rentals"
        :key="item.id"
        class="flex flex-col overflow-hidden rounded-2xl border border-default bg-default transition hover:border-accent/50 hover:shadow-md"
        :class="hasUserBooked(item.id) ? '' : 'cursor-pointer'"
        @click="!hasUserBooked(item.id) && navigateTo(`/rentals/${item.slug}`)"
      >
        <div class="relative aspect-16/10 w-full overflow-hidden bg-muted">
          <img
            :src="item.images?.[0] || '/store/bg-1.jpg'"
            :alt="item.title"
            class="size-full object-cover"
          />

          <div class="absolute top-3 left-3 flex flex-wrap gap-1.5">
            <UBadge color="accent" variant="solid" size="xs" class="font-bold uppercase">
              {{ item.category.replace('_', ' ') }}
            </UBadge>
            <UBadge
              v-if="hasUserBooked(item.id)"
              color="success"
              variant="solid"
              size="xs"
              class="font-bold"
            >
              Booked
            </UBadge>
          </div>
        </div>

        <div class="flex flex-1 flex-col justify-between p-4">
          <div class="space-y-1.5">
            <h3 class="truncate text-base font-bold text-highlighted">{{ item.title }}</h3>

            <div class="flex items-center gap-1 text-xs text-muted">
              <UIcon name="i-mdi-map-marker" class="size-4 shrink-0 text-accent" />
              <span class="truncate">
                {{ [item.city, item.state].filter(Boolean).join(', ') || 'Nigeria' }}
              </span>
            </div>

            <div v-if="item.sellers" class="flex items-center gap-1 text-xs text-muted">
              <span class="truncate">Host: {{ item.sellers.business_name }}</span>
              <UIcon
                v-if="item.sellers.is_verified"
                name="i-mdi-check-decagram"
                class="size-4 shrink-0 text-primary"
              />
            </div>
          </div>

          <div>
            <USeparator class="my-3" />

            <div class="flex items-baseline justify-between gap-2">
              <div>
                <span class="text-lg font-extrabold text-primary">
                  {{ usePriceFormatter(Number(item.rate_amount)) }}
                </span>
                <span class="text-xs text-muted"> / {{ item.rate_unit }}</span>
              </div>

              <UButton
                size="md"
                :color="hasUserBooked(item.id) ? 'secondary' : 'accent'"
                variant="solid"
                :label="hasUserBooked(item.id) ? 'Already Booked' : 'Book Dates'"
                class="rounded-full px-4 font-semibold"
                @click.stop="
                  hasUserBooked(item.id)
                    ? navigateTo('/rentals/booking')
                    : navigateTo(`/rentals/${item.slug}`)
                "
              />
            </div>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>
