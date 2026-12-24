<script setup lang="ts">
definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const toast = useToast()
const { confirm } = useConfirmDialog()
const { isElapsed, formatRemainingTime } = useRentalCountdown()

const tab = ref<'bookings' | 'listings'>('bookings')
const bookingSearch = ref('')
const bookingFilter = ref('all')
const listingSearch = ref('')
const listingCategoryFilter = ref('all')
const updatingBookingId = ref<string | null>(null)
const togglingListingId = ref<string | null>(null)

const sellerId = computed(() => user.value?.sub ?? user.value?.id ?? null)
let realtimeChannel: ReturnType<typeof supabase.channel> | null = null

const { pageTitle, setPageTitle } = usePageTitle()
useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})
watchEffect(() => {
  setPageTitle({
    title: 'Rentals Manager',
    caption: 'Manage fleet availability, booking approvals, active timers, and extension requests'
  })
})

const {
  data: hostData,
  status,
  refresh
} = await useAsyncData(
  () => `seller-rentals-${sellerId.value ?? 'anon'}`,
  async () => {
    let uid = sellerId.value
    if (!uid) {
      const { data } = await supabase.auth.getUser()
      uid = data.user?.id ?? null
    }
    if (!uid) {
      return { listings: [], bookings: [] }
    }

    const [listingsRes, bookingsRes] = await Promise.all([
      supabase
        .from('rental_listings')
        .select('*')
        .eq('seller_id', uid)
        .order('created_at', { ascending: false }),
      supabase
        .from('rental_bookings')
        .select('*, rental_listings(title, category, rate_unit)')
        .eq('seller_id', uid)
        .order('created_at', { ascending: false })
    ])

    return {
      listings: listingsRes.data ?? [],
      bookings: bookingsRes.data ?? []
    }
  },
  {
    server: false,
    default: () => ({ listings: [], bookings: [] }),
    watch: [sellerId]
  }
)

const kpis = computed(() => {
  const { bookings, listings } = hostData.value
  const paidRevenue = bookings
    .filter(b => b.payment_status === 'paid')
    .reduce((sum, b) => sum + Number(b.total_amount ?? 0), 0)

  return {
    paidRevenue,
    activeCount: bookings.filter(b => b.status === 'active').length,
    pendingCount: bookings.filter(b => b.status === 'pending' || b.extension_status === 'pending')
      .length,
    availableListings: listings.filter(l => l.is_available).length
  }
})

const filteredBookings = computed(() => {
  const term = (bookingSearch.value || '').trim().toLowerCase()
  return hostData.value.bookings.filter(b => {
    const matchesStatus =
      bookingFilter.value === 'all'
        ? true
        : bookingFilter.value === 'extension'
          ? b.extension_status === 'pending'
          : b.status === bookingFilter.value

    if (!matchesStatus) {
      return false
    }
    if (!term) {
      return true
    }

    const title = ((b.rental_listings as { title?: string } | null)?.title ?? '').toLowerCase()
    const code = (b.booking_code ?? '').toLowerCase()
    return title.includes(term) || code.includes(term)
  })
})

const filteredListings = computed(() => {
  const term = listingSearch.value.trim().toLowerCase()
  return hostData.value.listings.filter(l => {
    const matchesCat =
      listingCategoryFilter.value === 'all' || l.category === listingCategoryFilter.value
    if (!matchesCat) {
      return false
    }
    if (!term) {
      return true
    }
    return (
      l.title.toLowerCase().includes(term) ||
      (l.city ?? '').toLowerCase().includes(term) ||
      (l.state ?? '').toLowerCase().includes(term)
    )
  })
})

async function updateBookingStatus(bookingId: string, newStatus: string) {
  updatingBookingId.value = bookingId
  try {
    const { error } = await supabase
      .from('rental_bookings')
      .update({ status: newStatus, updated_at: new Date().toISOString() })
      .eq('id', bookingId)

    if (error) {
      throw error
    }
    toast.add({
      title: `Booking marked as ${newStatus}`,
      color: 'success',
      icon: 'i-mdi-check-circle-outline'
    })
    await refresh()
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to update booking'
    toast.add({ title: msg, color: 'error', icon: 'i-mdi-alert-circle-outline' })
  } finally {
    updatingBookingId.value = null
  }
}

async function handleExtensionDecision(
  booking: (typeof hostData.value.bookings)[number],
  approve: boolean
) {
  updatingBookingId.value = booking.id
  try {
    const payload =
      approve && booking.extension_requested_end_at
        ? {
            extension_status: 'approved',
            extension_payment_status: 'unpaid',
            updated_at: new Date().toISOString()
          }
        : {
            extension_status: 'rejected',
            extension_payment_status: 'none',
            extension_requested_end_at: null,
            extension_extra_amount: 0,
            updated_at: new Date().toISOString()
          }

    const { error } = await supabase.from('rental_bookings').update(payload).eq('id', booking.id)

    if (error) {
      throw error
    }
    toast.add({
      title: approve
        ? 'Extension approved — awaiting renter payment'
        : 'Extension request declined',
      color: approve ? 'success' : 'info',
      icon: approve ? 'i-mdi-clock-check-outline' : 'i-mdi-clock-remove-outline'
    })
    await refresh()
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not update extension'
    toast.add({ title: msg, color: 'error', icon: 'i-mdi-alert-circle-outline' })
  } finally {
    updatingBookingId.value = null
  }
}

async function toggleListingAvailability(listingId: string, nextValue: boolean) {
  togglingListingId.value = listingId
  try {
    const { error } = await supabase
      .from('rental_listings')
      .update({ is_available: nextValue, updated_at: new Date().toISOString() })
      .eq('id', listingId)

    if (error) {
      throw error
    }
    toast.add({
      title: nextValue ? 'Listing marked available' : 'Listing paused',
      color: 'success',
      icon: 'i-mdi-check-circle-outline'
    })
    await refresh()
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not update availability'
    toast.add({ title: msg, color: 'error', icon: 'i-mdi-alert-circle-outline' })
  } finally {
    togglingListingId.value = null
  }
}

async function confirmEarlyReturn(bookingId: string) {
  const ok = await confirm({
    title: 'Confirm Early Return',
    message: 'The scheduled drop-off time has not elapsed yet. Mark this item as returned early?',
    confirmLabel: 'Yes, Mark Returned',
    cancelLabel: 'Not Yet',
    confirmColor: 'secondary',
    icon: 'i-mdi-car-key'
  })

  if (ok) {
    await updateBookingStatus(bookingId, 'returned')
  }
}

function teardownRealtime() {
  if (realtimeChannel) {
    supabase.removeChannel(realtimeChannel)
    realtimeChannel = null
  }
}

watch(
  sellerId,
  uid => {
    teardownRealtime()
    if (!uid || !import.meta.client) {
      return
    }

    realtimeChannel = supabase
      .channel(`seller-rentals-${uid}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'rental_bookings',
          filter: `seller_id=eq.${uid}`
        },
        payload => {
          const code = (payload.new as { booking_code?: string }).booking_code ?? ''
          toast.add({
            title: `New rental booking request received${code ? ` (${code})` : ''}!`,
            icon: 'i-mdi-calendar-alert',
            color: 'primary'
          })
          refresh()
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'rental_bookings',
          filter: `seller_id=eq.${uid}`
        },
        payload => {
          const nextRow = payload.new as Record<string, unknown>
          const prevRow = payload.old as Record<string, unknown>
          const code = String(nextRow.booking_code ?? '')

          if (nextRow.payment_status === 'paid' && prevRow.payment_status !== 'paid') {
            toast.add({
              title: `Payment received for booking ${code}! Ready for handover.`,
              icon: 'i-mdi-cash-check',
              color: 'success'
            })
          } else if (
            nextRow.extension_status === 'pending' &&
            prevRow.extension_status !== 'pending'
          ) {
            toast.add({
              title: `Extension requested for booking ${code}!`,
              icon: 'i-mdi-clock-plus-outline',
              color: 'info'
            })
          } else if (
            nextRow.extension_payment_status === 'paid' &&
            prevRow.extension_payment_status !== 'paid'
          ) {
            toast.add({
              title: `Extension payment received for ${code}! Drop-off timer updated.`,
              icon: 'i-mdi-check-decagram',
              color: 'success'
            })
          }

          refresh()
        }
      )
      .subscribe()
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  teardownRealtime()
})
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <!-- 4 KPI Cards -->
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">Paid Rental Revenue</div>
        <div class="mt-1 truncate text-lg font-bold text-success sm:text-xl">
          {{ usePriceFormatter(kpis.paidRevenue) }}
        </div>
      </div>

      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">Active Rentals</div>
        <div class="mt-1 text-lg font-bold text-primary sm:text-xl">{{ kpis.activeCount }}</div>
      </div>

      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">Pending Actions</div>
        <div class="mt-1 text-lg font-bold text-warning sm:text-xl">{{ kpis.pendingCount }}</div>
      </div>

      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="text-xs text-muted">Available Listings</div>
        <div class="mt-1 text-lg font-bold text-highlighted sm:text-xl">
          {{ kpis.availableListings }} / {{ hostData.listings.length }}
        </div>
      </div>
    </div>

    <!-- Navigation Tabs -->
    <div class="flex gap-2 border-b border-default pb-2">
      <UButton
        size="md"
        :color="tab === 'bookings' ? 'primary' : 'neutral'"
        :variant="tab === 'bookings' ? 'solid' : 'ghost'"
        :label="`Bookings (${hostData.bookings.length})`"
        class="rounded-full px-4 font-semibold"
        @click="tab = 'bookings'"
      />
      <UButton
        size="md"
        :color="tab === 'listings' ? 'primary' : 'neutral'"
        :variant="tab === 'listings' ? 'solid' : 'ghost'"
        :label="`My Listings (${hostData.listings.length})`"
        class="rounded-full px-4 font-semibold"
        @click="tab = 'listings'"
      />
    </div>

    <!-- BOOKINGS TAB -->
    <template v-if="tab === 'bookings'">
      <div class="space-y-3 rounded-2xl border border-default bg-default p-3.5 sm:p-4">
        <div class="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div class="w-full lg:max-w-md">
            <UInput
              v-model="bookingSearch"
              icon="i-mdi-magnify"
              placeholder="Search by booking code or item title..."
              class="w-full"
            />
          </div>

          <div class="flex items-center gap-2">
            <ClientOnly>
              <UButton
                round
                size="md"
                color="primary"
                variant="outline"
                icon="i-mdi-refresh"
                aria-label="Refresh rentals"
                :loading="status === 'pending'"
                @click="refresh()"
              />
            </ClientOnly>
            <UButton
              size="md"
              color="primary"
              variant="solid"
              icon="i-mdi-plus"
              label="Add Rental Listing"
              to="/store/rentals/listing"
              class="rounded-full px-4 font-semibold"
            />
          </div>
        </div>

        <div class="flex flex-wrap gap-1.5 border-t border-default pt-3">
          <UButton
            v-for="opt in [
              { label: 'All', value: 'all' },
              { label: 'Pending', value: 'pending' },
              { label: 'Confirmed', value: 'confirmed' },
              { label: 'Active', value: 'active' },
              { label: 'Extensions', value: 'extension' },
              { label: 'Returned', value: 'returned' }
            ]"
            :key="opt.value"
            size="sm"
            :color="bookingFilter === opt.value ? 'primary' : 'neutral'"
            :variant="bookingFilter === opt.value ? 'solid' : 'outline'"
            class="rounded-full px-3.5 font-medium"
            @click="bookingFilter = opt.value"
          >
            {{ opt.label }}
          </UButton>
        </div>
      </div>

      <div class="space-y-3">
        <div
          v-if="filteredBookings.length === 0"
          class="rounded-2xl border border-default bg-default px-4 py-16 text-center text-xs text-muted"
        >
          No matching rental bookings found.
        </div>

        <article
          v-for="booking in filteredBookings"
          :key="booking.id"
          class="space-y-3 rounded-2xl border border-default bg-default p-4"
        >
          <div class="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-sm font-bold text-highlighted">
                  {{ (booking.rental_listings as { title?: string } | null)?.title || 'Rental' }}
                </span>
                <UBadge color="primary" variant="outline" size="xs">
                  {{ booking.booking_code }}
                </UBadge>
              </div>

              <p class="text-xs text-muted">
                Pickup:
                <strong class="text-highlighted">{{
                  new Date(booking.start_at).toLocaleString()
                }}</strong>
                → Drop-off:
                <strong class="text-highlighted">{{
                  new Date(booking.end_at).toLocaleString()
                }}</strong>
                • Total:
                <strong class="text-highlighted">
                  {{ usePriceFormatter(Number(booking.total_amount)) }}
                </strong>
              </p>

              <p v-if="booking.renter_notes" class="text-xs text-muted">
                Note: {{ booking.renter_notes }}
              </p>

              <div
                v-if="booking.status === 'active'"
                class="flex items-center gap-1.5 pt-0.5 text-xs font-bold text-primary"
              >
                <UIcon name="i-mdi-timer-sand" class="size-4" />
                <span>{{ formatRemainingTime(booking.end_at) }}</span>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
              <UBadge color="secondary" variant="solid" size="sm" class="uppercase">
                {{ booking.status }}
              </UBadge>
              <UBadge
                :color="booking.payment_status === 'paid' ? 'success' : 'warning'"
                variant="solid"
                size="sm"
                class="uppercase"
              >
                {{ booking.payment_status }}
              </UBadge>
              <UBadge
                v-if="
                  booking.extension_status === 'approved' &&
                  booking.extension_payment_status === 'unpaid'
                "
                color="warning"
                variant="solid"
                size="sm"
                label="EXT. UNPAID"
              />
              <UBadge
                v-else-if="
                  booking.extension_status === 'approved' &&
                  booking.extension_payment_status === 'paid'
                "
                color="success"
                variant="solid"
                size="sm"
                label="EXT. PAID"
              />

              <template v-if="booking.status === 'pending'">
                <UButton
                  size="md"
                  color="success"
                  variant="solid"
                  label="Confirm"
                  class="rounded-full px-3 font-semibold"
                  :loading="updatingBookingId === booking.id"
                  @click="updateBookingStatus(booking.id, 'confirmed')"
                />
                <UButton
                  size="md"
                  color="error"
                  variant="outline"
                  label="Decline"
                  class="rounded-full px-3"
                  :loading="updatingBookingId === booking.id"
                  @click="updateBookingStatus(booking.id, 'cancelled')"
                />
              </template>

              <template
                v-else-if="booking.status === 'confirmed' && booking.payment_status !== 'paid'"
              >
                <span class="px-1 text-xs text-muted">Awaiting payment</span>
                <UButton
                  size="md"
                  color="error"
                  variant="outline"
                  label="Release Slot"
                  class="rounded-full px-3"
                  :loading="updatingBookingId === booking.id"
                  @click="updateBookingStatus(booking.id, 'cancelled')"
                />
              </template>

              <UButton
                v-else-if="booking.status === 'confirmed' && booking.payment_status === 'paid'"
                size="md"
                color="primary"
                variant="solid"
                label="Mark Active"
                class="rounded-full px-3 font-semibold"
                :loading="updatingBookingId === booking.id"
                @click="updateBookingStatus(booking.id, 'active')"
              />

              <template v-else-if="booking.status === 'active'">
                <UButton
                  v-if="isElapsed(booking.end_at)"
                  size="xs"
                  color="secondary"
                  variant="solid"
                  label="Mark Returned"
                  class="rounded-full px-3 font-semibold"
                  :loading="updatingBookingId === booking.id"
                  @click="updateBookingStatus(booking.id, 'returned')"
                />
                <UButton
                  v-else
                  size="nd"
                  color="secondary"
                  variant="outline"
                  label="Early Return"
                  class="rounded-full px-3"
                  :loading="updatingBookingId === booking.id"
                  @click="confirmEarlyReturn(booking.id)"
                />
              </template>
            </div>
          </div>
          <!-- Pending Extension Request Banner -->
          <div
            v-if="booking.extension_status === 'pending' && booking.extension_requested_end_at"
            class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-info/30 bg-info/10 p-3 text-xs"
          >
            <div class="flex flex-wrap items-center gap-2">
              <UBadge color="info" variant="solid" size="sm" label="EXTENSION REQUESTED" />
              <span class="text-default">
                Extend drop-off to
                <strong class="text-highlighted">
                  {{ new Date(booking.extension_requested_end_at).toLocaleString() }}
                </strong>
                (+{{ usePriceFormatter(Number(booking.extension_extra_amount ?? 0)) }})
              </span>
            </div>

            <div class="flex items-center gap-1.5">
              <UButton
                size="md"
                color="success"
                variant="solid"
                label="Approve Extension"
                class="rounded-full px-3 font-semibold"
                :loading="updatingBookingId === booking.id"
                @click="handleExtensionDecision(booking, true)"
              />
              <UButton
                size="md"
                color="error"
                variant="outline"
                label="Decline"
                class="rounded-full px-3"
                :loading="updatingBookingId === booking.id"
                @click="handleExtensionDecision(booking, false)"
              />
            </div>
          </div>

          <!-- Awaiting Extension Payment Banner -->
          <div
            v-else-if="
              booking.extension_status === 'approved' &&
              booking.extension_payment_status === 'unpaid'
            "
            class="flex flex-wrap items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-default"
          >
            <UBadge color="warning" variant="solid" size="sm" label="AWAITING EXTENSION PAYMENT" />
            <span>
              Approved drop-off:
              <strong class="text-highlighted">
                {{
                  booking.extension_requested_end_at
                    ? new Date(booking.extension_requested_end_at).toLocaleString()
                    : ''
                }}
              </strong>
              (+{{ usePriceFormatter(Number(booking.extension_extra_amount ?? 0)) }})
            </span>
          </div>

          <!-- Paid Extension Notice -->
          <div
            v-else-if="
              booking.extension_status === 'approved' && booking.extension_payment_status === 'paid'
            "
            class="flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 p-3 text-xs text-success"
          >
            <UIcon name="i-mdi-check-circle" class="size-4 shrink-0" />
            <span>
              <strong>
                Extension Paid (+{{
                  usePriceFormatter(Number(booking.extension_extra_amount ?? 0))
                }})
              </strong>
              — Drop-off timer updated to
              <strong>{{ new Date(booking.end_at).toLocaleString() }}</strong>
            </span>
          </div>

          <!-- Collapsible Extension History -->
          <UCollapsible
            v-if="getExtensionHistory(booking.extension_history).length > 0"
            class="rounded-xl border border-default"
          >
            <UButton
              block
              color="primary"
              variant="ghost"
              icon="i-mdi-history"
              trailing-icon="i-mdi-chevron-down"
              :label="`Extension History (${getExtensionHistory(booking.extension_history).length})`"
              class="justify-between text-xs font-bold"
            />

            <template #content>
              <div class="space-y-2 border-t border-default p-3 text-xs">
                <div
                  v-for="(entry, idx) in getExtensionHistory(booking.extension_history)"
                  :key="idx"
                  class="space-y-0.5 rounded-lg border border-default bg-muted/30 p-2.5"
                >
                  <div class="flex items-center justify-between font-bold">
                    <span class="text-highlighted">Extension #{{ idx + 1 }}</span>
                    <span class="text-success">
                      +{{ usePriceFormatter(Number(entry.extra_amount)) }}
                    </span>
                  </div>
                  <div class="text-muted">
                    Previous Drop-off:
                    <strong class="text-highlighted">
                      {{ new Date(entry.previous_end_at).toLocaleString() }}
                    </strong>
                  </div>
                  <div class="text-muted">
                    Extended Drop-off:
                    <strong class="text-highlighted">
                      {{ new Date(entry.new_end_at).toLocaleString() }}
                    </strong>
                  </div>
                  <div class="text-muted">
                    Paid on: {{ new Date(entry.paid_at).toLocaleString() }}
                    <span v-if="entry.tx_ref"> • Ref: {{ entry.tx_ref }}</span>
                  </div>
                </div>
              </div>
            </template>
          </UCollapsible>
        </article>
      </div>
    </template>
    <!-- LISTINGS TAB -->
    <template v-else>
      <div class="space-y-3 rounded-2xl border border-default bg-default p-3.5 sm:p-4">
        <div class="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div class="w-full lg:max-w-md">
            <UInput
              v-model="listingSearch"
              icon="i-mdi-magnify"
              placeholder="Search listings by title, city, or state..."
              class="w-full"
            />
          </div>

          <div class="flex items-center gap-2">
            <ClientOnly>
              <UButton
                round
                size="md"
                color="primary"
                variant="outline"
                icon="i-mdi-refresh"
                aria-label="Refresh listings"
                :loading="status === 'pending'"
                @click="refresh()"
              />
            </ClientOnly>
            <UButton
              size="md"
              color="primary"
              variant="solid"
              icon="i-mdi-plus"
              label="Add Rental Listing"
              to="/store/rentals/listing"
              class="rounded-full px-4 font-semibold"
            />
          </div>
        </div>

        <div class="flex flex-wrap gap-1.5 border-t border-default pt-3">
          <UButton
            v-for="cat in [
              { label: 'All', value: 'all' },
              { label: 'Cars', value: 'car' },
              { label: 'Houses & Property', value: 'property' },
              { label: 'Motorcycles', value: 'motorcycle' },
              { label: 'Equipment', value: 'equipment' },
              { label: 'Event Gear', value: 'event_gear' }
            ]"
            :key="cat.value"
            size="sm"
            :color="listingCategoryFilter === cat.value ? 'accent' : 'neutral'"
            :variant="listingCategoryFilter === cat.value ? 'solid' : 'outline'"
            class="rounded-full px-3.5 font-medium"
            @click="listingCategoryFilter = cat.value"
          >
            {{ cat.label }}
          </UButton>
        </div>
      </div>

      <div
        v-if="filteredListings.length === 0"
        class="rounded-2xl border border-default bg-default px-4 py-16 text-center text-xs text-muted"
      >
        No matching rental listings found.
      </div>

      <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <article
          v-for="listing in filteredListings"
          :key="listing.id"
          class="flex flex-col overflow-hidden rounded-2xl border border-default bg-default"
        >
          <div class="relative aspect-16/10 w-full overflow-hidden bg-muted">
            <img
              :src="listing.images?.[0] || '/store/bg-1.jpg'"
              :alt="listing.title"
              class="size-full object-cover"
            />

            <div class="absolute top-3 left-3 flex flex-wrap gap-1.5">
              <UBadge color="accent" variant="solid" size="sm" class="uppercase">
                {{ listing.category.replace('_', ' ') }}
              </UBadge>
              <UBadge :color="listing.is_available ? 'success' : 'error'" variant="solid" size="sm">
                {{ listing.is_available ? 'Available' : 'Paused' }}
              </UBadge>
            </div>
          </div>

          <div class="flex flex-1 flex-col justify-between p-4">
            <div class="space-y-1">
              <div class="text-xs text-muted">
                {{ [listing.city, listing.state].filter(Boolean).join(', ') || 'Cabo Verde' }}
              </div>
              <h3 class="truncate text-base font-bold text-highlighted">{{ listing.title }}</h3>
              <div class="text-sm font-bold text-primary">
                {{ usePriceFormatter(Number(listing.rate_amount)) }} / {{ listing.rate_unit }}
              </div>
            </div>

            <div class="mt-4">
              <USeparator class="mb-3" />
              <div class="flex items-center justify-between">
                <span class="text-xs text-muted">Accepting Bookings</span>
                <USwitch
                  :model-value="Boolean(listing.is_available)"
                  color="success"
                  :disabled="togglingListingId === listing.id"
                  @update:model-value="val => toggleListingAvailability(listing.id, val)"
                />
              </div>
            </div>
          </div>
        </article>
      </div>
    </template>
  </div>
</template>
