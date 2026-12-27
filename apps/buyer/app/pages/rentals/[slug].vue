<script setup lang="ts">
const route = useRoute()
const slug = computed(() => String(route.params.slug ?? ''))
const client = useSupabaseClient<Database>()
const user = useSupabaseUser()
const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)

const isOwnListing = computed(() =>
  Boolean(uid.value && rental.value?.seller_id && uid.value === rental.value.seller_id)
)

const toast = useToast()

definePageMeta({
  layout: 'account',
  middleware: ['auth', 'reset-page-title']
})

const { data: rental } = await useAsyncData<RentalListingWithHost | null>(
  () => `rental-${slug.value}`,
  async () => {
    const { data, error } = await client
      .from('rental_listings')
      .select(`
        *,
        sellers ( id, business_name, slug, logo_url, is_verified, state )
      `)
      .eq('slug', slug.value)
      .eq('published', true)
      .maybeSingle()

    if (error) {
      return null
    }
    return (data as unknown as RentalListingWithHost | null) ?? null
  },
  { watch: [slug] }
)

if (!rental.value) {
  throw createError({
    statusCode: 404,
    statusMessage: 'Rental listing not found',
    fatal: true
  })
}

const activeImageIndex = ref(0)
const galleryImages = computed(() =>
  rental.value?.images?.length ? rental.value.images : ['/store/bg-1.jpg']
)

const isLongTermLease = computed(
  () => rental.value?.rate_unit === 'year' || rental.value?.rate_unit === 'month'
)

function toLocalDateTimeInput(dt: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`
}

const todayStr = new Date().toISOString().slice(0, 10)
const now = new Date()
const defaultPickup = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0)
const defaultDropoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 17, 0)

const bookingForm = reactive({
  moveInDate: todayStr,
  leaseTermCount: 1,
  pickupDateTime: toLocalDateTimeInput(defaultPickup),
  dropoffDateTime: toLocalDateTimeInput(defaultDropoff),
  renterNotes: ''
})

const submitting = ref(false)
const blockedBookings = ref<{ start_at: string; end_at: string; status: string }[]>([])

watch(
  () => rental.value?.id,
  async id => {
    if (id) {
      blockedBookings.value = await fetchBlockedBookings(id)
    }
  },
  { immediate: true }
)

const parsedSpecifications = computed<{ name: string; value: string }[]>(() => {
  const raw = rental.value?.specifications
  if (!Array.isArray(raw)) {
    return []
  }
  return (raw as unknown[])
    .filter((s): s is Record<string, unknown> =>
      Boolean(s && typeof s === 'object' && !Array.isArray(s))
    )
    .map(s => ({
      name: String(s.name ?? '').trim(),
      value: String(s.value ?? '').trim()
    }))
    .filter(s => s.name && s.value)
})

function parseInputDate(val: string): Date | null {
  if (!val) {
    return null
  }
  const dt = new Date(val.includes('T') ? val : val.replace(' ', 'T'))
  return Number.isNaN(dt.getTime()) ? null : dt
}

const pickupTimestamp = computed(() => parseInputDate(bookingForm.pickupDateTime))
const dropoffTimestamp = computed(() => parseInputDate(bookingForm.dropoffDateTime))

const effectivePickupTimestamp = computed<Date | null>(() => {
  if (isLongTermLease.value) {
    if (!bookingForm.moveInDate) {
      return null
    }
    const dt = new Date(`${bookingForm.moveInDate}T09:00:00`)
    return Number.isNaN(dt.getTime()) ? null : dt
  }
  return pickupTimestamp.value
})

const effectiveDropoffTimestamp = computed<Date | null>(() => {
  if (isLongTermLease.value) {
    const start = effectivePickupTimestamp.value
    if (!start || bookingForm.leaseTermCount < 1) {
      return null
    }
    const end = new Date(start)
    if (rental.value?.rate_unit === 'year') {
      end.setFullYear(end.getFullYear() + bookingForm.leaseTermCount)
    } else {
      end.setMonth(end.getMonth() + bookingForm.leaseTermCount)
    }
    return end
  }
  return dropoffTimestamp.value
})
function formatSlotWindow(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(iso))
}

const isRangeValid = computed(() => {
  if (!effectivePickupTimestamp.value || !effectiveDropoffTimestamp.value) {
    return false
  }
  return effectiveDropoffTimestamp.value.getTime() > effectivePickupTimestamp.value.getTime()
})

const hasOverlapConflict = computed(() => {
  if (!effectivePickupTimestamp.value || !effectiveDropoffTimestamp.value || !isRangeValid.value) {
    return false
  }
  const startMs = effectivePickupTimestamp.value.getTime()
  const endMs = effectiveDropoffTimestamp.value.getTime()

  return blockedBookings.value.some(b => {
    const bStart = new Date(b.start_at).getTime()
    const bEnd = new Date(b.end_at).getTime()
    return startMs < bEnd && endMs > bStart
  })
})

const rentalBookingSchema = createRentalBookingSchema({
  isLongTermLease: () => isLongTermLease.value,
  hasOverlapConflict: () => hasOverlapConflict.value
})

const totalHours = computed(() => {
  if (!effectivePickupTimestamp.value || !effectiveDropoffTimestamp.value || !isRangeValid.value) {
    return 0
  }
  return (
    (effectiveDropoffTimestamp.value.getTime() - effectivePickupTimestamp.value.getTime()) /
    (1000 * 60 * 60)
  )
})

const durationLabel = computed(() => {
  if (isLongTermLease.value) {
    const unit = rental.value?.rate_unit === 'year' ? 'year' : 'month'
    return `${bookingForm.leaseTermCount} ${bookingForm.leaseTermCount === 1 ? unit : `${unit}s`}`
  }
  const hrs = Math.round(totalHours.value * 10) / 10
  if (hrs <= 0) {
    return '0 hrs'
  }
  const wholeDays = Math.floor(hrs / 24)
  const remHours = Math.round((hrs % 24) * 10) / 10

  const parts: string[] = []
  if (wholeDays > 0) {
    parts.push(`${wholeDays} ${wholeDays === 1 ? 'day' : 'days'}`)
  }
  if (remHours > 0) {
    parts.push(`${remHours} ${remHours === 1 ? 'hr' : 'hrs'}`)
  }
  return parts.join(' ')
})

const billedUnits = computed(() => {
  if (!rental.value) {
    return 0
  }
  if (isLongTermLease.value) {
    return bookingForm.leaseTermCount
  }
  if (totalHours.value <= 0) {
    return 0
  }
  const divisor =
    rental.value.rate_unit === 'hour'
      ? 1
      : rental.value.rate_unit === 'week'
        ? 24 * 7
        : rental.value.rate_unit === 'month'
          ? 24 * 30
          : 24

  return Math.max(0.25, Math.round((totalHours.value / divisor) * 100) / 100)
})

const rentalSubtotal = computed(() =>
  rental.value ? Math.round(billedUnits.value * Number(rental.value.rate_amount)) : 0
)

const grandTotal = computed(() =>
  rental.value ? rentalSubtotal.value + Number(rental.value.security_deposit ?? 0) : 0
)

async function handleRequestBooking() {
  if (
    !rental.value ||
    !effectivePickupTimestamp.value ||
    !effectiveDropoffTimestamp.value ||
    !isRangeValid.value
  ) {
    return
  }

  if (isOwnListing.value) {
    toast.add({
      title: 'You cannot book your own rental listing',
      color: 'warning',
      icon: 'i-mdi-account-alert-outline'
    })
    return
  }

  if (!uid.value) {
    toast.add({
      title: 'Please sign in to request a rental booking',
      color: 'warning',
      icon: 'i-mdi-account-alert-outline'
    })
    await navigateTo(`/users?redirect=/rentals/${rental.value.slug}`)
    return
  }

  submitting.value = true
  try {
    const { error } = await client.from('rental_bookings').insert({
      listing_id: rental.value.id,
      seller_id: rental.value.seller_id,
      renter_id: uid.value,
      start_at: effectivePickupTimestamp.value.toISOString(),
      end_at: effectiveDropoffTimestamp.value.toISOString(),
      total_units: billedUnits.value,
      unit_rate: Number(rental.value.rate_amount),
      deposit_amount: Number(rental.value.security_deposit ?? 0),
      total_amount: grandTotal.value,
      renter_notes: bookingForm.renterNotes.trim() || null
    })

    if (error) {
      throw error
    }

    toast.add({
      title: 'Booking request sent!',
      description: 'The host will confirm your dates shortly.',
      color: 'success',
      icon: 'i-mdi-calendar-check'
    })
    bookingForm.renterNotes = ''
    blockedBookings.value = await fetchBlockedBookings(rental.value.id)
    await navigateTo('/rentals/booking')
  } catch (error: unknown) {
    console.error(error)
    const errObj = error as { code?: string; message?: string }
    if (errObj?.code === '23P01' || errObj?.message?.includes('no_overlapping_rental_bookings')) {
      toast.add({
        title: 'Dates Just Booked',
        description: 'Those dates were just booked by another renter. Please pick different dates.',
        color: 'warning',
        icon: 'i-mdi-calendar-alert'
      })
      if (rental.value) {
        blockedBookings.value = await fetchBlockedBookings(rental.value.id)
      }
      return
    }

    const msg = errObj?.message || 'Could not complete booking'
    toast.add({
      title: msg,
      color: 'error',
      icon: 'i-mdi-alert-circle-outline'
    })
  } finally {
    submitting.value = false
  }
}

const rentalShareTitle = computed(() => {
  if (!rental.value) {
    return 'Rental Listing | Trove Rentals'
  }
  const rate = usePriceFormatter(Number(rental.value.rate_amount ?? 0))
  return `${rental.value.title} (${rate}/${rental.value.rate_unit}) | Trove Rentals`
})

const config = useRuntimeConfig()
const buyerBaseUrl = computed(() => String(config.public.buyerUrl || '').replace(/\/$/, ''))
const rentalShareImage = computed(() => {
  const [firstImg] = rental.value?.images ?? []
  if (firstImg && /^https?:\/\//i.test(firstImg)) {
    return firstImg
  }
  return `${buyerBaseUrl.value}/icons/favicon-512.png`
})

const rentalShareDesc = computed(
  () =>
    rental.value?.description?.slice(0, 160) ||
    `Rent ${rental.value?.title || 'verified vehicles, equipment & spaces'} on Trove Rentals.`
)

async function handleShareRental() {
  if (!import.meta.client || !rental.value) {
    return
  }
  const shareUrl = `${buyerBaseUrl.value || globalThis.window.location.origin}/rentals/${rental.value.slug}`
  if (navigator.share) {
    try {
      await navigator.share({
        title: rental.value.title,
        text: rentalShareDesc.value,
        url: shareUrl
      })
      return
    } catch {
      // Fallback to clipboard
    }
  }
  await navigator.clipboard.writeText(shareUrl)
  toast.add({
    title: 'Rental link copied to clipboard',
    color: 'success',
    icon: 'i-mdi-content-copy'
  })
}

useSeoMeta({
  title: () => rentalShareTitle.value,
  ogTitle: () => rentalShareTitle.value,
  description: () => rentalShareDesc.value,
  ogDescription: () => rentalShareDesc.value,
  ogImage: () => rentalShareImage.value,
  ogType: 'website',
  twitterCard: 'summary_large_image',
  twitterTitle: () => rentalShareTitle.value,
  twitterDescription: () => rentalShareDesc.value,
  twitterImage: () => rentalShareImage.value
})
</script>
<template>
  <div v-if="rental" class="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
    <!-- Top Breadcrumb & Share Bar -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <UButton
        to="/rentals"
        size="md"
        color="neutral"
        variant="outline"
        icon="i-mdi-arrow-left"
        label="Back to Rentals"
        class="min-h-10 rounded-full px-4 font-bold"
      />

      <UButton
        size="md"
        color="neutral"
        variant="ghost"
        icon="i-mdi-share-variant-outline"
        label="Share Listing"
        class="min-h-10 rounded-full px-4 font-bold"
        @click="handleShareRental"
      />
    </div>

    <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <!-- Left: Interactive Media Gallery, Host Card & Specifications (7 cols) -->
      <div class="space-y-4 lg:col-span-7">
        <div class="space-y-2.5">
          <div
            class="aspect-16/10 overflow-hidden rounded-3xl border border-default bg-muted shadow-xs"
          >
            <img
              :src="galleryImages[activeImageIndex] || '/store/bg-1.jpg'"
              :alt="rental.title"
              class="size-full object-cover transition duration-300"
            />
          </div>

          <div
            v-if="galleryImages.length > 1"
            class="no-scrollbar flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]"
          >
            <button
              v-for="(img, idx) in galleryImages"
              :key="idx"
              type="button"
              class="size-16 shrink-0 cursor-pointer overflow-hidden rounded-2xl border-2 transition sm:size-20"
              :class="
                activeImageIndex === idx
                  ? 'border-accent shadow-xs'
                  : 'border-transparent opacity-70 hover:opacity-100'
              "
              @click="activeImageIndex = idx"
            >
              <img :src="img" :alt="`${rental.title} ${idx + 1}`" class="size-full object-cover" />
            </button>
          </div>
        </div>
        <div class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-2xs sm:p-6">
          <div class="flex flex-wrap items-center gap-2">
            <UBadge
              color="accent"
              variant="solid"
              size="sm"
              class="rounded-full px-3.5 font-extrabold uppercase"
            >
              {{ rental.category.replace('_', ' ') }}
            </UBadge>
            <UBadge
              color="primary"
              variant="subtle"
              size="sm"
              icon="i-mdi-shield-check-outline"
              label="Escrow Protected"
              class="rounded-full font-bold"
            />
          </div>

          <h1 class="text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl">
            {{ rental.title }}
          </h1>

          <p class="flex items-center gap-1.5 text-xs font-semibold text-muted sm:text-sm">
            <UIcon name="i-mdi-map-marker" class="size-4.5 shrink-0 text-accent" />
            <span>
              {{ [rental.pickup_address, rental.city, rental.state].filter(Boolean).join(', ') }}
            </span>
          </p>

          <!-- Verified Host Card -->
          <NuxtLink
            v-if="rental.sellers?.slug"
            :to="`/stores/${rental.sellers.slug}`"
            class="flex items-center justify-between gap-3 rounded-2xl border border-default bg-elevated/40 p-3.5 transition hover:border-accent/50"
          >
            <div class="flex min-w-0 items-center gap-3">
              <img
                :src="rental.sellers.logo_url || '/icons/logo-light1.png'"
                :alt="rental.sellers.business_name"
                class="size-11 shrink-0 rounded-xl border border-default bg-default object-cover"
              />
              <div class="min-w-0">
                <div class="flex items-center gap-1">
                  <span class="truncate text-sm font-extrabold text-highlighted">
                    {{ rental.sellers.business_name }}
                  </span>
                  <UIcon
                    v-if="rental.sellers.is_verified"
                    name="i-mdi-check-decagram"
                    class="size-4 shrink-0 text-primary"
                  />
                </div>
                <div class="text-xs text-muted">Hosted on Trove • View storefront</div>
              </div>
            </div>
            <UIcon name="i-mdi-chevron-right" class="size-5 shrink-0 text-muted" />
          </NuxtLink>

          <USeparator />

          <p v-if="rental.description" class="text-sm leading-relaxed text-default">
            {{ rental.description }}
          </p>

          <div v-if="parsedSpecifications.length > 0" class="pt-1">
            <h2 class="mb-2.5 text-sm font-extrabold text-highlighted">Specifications</h2>
            <div class="overflow-hidden rounded-2xl border border-default">
              <table class="w-full divide-y divide-default text-left text-xs">
                <tbody class="divide-y divide-default">
                  <tr v-for="(spec, idx) in parsedSpecifications" :key="idx">
                    <th class="w-2/5 bg-muted/40 px-3.5 py-2.5 font-bold text-highlighted">
                      {{ spec.name }}
                    </th>
                    <td class="px-3.5 py-2.5 text-muted">{{ spec.value }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <UButton
            block
            size="lg"
            color="neutral"
            variant="soft"
            icon="i-mdi-headset"
            label="Ask Trove Concierge"
            :to="{
              path: '/users/messages',
              query: {
                rental: rental.id,
                seller: rental.seller_id,
                subject: rental.title,
                q: `Hi Trove Concierge, can you confirm if '${rental.title}' is available for my dates?`
              }
            }"
            class="min-h-11 rounded-full font-bold"
          />
        </div>
      </div>
      <!-- Right: Sticky Date-Range Booking Card (5 cols) -->
      <UForm
        :schema="rentalBookingSchema"
        :state="bookingForm"
        class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-md sm:p-6 lg:sticky lg:top-20 lg:col-span-5"
        @submit="handleRequestBooking"
      >
        <div class="flex items-baseline justify-between border-b border-default pb-3.5">
          <div>
            <span class="text-2xl font-extrabold text-primary sm:text-3xl">
              {{ usePriceFormatter(Number(rental.rate_amount)) }}
            </span>
            <span class="text-xs font-semibold text-muted"> / {{ rental.rate_unit }}</span>
          </div>

          <UBadge
            color="accent"
            variant="subtle"
            size="xs"
            label="Instant Request"
            class="rounded-full font-bold"
          />
        </div>

        <!-- Long-term Lease Inputs -->
        <div v-if="isLongTermLease" class="space-y-3">
          <UFormField label="Preferred Move-In Date *" name="moveInDate">
            <UInput
              v-model="bookingForm.moveInDate"
              size="xl"
              type="date"
              :min="todayStr"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="`Lease Duration (${rental.rate_unit === 'year' ? 'Years' : 'Months'}) *`"
            name="leaseTermCount"
          >
            <USelect
              v-model="bookingForm.leaseTermCount"
              size="xl"
              class="w-full"
              :items="
                [1, 2, 3, 4, 5, 6].map(n => ({
                  label: `${n} ${rental!.rate_unit === 'year' ? (n === 1 ? 'Year' : 'Years') : n === 1 ? 'Month' : 'Months'}`,
                  value: n
                }))
              "
            />
          </UFormField>

          <p v-if="effectiveDropoffTimestamp" class="text-xs text-muted">
            Lease end date:
            <strong class="text-highlighted">
              {{
                effectiveDropoffTimestamp.toLocaleDateString('en-GB', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric'
                })
              }}
            </strong>
          </p>
        </div>

        <!-- Short-term DateTime Inputs -->
        <div v-else class="space-y-3">
          <UFormField label="Pickup Date & Time *" name="pickupDateTime">
            <UInput
              v-model="bookingForm.pickupDateTime"
              type="datetime-local"
              :min="`${todayStr}T00:00`"
              size="xl"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Drop-off Date & Time *" name="dropoffDateTime">
            <UInput
              v-model="bookingForm.dropoffDateTime"
              type="datetime-local"
              :min="bookingForm.pickupDateTime || `${todayStr}T00:00`"
              size="xl"
              class="w-full"
            />
          </UFormField>

          <UAlert
            v-if="hasOverlapConflict"
            color="error"
            variant="subtle"
            icon="i-mdi-calendar-alert"
            description="This item is already booked during part of your selected window. Please choose different times."
          />

          <!-- Booked Slots Notice -->
          <div
            v-if="blockedBookings.length > 0"
            class="space-y-1 rounded-2xl border border-default bg-muted/40 p-3.5 text-xs text-muted"
          >
            <div class="font-extrabold text-highlighted">Currently Booked Windows:</div>
            <div v-for="(slot, idx) in blockedBookings" :key="idx">
              • {{ formatSlotWindow(slot.start_at) }} → {{ formatSlotWindow(slot.end_at) }}
              <span class="uppercase">({{ slot.status }})</span>
            </div>
          </div>
        </div>

        <UFormField label="Notes for host (optional)" name="renterNotes">
          <UTextarea
            v-model="bookingForm.renterNotes"
            :rows="2"
            placeholder="Pickup time, chauffeur request, or project site details..."
            class="w-full"
          />
        </UFormField>

        <!-- Price Breakdown Summary -->
        <div
          v-if="isRangeValid"
          class="space-y-2 rounded-2xl border border-default bg-elevated/40 p-4 text-sm"
        >
          <div class="flex justify-between">
            <span class="text-muted">Duration</span>
            <span class="font-bold text-highlighted">{{ durationLabel }}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-muted">
              {{ usePriceFormatter(Number(rental.rate_amount)) }} / {{ rental.rate_unit }} ×
              {{ durationLabel }}
            </span>
            <span class="text-highlighted">{{ usePriceFormatter(rentalSubtotal) }}</span>
          </div>
          <div v-if="Number(rental.security_deposit) > 0" class="flex justify-between">
            <span class="text-muted">Refundable Security Deposit</span>
            <span class="text-highlighted">
              {{ usePriceFormatter(Number(rental.security_deposit)) }}
            </span>
          </div>
          <USeparator />
          <div class="flex justify-between text-base font-extrabold">
            <span class="text-highlighted">Total</span>
            <span class="text-primary">{{ usePriceFormatter(grandTotal) }}</span>
          </div>
        </div>

        <UAlert
          v-if="isOwnListing"
          color="info"
          variant="subtle"
          icon="i-mdi-storefront-outline"
          title="Your Rental Listing"
          description="You are the host of this item and cannot place a booking on your own listing."
        />

        <UButton
          v-else
          type="submit"
          block
          size="xl"
          color="accent"
          variant="solid"
          icon="i-mdi-calendar-check"
          label="Request Rental Booking"
          class="min-h-12 rounded-full font-extrabold shadow-sm"
          :disabled="hasOverlapConflict || isOwnListing"
          :loading="submitting"
        />
      </UForm>
    </div>
  </div>
</template>
