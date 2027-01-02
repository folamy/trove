<script setup lang="ts">
const { pageTitle, setPageTitle } = usePageTitle()

definePageMeta({
  middleware: ['reset-page-title']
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
    default: () => ({ sponsoredItems: [], sponsoredRentals: [], sponsoredDishes: [] })
  })
])

const sponsoredRentals = computed(() =>
  sponsoredData.value.sponsoredRentals.filter(
    ad => category.value === 'all' || ad.rental.category === category.value
  )
)

const categories = [
  { label: 'All Rentals', value: 'all', icon: 'i-mdi-apps' },
  { label: 'Cars', value: 'car', icon: 'i-mdi-car-outline' },
  { label: 'Motorcycles', value: 'motorcycle', icon: 'i-mdi-motorbike' },
  { label: 'Houses & Property', value: 'property', icon: 'i-mdi-home-city-outline' },
  { label: 'Equipment', value: 'equipment', icon: 'i-mdi-tools' },
  { label: 'Event Gear', value: 'event_gear', icon: 'i-mdi-speaker' }
]

const popularSearches = ['SUV', 'Apartment', 'Generator', 'Camera', 'Sound System', 'Bike']

function applyQuickSearch(term: string) {
  search.value = term
  nextTick(() => {
    document
      .getElementById('rentals-catalog')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
}

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'Rental Services — Trove',
    caption: 'Book verified cars, motorcycles, power tools, stays, and event equipment'
  })
})
</script>
<template>
  <div>
    <!-- STICKY MOBILE RENTALS SEARCH, BOOKINGS & POPULAR TAGS BAR (< md) -->
    <div
      class="sticky top-[calc(56px+env(safe-area-inset-top))] z-30 space-y-2 border-b border-default bg-default/95 px-3.5 py-2.5 backdrop-blur-xl md:hidden"
    >
      <div class="flex items-center gap-2">
        <UInput
          v-model="search"
          size="lg"
          icon="i-mdi-magnify"
          placeholder="Search cars, apartments, tools, cities..."
          class="min-w-0 flex-1"
          :ui="{
            base: 'rounded-full focus:outline-none focus:ring-1 focus:ring-muted focus-visible:ring-muted border-neutral'
          }"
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
          to="/rentals/booking"
          size="lg"
          color="accent"
          variant="soft"
          icon="i-mdi-calendar-check-outline"
          aria-label="My Bookings"
          class="relative min-h-12 shrink-0 rounded-xl px-3 font-extrabold"
        >
          <span class="text-xs">Bookings</span>
          <ClientOnly>
            <span
              v-if="userBookedIds.length > 0"
              class="ml-1 grid min-w-4.5 place-items-center rounded-full bg-accent px-1 text-[10px] font-extrabold text-white"
            >
              {{ userBookedIds.length }}
            </span>
          </ClientOnly>
        </UButton>
      </div>

      <!-- One-Tap Popular Rental Chips -->
      <div
        class="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]"
      >
        <span
          class="inline-flex shrink-0 items-center gap-1 text-[11px] font-extrabold text-accent"
        >
          <UIcon name="i-mdi-fire" class="size-3.5" />
          <span>Popular:</span>
        </span>
        <button
          v-for="chip in popularSearches"
          :key="chip"
          type="button"
          class="min-h-7.5 shrink-0 cursor-pointer rounded-full border border-default bg-elevated/60 px-3 text-[11px] font-bold text-highlighted transition active:scale-95"
          @click="applyQuickSearch(chip)"
        >
          {{ chip }}
        </button>
      </div>
    </div>

    <!-- Asymmetric Fleet & Property Hero Stage (Desktop >= md) -->
    <section
      class="relative hidden overflow-hidden border-b border-default bg-linear-to-br from-accent/10 via-elevated/40 to-default py-10 sm:py-14 md:block"
    >
      <div
        aria-hidden="true"
        class="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-accent/15 blur-3xl"
      />

      <div
        class="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 sm:px-6 lg:grid-cols-12"
      >
        <!-- Left Editorial Copy (6 cols) -->
        <div class="min-w-0 space-y-5 lg:col-span-6">
          <div class="flex flex-wrap items-center gap-2">
            <div
              class="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-default/90 px-4 py-1.5 text-xs font-extrabold tracking-wider text-accent shadow-2xs backdrop-blur-md"
            >
              <UIcon name="i-mdi-car-key" class="size-4" />
              <span>TROVE RENTALS & FLEET</span>
            </div>
            <span class="text-xs font-bold text-muted">
              {{ rentals.length }} available listing(s)
            </span>
          </div>

          <h1
            class="font-display text-4xl font-extrabold tracking-tight text-highlighted sm:text-5xl lg:leading-[1.08]"
          >
            Rent cars, stays & gear,
            <span class="block text-accent">on your schedule.</span>
          </h1>

          <p class="max-w-lg text-sm leading-relaxed text-muted sm:text-base">
            Book verified vehicles, apartments, power tools, and event equipment from trusted hosts
            with escrow-protected reservations.
          </p>

          <div class="flex flex-wrap items-center gap-3 pt-1">
            <UButton
              to="/rentals/booking"
              size="lg"
              color="accent"
              variant="soft"
              icon="i-mdi-calendar-check-outline"
              aria-label="My Bookings"
              class="relative min-h-12 shrink-0 rounded-xl px-3 font-extrabold"
            >
              <span class="text-xs">Bookings</span>
              <ClientOnly>
                <span
                  v-if="userBookedIds.length > 0"
                  class="ml-1 grid min-w-4.5 place-items-center rounded-full bg-accent px-1 text-[10px] font-extrabold text-white"
                >
                  {{ userBookedIds.length }}
                </span>
              </ClientOnly>
            </UButton>

            <ClientOnly>
              <UButton
                size="xl"
                color="neutral"
                variant="outline"
                icon="i-mdi-refresh"
                label="Refresh Fleet"
                class="min-h-12 rounded-full bg-default px-6 font-bold"
                :loading="status === 'pending'"
                @click="refresh()"
              />
            </ClientOnly>
          </div>
        </div>

        <!-- Right Interactive Search & Quick Tags Dock (6 cols) -->
        <div class="min-w-0 lg:col-span-6">
          <div
            class="space-y-4 rounded-3xl border border-default bg-default/95 p-5 shadow-xl backdrop-blur-xl sm:p-6"
          >
            <div class="flex items-center justify-between">
              <div class="text-sm font-extrabold text-highlighted">
                Search Vehicles, Stays & Equipment
              </div>
              <UBadge
                color="accent"
                variant="soft"
                size="xs"
                label="Verified Hosts"
                class="rounded-full font-bold"
              />
            </div>

            <UInput
              v-model="search"
              size="xl"
              icon="i-mdi-magnify"
              placeholder="Search by vehicle, tool, city, or state..."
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

            <!-- One-Tap Popular Rental Chips -->
            <div
              class="no-scrollbar flex items-center gap-2 overflow-x-auto [scrollbar-width:none]"
            >
              <span class="shrink-0 text-xs font-extrabold text-accent">Popular:</span>
              <button
                v-for="chip in popularSearches"
                :key="chip"
                type="button"
                class="min-h-9 shrink-0 cursor-pointer rounded-full border border-default bg-elevated/60 px-3.5 text-xs font-bold text-highlighted transition hover:border-accent hover:bg-accent hover:text-white active:scale-95"
                @click="applyQuickSearch(chip)"
              >
                {{ chip }}
              </button>
            </div>

            <div
              class="flex flex-wrap items-center gap-4 border-t border-default pt-3 text-xs text-muted"
            >
              <span class="inline-flex items-center gap-1.5 font-semibold">
                <UIcon name="i-mdi-shield-check-outline" class="size-4 text-accent" />
                <span>Escrow-Protected Dates</span>
              </span>
              <span class="inline-flex items-center gap-1.5 font-semibold">
                <UIcon name="i-mdi-check-decagram" class="size-4 text-primary" />
                <span>KYC-Verified Hosts</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <div
      id="rentals-catalog"
      class="mx-auto max-w-7xl scroll-mt-24 space-y-6 px-3.5 py-4 sm:px-6 sm:py-10"
    >
      <!-- Large Touch-Friendly Category Filter Pills -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div
          class="no-scrollbar flex flex-1 items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none]"
        >
          <UButton
            v-for="cat in categories"
            :key="cat.value"
            size="lg"
            :color="category === cat.value ? 'accent' : 'neutral'"
            :variant="category === cat.value ? 'solid' : 'outline'"
            :icon="cat.icon"
            :label="cat.label"
            class="min-h-11 shrink-0 rounded-full px-5 font-bold"
            @click="category = cat.value"
          />
        </div>

        <UButton
          v-if="search || category !== 'all'"
          size="md"
          color="neutral"
          variant="ghost"
          icon="i-mdi-filter-remove-outline"
          label="Reset"
          class="min-h-10 rounded-full px-4 font-bold"
          @click="
            () => {
              search = ''
              category = 'all'
            }
          "
        />
      </div>
      <!-- Sponsored Rentals Section -->
      <section
        v-if="sponsoredRentals.length > 0 && !search.trim()"
        class="space-y-3.5 rounded-3xl border border-warning/30 bg-warning/5 p-4 sm:p-6"
      >
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <UIcon name="i-mdi-bullhorn-outline" class="size-5 text-warning" />
            <h2 class="text-sm font-extrabold tracking-wide text-highlighted uppercase">
              Sponsored Rentals
            </h2>
          </div>
          <UBadge color="warning" variant="subtle" size="sm" label="Promoted" />
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <article
            v-for="ad in sponsoredRentals"
            :key="ad.adId"
            class="group flex cursor-pointer flex-col overflow-hidden rounded-3xl border border-warning/40 bg-default shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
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
                class="size-full object-cover transition duration-300 group-hover:scale-105"
              />
              <div class="absolute top-3 left-3 flex flex-wrap gap-1.5">
                <UBadge
                  color="warning"
                  variant="solid"
                  size="xs"
                  class="rounded-full font-extrabold uppercase"
                >
                  Sponsored
                </UBadge>
                <UBadge
                  color="accent"
                  variant="solid"
                  size="xs"
                  class="rounded-full font-bold uppercase"
                >
                  {{ ad.rental.category.replace('_', ' ') }}
                </UBadge>
              </div>
            </div>

            <div class="flex flex-1 flex-col justify-between p-4 sm:p-5">
              <div class="space-y-1">
                <h3 class="truncate text-base font-extrabold text-highlighted">
                  {{ ad.rental.title }}
                </h3>
                <div class="flex items-center gap-1 text-xs text-muted">
                  <UIcon name="i-mdi-map-marker" class="size-4 shrink-0 text-accent" />
                  <span class="truncate">
                    {{
                      [ad.rental.city, ad.rental.state].filter(Boolean).join(', ') ||
                      'Verified Location'
                    }}
                  </span>
                </div>
              </div>

              <div>
                <USeparator class="my-3.5" />
                <div class="flex items-center justify-between gap-2">
                  <div>
                    <span class="text-lg font-extrabold text-primary">
                      {{ usePriceFormatter(Number(ad.rental.rate_amount)) }}
                    </span>
                    <span class="text-xs text-muted"> / {{ ad.rental.rate_unit }}</span>
                  </div>

                  <UButton
                    size="md"
                    color="accent"
                    variant="solid"
                    label="Book Dates"
                    class="min-h-10 rounded-full px-5 font-extrabold"
                  />
                </div>
              </div>
            </div>
          </article>
        </div>
      </section>

      <!-- Loading Skeletons -->
      <div v-if="status === 'pending'" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <USkeleton v-for="n in 6" :key="n" class="h-84 rounded-3xl" />
      </div>

      <!-- Empty State -->
      <div
        v-else-if="rentals.length === 0"
        class="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-default bg-elevated/30 px-4 py-16 text-center"
      >
        <span class="grid size-14 place-items-center rounded-2xl bg-accent/10 text-accent">
          <UIcon name="i-mdi-car-key" class="size-8" />
        </span>
        <h3 class="text-base font-extrabold text-highlighted">No rentals found</h3>
        <p class="max-w-sm text-xs text-muted">
          Try clearing your search or switching to another rental category.
        </p>
      </div>

      <!-- Rentals Grid -->
      <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <article
          v-for="item in rentals"
          :key="item.id"
          class="group flex flex-col overflow-hidden rounded-3xl border border-default bg-default shadow-xs transition hover:-translate-y-0.5 hover:border-accent/60 hover:shadow-md"
          :class="hasUserBooked(item.id) ? '' : 'cursor-pointer'"
          @click="!hasUserBooked(item.id) && navigateTo(`/rentals/${item.slug}`)"
        >
          <div class="relative aspect-16/10 w-full overflow-hidden bg-muted">
            <img
              :src="item.images?.[0] || '/store/bg-1.jpg'"
              :alt="item.title"
              class="size-full object-cover transition duration-300 group-hover:scale-105"
            />

            <div class="absolute top-3 left-3 flex flex-wrap gap-1.5">
              <UBadge
                color="accent"
                variant="solid"
                size="xs"
                class="rounded-full font-extrabold uppercase"
              >
                {{ item.category.replace('_', ' ') }}
              </UBadge>
              <UBadge
                v-if="hasUserBooked(item.id)"
                color="success"
                variant="solid"
                size="xs"
                class="rounded-full font-bold"
              >
                Booked
              </UBadge>
            </div>
          </div>

          <div class="flex flex-1 flex-col justify-between p-4 sm:p-5">
            <div class="space-y-1.5">
              <h3 class="truncate text-base font-extrabold text-highlighted">{{ item.title }}</h3>

              <div class="flex items-center gap-1 text-xs text-muted">
                <UIcon name="i-mdi-map-marker" class="size-4 shrink-0 text-accent" />
                <span class="truncate">
                  {{ [item.city, item.state].filter(Boolean).join(', ') || 'Verified Location' }}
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
              <USeparator class="my-3.5" />

              <div class="flex items-center justify-between gap-2">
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
                  class="min-h-10 rounded-full px-5 font-extrabold"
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
  </div>
</template>
