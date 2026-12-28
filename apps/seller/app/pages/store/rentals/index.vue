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

function formatBookingDate(iso: string): string {
  return new Intl.DateTimeFormat('en-NG', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(iso))
}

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
    <!-- Dark Fleet & Property Command Banner -->
    <section
      class="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7"
    >
      <div class="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        <div class="space-y-1.5">
          <UBadge
            color="accent"
            variant="subtle"
            size="sm"
            icon="i-mdi-car-key"
            label="FLEET & PROPERTY STUDIO"
            class="font-extrabold"
          />
          <div class="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            {{ usePriceFormatter(kpis.paidRevenue) }}
          </div>
          <p class="text-xs text-slate-300 sm:text-sm">
            Total settled rental earnings •
            <strong class="text-white">{{ kpis.availableListings }}</strong> of
            <strong class="text-white">{{ hostData.listings.length }}</strong> listings active
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <ClientOnly>
            <UButton
              size="lg"
              color="neutral"
              variant="ghost"
              icon="i-mdi-refresh"
              aria-label="Refresh rentals"
              class="min-h-11 min-w-11 justify-center rounded-2xl border border-white/25 bg-white/10 text-white hover:bg-white/20"
              :loading="status === 'pending'"
              @click="refresh()"
            />
          </ClientOnly>
          <UButton
            size="lg"
            color="accent"
            variant="solid"
            icon="i-mdi-plus"
            label="Add Rental Listing"
            to="/store/rentals/listing"
            class="min-h-11 flex-1 justify-center rounded-2xl px-5 font-extrabold sm:flex-initial"
          />
        </div>
      </div>

      <!-- 4 Interactive KPI Tiles -->
      <div class="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3.5">
        <button
          type="button"
          class="rounded-2xl border border-white/15 bg-white/5 p-3.5 text-left transition hover:bg-white/10 sm:p-4"
          @click="
            () => {
              tab = 'bookings'
              bookingFilter = 'all'
            }
          "
        >
          <div class="text-[11px] font-semibold text-emerald-300 sm:text-xs">Paid Revenue</div>
          <div class="mt-1 truncate text-lg font-extrabold text-emerald-400 sm:text-xl">
            {{ usePriceFormatter(kpis.paidRevenue) }}
          </div>
        </button>

        <button
          type="button"
          class="rounded-2xl border border-white/15 bg-white/5 p-3.5 text-left transition hover:bg-white/10 sm:p-4"
          @click="
            () => {
              tab = 'bookings'
              bookingFilter = 'active'
            }
          "
        >
          <div class="text-[11px] font-semibold text-sky-300 sm:text-xs">Active Rentals</div>
          <div class="mt-1 text-xl font-extrabold text-sky-400 sm:text-2xl">
            {{ kpis.activeCount }}
          </div>
        </button>

        <button
          type="button"
          class="rounded-2xl border border-white/15 bg-white/5 p-3.5 text-left transition hover:bg-white/10 sm:p-4"
          @click="
            () => {
              tab = 'bookings'
              bookingFilter = 'pending'
            }
          "
        >
          <div class="text-[11px] font-semibold text-amber-300 sm:text-xs">Pending Actions</div>
          <div class="mt-1 text-xl font-extrabold text-amber-400 sm:text-2xl">
            {{ kpis.pendingCount }}
          </div>
        </button>

        <button
          type="button"
          class="rounded-2xl border border-white/15 bg-white/5 p-3.5 text-left transition hover:bg-white/10 sm:p-4"
          @click="tab = 'listings'"
        >
          <div class="text-[11px] font-semibold text-slate-300 sm:text-xs">Available Fleet</div>
          <div class="mt-1 text-xl font-extrabold text-white sm:text-2xl">
            {{ kpis.availableListings }} / {{ hostData.listings.length }}
          </div>
        </button>
      </div>
    </section>

    <!-- Large Thumb-Friendly Tab Switcher -->
    <div class="grid grid-cols-2 gap-2 sm:flex sm:w-fit">
      <UButton
        size="lg"
        :color="tab === 'bookings' ? 'primary' : 'neutral'"
        :variant="tab === 'bookings' ? 'solid' : 'outline'"
        icon="i-mdi-calendar-clock-outline"
        :label="`Bookings (${hostData.bookings.length})`"
        class="min-h-11 justify-center rounded-2xl px-5 font-extrabold"
        @click="tab = 'bookings'"
      />
      <UButton
        size="lg"
        :color="tab === 'listings' ? 'primary' : 'neutral'"
        :variant="tab === 'listings' ? 'solid' : 'outline'"
        icon="i-mdi-car-multiple"
        :label="`My Listings (${hostData.listings.length})`"
        class="min-h-11 justify-center rounded-2xl px-5 font-extrabold"
        @click="tab = 'listings'"
      />
    </div>
    <!-- BOOKINGS TAB -->
    <template v-if="tab === 'bookings'">
      <div
        class="flex flex-col justify-between gap-3 rounded-3xl border border-default bg-default p-4 shadow-xs lg:flex-row lg:items-center"
      >
        <div class="flex flex-wrap gap-2">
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
            size="md"
            :color="bookingFilter === opt.value ? 'primary' : 'neutral'"
            :variant="bookingFilter === opt.value ? 'solid' : 'outline'"
            :label="opt.label"
            class="min-h-10 rounded-full px-4 font-bold"
            @click="bookingFilter = opt.value"
          />
        </div>

        <UInput
          v-model="bookingSearch"
          size="md"
          icon="i-mdi-magnify"
          placeholder="Search booking code or title..."
          class="w-full lg:w-72"
        >
          <template v-if="bookingSearch" #trailing>
            <UButton
              round
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-mdi-close"
              aria-label="Clear search"
              @click="bookingSearch = ''"
            />
          </template>
        </UInput>
      </div>

      <div class="space-y-4">
        <div
          v-if="filteredBookings.length === 0"
          class="flex flex-col items-center justify-center gap-2 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-xs"
        >
          <UIcon name="i-mdi-calendar-blank-outline" class="size-11 text-muted" />
          <div class="text-base font-extrabold text-highlighted">No matching rental bookings</div>
          <p class="text-xs text-muted">
            New booking requests and active trips will appear here automatically.
          </p>
        </div>

        <article
          v-for="booking in filteredBookings"
          :key="booking.id"
          class="space-y-3.5 rounded-3xl border border-default bg-default p-4 shadow-xs transition hover:border-primary/40 sm:p-5"
        >
          <div class="flex flex-col justify-between gap-3.5 lg:flex-row lg:items-center">
            <div class="space-y-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-base font-extrabold text-highlighted">
                  {{ (booking.rental_listings as { title?: string } | null)?.title || 'Rental' }}
                </span>
                <UBadge color="primary" variant="subtle" size="sm" class="font-mono font-bold">
                  {{ booking.booking_code }}
                </UBadge>
              </div>

              <p class="text-xs leading-relaxed text-muted">
                Pickup:
                <strong class="text-highlighted">
                  {{ formatBookingDate(booking.start_at) }}
                </strong>
                → Drop-off:
                <strong class="text-highlighted">{{ formatBookingDate(booking.end_at) }}</strong>
                • Total:
                <strong class="text-primary">
                  {{ usePriceFormatter(Number(booking.total_amount)) }}
                </strong>
              </p>

              <p v-if="booking.renter_notes" class="text-xs text-muted">
                Note: {{ booking.renter_notes }}
              </p>

              <div
                v-if="booking.status === 'active'"
                class="inline-flex items-center gap-1.5 rounded-xl bg-primary/10 px-3 py-1 text-xs font-extrabold text-primary"
              >
                <UIcon name="i-mdi-timer-sand" class="size-4" />
                <span>{{ formatRemainingTime(booking.end_at) }}</span>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <UBadge color="secondary" variant="solid" size="sm" class="font-bold uppercase">
                {{ booking.status }}
              </UBadge>
              <UBadge
                :color="booking.payment_status === 'paid' ? 'success' : 'warning'"
                variant="solid"
                size="sm"
                class="font-bold uppercase"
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
                  icon="i-mdi-check"
                  label="Confirm"
                  class="min-h-10 rounded-full px-4 font-bold"
                  :loading="updatingBookingId === booking.id"
                  @click="updateBookingStatus(booking.id, 'confirmed')"
                />
                <UButton
                  size="md"
                  color="error"
                  variant="outline"
                  label="Decline"
                  class="min-h-10 rounded-full px-4 font-bold"
                  :loading="updatingBookingId === booking.id"
                  @click="updateBookingStatus(booking.id, 'cancelled')"
                />
              </template>

              <template
                v-else-if="booking.status === 'confirmed' && booking.payment_status !== 'paid'"
              >
                <span class="px-1 text-xs font-semibold text-muted">Awaiting payment</span>
                <UButton
                  size="md"
                  color="error"
                  variant="outline"
                  label="Release Slot"
                  class="min-h-10 rounded-full px-4 font-bold"
                  :loading="updatingBookingId === booking.id"
                  @click="updateBookingStatus(booking.id, 'cancelled')"
                />
              </template>

              <UButton
                v-else-if="booking.status === 'confirmed' && booking.payment_status === 'paid'"
                size="md"
                color="primary"
                variant="solid"
                icon="i-mdi-key-variant"
                label="Mark Active"
                class="min-h-10 rounded-full px-4 font-bold"
                :loading="updatingBookingId === booking.id"
                @click="updateBookingStatus(booking.id, 'active')"
              />

              <template v-else-if="booking.status === 'active'">
                <UButton
                  v-if="isElapsed(booking.end_at)"
                  size="md"
                  color="secondary"
                  variant="solid"
                  icon="i-mdi-check-circle-outline"
                  label="Mark Returned"
                  class="min-h-10 rounded-full px-4 font-bold"
                  :loading="updatingBookingId === booking.id"
                  @click="updateBookingStatus(booking.id, 'returned')"
                />
                <UButton
                  v-else
                  size="md"
                  color="secondary"
                  variant="outline"
                  label="Early Return"
                  class="min-h-10 rounded-full px-4 font-bold"
                  :loading="updatingBookingId === booking.id"
                  @click="confirmEarlyReturn(booking.id)"
                />
              </template>
            </div>
          </div>
          <!-- Pending Extension Request Banner -->
          <div
            v-if="booking.extension_status === 'pending' && booking.extension_requested_end_at"
            class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-info/30 bg-info/10 p-3.5 text-xs"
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

            <div class="flex items-center gap-2">
              <UButton
                size="md"
                color="success"
                variant="solid"
                label="Approve"
                class="min-h-10 rounded-full px-4 font-bold"
                :loading="updatingBookingId === booking.id"
                @click="handleExtensionDecision(booking, true)"
              />
              <UButton
                size="md"
                color="error"
                variant="outline"
                label="Decline"
                class="min-h-10 rounded-full px-4 font-bold"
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
            class="flex flex-wrap items-center gap-2 rounded-2xl border border-warning/30 bg-warning/10 p-3.5 text-xs text-default"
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
            class="flex items-center gap-2 rounded-2xl border border-success/30 bg-success/10 p-3.5 text-xs text-success"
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
            class="rounded-2xl border border-default"
          >
            <UButton
              block
              size="md"
              color="primary"
              variant="ghost"
              icon="i-mdi-history"
              trailing-icon="i-mdi-chevron-down"
              :label="`Extension History (${getExtensionHistory(booking.extension_history).length})`"
              class="min-h-10 justify-between text-xs font-bold"
            />

            <template #content>
              <div class="space-y-2 border-t border-default p-3 text-xs">
                <div
                  v-for="(entry, idx) in getExtensionHistory(booking.extension_history)"
                  :key="idx"
                  class="space-y-0.5 rounded-xl border border-default bg-elevated/40 p-3"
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
      <div
        class="flex flex-col justify-between gap-3 rounded-3xl border border-default bg-default p-4 shadow-xs lg:flex-row lg:items-center"
      >
        <div class="flex flex-wrap gap-2">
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
            size="md"
            :color="listingCategoryFilter === cat.value ? 'accent' : 'neutral'"
            :variant="listingCategoryFilter === cat.value ? 'solid' : 'outline'"
            :label="cat.label"
            class="min-h-10 rounded-full px-4 font-bold"
            @click="listingCategoryFilter = cat.value"
          />
        </div>

        <UInput
          v-model="listingSearch"
          size="md"
          icon="i-mdi-magnify"
          placeholder="Search title, city, or state..."
          class="w-full lg:w-72"
        >
          <template v-if="listingSearch" #trailing>
            <UButton
              round
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-mdi-close"
              aria-label="Clear search"
              @click="listingSearch = ''"
            />
          </template>
        </UInput>
      </div>

      <div
        v-if="filteredListings.length === 0"
        class="flex flex-col items-center justify-center gap-2 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-xs"
      >
        <UIcon name="i-mdi-car-off" class="size-11 text-muted" />
        <div class="text-base font-extrabold text-highlighted">No matching rental listings</div>
        <p class="text-xs text-muted">
          Add a car, property, motorcycle, or equipment item to start accepting bookings.
        </p>
      </div>

      <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <article
          v-for="listing in filteredListings"
          :key="listing.id"
          class="flex flex-col overflow-hidden rounded-3xl border border-default bg-default shadow-xs transition hover:border-accent/50 hover:shadow-md"
        >
          <div class="relative aspect-16/10 w-full overflow-hidden bg-muted">
            <img
              :src="listing.images?.[0] || '/store/bg-1.jpg'"
              :alt="listing.title"
              class="size-full object-cover"
            />

            <div class="absolute top-3 left-3 flex flex-wrap gap-1.5">
              <UBadge color="accent" variant="solid" size="sm" class="font-extrabold uppercase">
                {{ listing.category.replace('_', ' ') }}
              </UBadge>
              <UBadge
                :color="listing.is_available ? 'success' : 'error'"
                variant="solid"
                size="sm"
                class="font-bold"
              >
                {{ listing.is_available ? 'Available' : 'Paused' }}
              </UBadge>
            </div>
          </div>

          <div class="flex flex-1 flex-col justify-between p-4 sm:p-5">
            <div class="space-y-1">
              <div class="text-xs text-muted">
                {{ [listing.city, listing.state].filter(Boolean).join(', ') || 'Nigeria' }}
              </div>
              <h3 class="truncate text-base font-extrabold text-highlighted">
                {{ listing.title }}
              </h3>
              <div class="text-base font-extrabold text-primary">
                {{ usePriceFormatter(Number(listing.rate_amount)) }}
                <span class="text-xs font-normal text-muted">/ {{ listing.rate_unit }}</span>
              </div>
            </div>

            <div class="mt-4">
              <USeparator class="mb-3" />
              <div class="flex min-h-10 items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <USwitch
                    :model-value="Boolean(listing.is_available)"
                    color="success"
                    :disabled="togglingListingId === listing.id"
                    @update:model-value="val => toggleListingAvailability(listing.id, val)"
                  />
                  <span class="text-xs font-bold text-highlighted">
                    {{ listing.is_available ? 'Active' : 'Paused' }}
                  </span>
                </div>

                <UButton
                  :to="`/store/rentals/listing?id=${listing.id}`"
                  size="sm"
                  color="accent"
                  variant="soft"
                  icon="i-mdi-pencil-outline"
                  label="Edit"
                  class="min-h-9 rounded-full px-3.5 font-bold"
                />
              </div>
            </div>
          </div>
        </article>
      </div>
    </template>
  </div>
</template>
