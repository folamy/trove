<script setup lang="ts">
definePageMeta({
  layout: 'account',
  middleware: ['auth', 'reset-page-title']
})

const { pageTitle, setPageTitle } = usePageTitle()
const client = useSupabaseClient<Database>()
const user = useSupabaseUser()
const toast = useToast()
const { profile } = storeToRefs(useUserStore())

const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)
const payingId = ref<string | null>(null)
const cancellingId = ref<string | null>(null)

const { pay, closeModal } = useFlutterwave()
const { formatRemainingTime } = useRentalCountdown()

const extendDialog = ref(false)
const extendingBooking = ref<(typeof bookings.value)[number] | null>(null)
const newEndDateTime = ref('')
const submittingExtension = ref(false)

let renterRealtimeChannel: ReturnType<typeof client.channel> | null = null

const {
  data: bookings,
  status,
  refresh
} = await useAsyncData(
  () => `my-rental-bookings-${uid.value ?? 'guest'}`,
  async () => {
    if (!uid.value) {
      return []
    }
    const { data, error } = await client
      .from('rental_bookings')
      .select('*, rental_listings(title, slug, images, category, city, state, rate_unit)')
      .eq('renter_id', uid.value)
      .order('created_at', { ascending: false })

    if (error) {
      return []
    }
    return data ?? []
  },
  { default: () => [], watch: [uid] }
)

async function handleCancelBooking(bookingId: string) {
  cancellingId.value = bookingId
  try {
    const { error } = await client
      .from('rental_bookings')
      .update({
        status: 'cancelled',
        updated_at: new Date().toISOString()
      })
      .eq('id', bookingId)

    if (error) {
      throw error
    }

    toast.add({
      title: 'Booking cancelled and dates released',
      color: 'info',
      icon: 'i-mdi-calendar-remove'
    })
    await refresh()
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not cancel booking'
    toast.add({
      title: msg,
      color: 'error',
      icon: 'i-mdi-alert-circle-outline'
    })
  } finally {
    cancellingId.value = null
  }
}

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(iso))
}

async function handlePayBooking(booking: (typeof bookings.value)[number], isExtension = false) {
  const email = user.value?.email || profile.value?.email
  if (!email) {
    return
  }

  const amountToPay = isExtension
    ? Number(booking.extension_extra_amount ?? 0)
    : Number(booking.total_amount)

  if (amountToPay <= 0) {
    return
  }

  payingId.value = booking.id
  const txRef = `${booking.booking_code}${isExtension ? '-EXT' : ''}-${Date.now()}`

  try {
    await pay({
      tx_ref: txRef,
      amount: amountToPay,
      currency: 'NGN',
      customerEmail: email,
      customerPhone: (profile.value?.phone_number as string) || '',
      customerName:
        (profile.value?.full_name as string)?.trim() ||
        email.split('@')[0]?.replace(/[^a-zA-Z0-9 .'-]/g, '') ||
        'Trove Renter',
      meta: {
        booking_id: booking.id,
        booking_code: booking.booking_code,
        is_extension: isExtension ? 'true' : 'false',
        title: isExtension ? 'Trove Rental Extension' : 'Trove Rentals',
        description: `${isExtension ? 'Extension for' : 'Rental Booking'} ${booking.booking_code}`
      },
      onSuccess: async response => {
        try {
          await $fetch('/api/rentals/verify-payment', {
            method: 'POST',
            body: {
              bookingId: booking.id,
              transactionId: String(response.transaction_id),
              txRef,
              isExtension
            }
          })

          closeModal()
          toast.add({
            title: isExtension ? 'Extension paid & drop-off updated!' : 'Rental payment confirmed!',
            color: 'success',
            icon: 'i-mdi-check-circle-outline'
          })
          await refresh()
        } catch (error) {
          const msg = error instanceof Error ? error.message : 'Could not verify payment'
          toast.add({
            title: msg,
            color: 'error',
            icon: 'i-mdi-alert-circle-outline'
          })
        } finally {
          payingId.value = null
        }
      },
      onClose: () => {
        payingId.value = null
      }
    })
  } catch (error) {
    payingId.value = null
    const msg = error instanceof Error ? error.message : 'Could not start payment'
    toast.add({
      title: msg,
      color: 'error',
      icon: 'i-mdi-alert-circle-outline'
    })
  }
}
function openExtendDialog(booking: (typeof bookings.value)[number]) {
  extendingBooking.value = booking
  const currentEnd = new Date(booking.end_at)
  const plusTwoHours = new Date(currentEnd.getTime() + 2 * 60 * 60 * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  newEndDateTime.value = `${plusTwoHours.getFullYear()}-${pad(plusTwoHours.getMonth() + 1)}-${pad(plusTwoHours.getDate())}T${pad(plusTwoHours.getHours())}:${pad(plusTwoHours.getMinutes())}`
  extendDialog.value = true
}

const extensionExtraCost = computed(() => {
  if (!extendingBooking.value || !newEndDateTime.value) {
    return 0
  }
  const oldEnd = new Date(extendingBooking.value.end_at).getTime()
  const newEnd = new Date(newEndDateTime.value.replace(' ', 'T')).getTime()
  if (Number.isNaN(newEnd) || newEnd <= oldEnd) {
    return 0
  }

  const extraHours = (newEnd - oldEnd) / (1000 * 60 * 60)
  const unitRate = Number(extendingBooking.value.unit_rate ?? 0)
  const rateUnit = (extendingBooking.value.rental_listings as { rate_unit?: string } | null)
    ?.rate_unit
  const divisor =
    rateUnit === 'hour' ? 1 : rateUnit === 'week' ? 168 : rateUnit === 'month' ? 720 : 24
  return Math.round((extraHours / divisor) * unitRate)
})

const statusFilter = ref('all')
const searchQuery = ref('')

const tripMetrics = computed(() => {
  const all = bookings.value
  return {
    total: all.length,
    pending: all.filter(b => b.status === 'pending').length,
    readyToPay: all.filter(b => b.status === 'confirmed' && b.payment_status === 'unpaid').length,
    active: all.filter(b => b.status === 'active').length
  }
})

const statusOptions = computed(() => {
  const all = bookings.value
  return [
    { label: 'All', value: 'all', count: all.length },
    { label: 'Pending', value: 'pending', count: all.filter(b => b.status === 'pending').length },
    {
      label: 'Confirmed',
      value: 'confirmed',
      count: all.filter(b => b.status === 'confirmed').length
    },
    { label: 'Active', value: 'active', count: all.filter(b => b.status === 'active').length },
    {
      label: 'Returned',
      value: 'returned',
      count: all.filter(b => b.status === 'returned').length
    },
    {
      label: 'Cancelled',
      value: 'cancelled',
      count: all.filter(b => b.status === 'cancelled').length
    }
  ]
})

const filteredBookings = computed(() => {
  const term = searchQuery.value.trim().toLowerCase()

  return bookings.value.filter(booking => {
    const matchesStatus = statusFilter.value === 'all' || booking.status === statusFilter.value
    if (!matchesStatus) {
      return false
    }
    if (!term) {
      return true
    }

    const title = (
      (booking.rental_listings as { title?: string } | null)?.title ?? ''
    ).toLowerCase()
    const code = (booking.booking_code ?? '').toLowerCase()
    return title.includes(term) || code.includes(term)
  })
})

function resetFilters() {
  searchQuery.value = ''
  statusFilter.value = 'all'
}

async function submitExtensionRequest() {
  if (!extendingBooking.value || !newEndDateTime.value) {
    return
  }
  const parsedEnd = new Date(newEndDateTime.value.replace(' ', 'T'))
  if (Number.isNaN(parsedEnd.getTime())) {
    return
  }

  submittingExtension.value = true
  try {
    const { error } = await client.rpc('request_rental_extension', {
      p_booking_id: extendingBooking.value.id,
      p_new_end_at: parsedEnd.toISOString(),
      p_extra_amount: extensionExtraCost.value
    })
    if (error) {
      throw error
    }

    toast.add({
      title: 'Extension request sent to host!',
      color: 'success',
      icon: 'i-mdi-clock-check-outline'
    })
    extendDialog.value = false
    await refresh()
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to request extension'
    toast.add({
      title: msg,
      color: 'error',
      icon: 'i-mdi-alert-circle-outline'
    })
  } finally {
    submittingExtension.value = false
  }
}

function teardownRenterRealtime() {
  if (renterRealtimeChannel) {
    client.removeChannel(renterRealtimeChannel)
    renterRealtimeChannel = null
  }
}

watch(
  uid,
  id => {
    teardownRenterRealtime()
    if (!id || !import.meta.client) {
      return
    }

    renterRealtimeChannel = client
      .channel(`renter-bookings-${id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'rental_bookings',
          filter: `renter_id=eq.${id}`
        },
        payload => {
          const nextRow = payload.new as Record<string, unknown>
          const prevRow = payload.old as Record<string, unknown>
          const code = String(nextRow.booking_code ?? '')

          if (nextRow.status !== prevRow.status) {
            if (nextRow.status === 'confirmed') {
              toast.add({
                title: `Booking ${code} confirmed by host!`,
                description: 'You can now complete payment.',
                icon: 'i-mdi-check-circle',
                color: 'success'
              })
            } else if (nextRow.status === 'active') {
              toast.add({
                title: `Rental ${code} is now active!`,
                description: 'Your countdown timer has started.',
                icon: 'i-mdi-key-variant',
                color: 'primary'
              })
            } else if (nextRow.status === 'returned') {
              toast.add({
                title: `Rental ${code} marked as returned. Thank you!`,
                icon: 'i-mdi-check-all',
                color: 'secondary'
              })
            } else if (nextRow.status === 'cancelled') {
              toast.add({
                title: `Booking ${code} was declined or cancelled by the host.`,
                icon: 'i-mdi-close-circle',
                color: 'error'
              })
            }
          }

          if (nextRow.extension_status !== prevRow.extension_status) {
            if (
              nextRow.extension_status === 'approved' &&
              nextRow.extension_payment_status === 'unpaid'
            ) {
              toast.add({
                title: `Extension approved for ${code}!`,
                description: 'Please pay the extension fee to update your timer.',
                icon: 'i-mdi-clock-check-outline',
                color: 'success'
              })
            } else if (nextRow.extension_status === 'rejected') {
              toast.add({
                title: `Extension request for ${code} was declined by the host.`,
                icon: 'i-mdi-clock-remove-outline',
                color: 'warning'
              })
            }
          }

          refresh()
        }
      )
      .subscribe()
  },
  { immediate: true }
)

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'My Rental Bookings',
    caption: 'Track host confirmations and complete on-platform rental payments'
  })
})

onBeforeUnmount(() => {
  teardownRenterRealtime()
})
</script>
<template>
  <div class="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
    <!-- 4 Interactive Trip Stage KPI Cards -->
    <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-2xs transition hover:border-accent/60"
        @click="statusFilter = 'all'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>All Trips</span>
          <UIcon name="i-mdi-car-key" class="size-4 text-accent" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-highlighted sm:text-2xl">
          {{ tripMetrics.total }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-2xs transition hover:border-warning/60"
        @click="statusFilter = statusFilter === 'pending' ? 'all' : 'pending'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Pending Host</span>
          <UIcon name="i-mdi-clock-outline" class="size-4 text-warning" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-warning sm:text-2xl">
          {{ tripMetrics.pending }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-2xs transition hover:border-success/60"
        @click="statusFilter = statusFilter === 'confirmed' ? 'all' : 'confirmed'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Confirmed</span>
          <UIcon name="i-mdi-credit-card-check-outline" class="size-4 text-success" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-success sm:text-2xl">
          {{ tripMetrics.readyToPay }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-2xs transition hover:border-primary/60"
        @click="statusFilter = statusFilter === 'active' ? 'all' : 'active'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>In Use</span>
          <UIcon name="i-mdi-key-variant" class="size-4 text-primary" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-primary sm:text-2xl">
          {{ tripMetrics.active }}
        </div>
      </button>
    </div>

    <!-- Status & Search Filter Bar -->
    <div class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-2xs">
      <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div class="flex-1">
          <UInput
            v-model="searchQuery"
            size="lg"
            icon="i-mdi-magnify"
            placeholder="Search by booking code or item title..."
            class="w-full"
          >
            <template v-if="searchQuery" #trailing>
              <UButton
                round
                size="sm"
                color="neutral"
                variant="ghost"
                icon="i-mdi-close"
                @click="searchQuery = ''"
              />
            </template>
          </UInput>
        </div>

        <div class="flex items-center justify-between gap-2 sm:justify-end">
          <ClientOnly>
            <UButton
              size="md"
              color="accent"
              variant="outline"
              icon="i-mdi-refresh"
              aria-label="Refresh bookings"
              class="min-h-10 min-w-10 justify-center rounded-xl"
              :loading="status === 'pending'"
              @click="refresh()"
            />
          </ClientOnly>

          <UButton
            size="md"
            color="accent"
            variant="solid"
            icon="i-mdi-compass-outline"
            label="Browse Rentals"
            to="/rentals"
            class="min-h-10 rounded-full px-5 font-extrabold"
          />
        </div>
      </div>

      <!-- Horizontal Swipeable Stage Filter Pills -->
      <div
        class="no-scrollbar flex items-center gap-2 overflow-x-auto border-t border-default pt-3 [scrollbar-width:none]"
      >
        <UButton
          v-for="opt in statusOptions"
          :key="opt.value"
          size="md"
          :color="statusFilter === opt.value ? 'accent' : 'neutral'"
          :variant="statusFilter === opt.value ? 'solid' : 'outline'"
          class="min-h-10 shrink-0 rounded-full px-4 font-bold"
          @click="statusFilter = opt.value"
        >
          {{ opt.label }} ({{ opt.count }})
        </UButton>
      </div>
    </div>

    <!-- Filtered Empty State -->
    <div
      v-if="status !== 'pending' && bookings.length > 0 && filteredBookings.length === 0"
      class="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-default bg-default px-4 py-14 text-center shadow-2xs"
    >
      <UIcon name="i-mdi-filter-off-outline" class="size-11 text-muted" />
      <h3 class="text-base font-extrabold text-highlighted">No matching bookings found</h3>
      <UButton
        size="md"
        color="accent"
        variant="soft"
        label="Reset filters"
        class="min-h-10 rounded-full px-5 font-bold"
        @click="resetFilters"
      />
    </div>

    <!-- Empty State -->
    <div
      v-if="status !== 'pending' && bookings.length === 0"
      class="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-2xs"
    >
      <span class="grid size-14 place-items-center rounded-2xl bg-accent/10 text-accent">
        <UIcon name="i-mdi-calendar-blank-outline" class="size-8" />
      </span>
      <h3 class="text-base font-extrabold text-highlighted">No rental bookings yet</h3>
      <p class="max-w-xs text-xs text-muted">
        Explore verified vehicles, stays, and equipment to book your first trip.
      </p>
      <UButton
        size="lg"
        color="accent"
        variant="solid"
        label="Explore Rentals"
        to="/rentals"
        class="mt-2 min-h-11 rounded-full px-6 font-extrabold"
      />
    </div>
    <!-- Bookings List -->
    <div class="space-y-3.5">
      <article
        v-for="booking in filteredBookings"
        :key="booking.id"
        class="space-y-3.5 rounded-3xl border border-default bg-default p-4 shadow-2xs transition hover:border-accent/40 sm:p-5"
      >
        <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div class="flex min-w-0 items-start gap-3.5">
            <img
              :src="
                (booking.rental_listings as { images?: string[] | null } | null)?.images?.[0] ||
                '/store/bg-1.jpg'
              "
              :alt="(booking.rental_listings as { title?: string } | null)?.title || 'Rental Item'"
              class="size-16 shrink-0 rounded-2xl border border-default object-cover sm:size-18"
            />

            <div class="min-w-0 space-y-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <NuxtLink
                  v-if="(booking.rental_listings as { slug?: string } | null)?.slug"
                  :to="`/rentals/${(booking.rental_listings as { slug: string }).slug}`"
                  class="truncate text-base font-extrabold text-highlighted hover:text-accent"
                >
                  {{
                    (booking.rental_listings as { title?: string } | null)?.title || 'Rental Item'
                  }}
                </NuxtLink>
                <span v-else class="truncate text-base font-extrabold text-highlighted">
                  {{
                    (booking.rental_listings as { title?: string } | null)?.title || 'Rental Item'
                  }}
                </span>

                <UBadge color="primary" variant="outline" size="xs" class="font-mono font-bold">
                  {{ booking.booking_code }}
                </UBadge>
                <UBadge color="secondary" variant="solid" size="xs" class="font-bold uppercase">
                  {{ booking.status }}
                </UBadge>
                <UBadge
                  :color="booking.payment_status === 'paid' ? 'success' : 'warning'"
                  variant="solid"
                  size="xs"
                  class="font-bold uppercase"
                >
                  {{ booking.payment_status }}
                </UBadge>
              </div>

              <p class="text-xs text-muted">
                Pickup:
                <strong class="text-highlighted">{{ formatDateTime(booking.start_at) }}</strong>
                → Drop-off:
                <strong class="text-highlighted">{{ formatDateTime(booking.end_at) }}</strong>
              </p>

              <p class="text-sm font-extrabold text-primary">
                Total: {{ usePriceFormatter(Number(booking.total_amount)) }}
                <span
                  v-if="Number(booking.deposit_amount) > 0"
                  class="text-xs font-normal text-muted"
                >
                  (Includes {{ usePriceFormatter(Number(booking.deposit_amount)) }} refundable
                  deposit)
                </span>
              </p>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-end gap-2">
            <span
              v-if="booking.status === 'pending'"
              class="rounded-full bg-warning/10 px-3 py-1.5 text-xs font-bold text-warning"
            >
              Awaiting host confirmation
            </span>

            <UButton
              v-else-if="booking.status === 'confirmed' && booking.payment_status === 'unpaid'"
              size="md"
              color="success"
              variant="solid"
              icon="i-mdi-credit-card-check-outline"
              label="Pay Now"
              class="min-h-11 rounded-full px-5 font-extrabold"
              :loading="payingId === booking.id"
              @click="handlePayBooking(booking)"
            />

            <UButton
              v-if="
                booking.extension_status === 'approved' &&
                booking.extension_payment_status === 'unpaid'
              "
              size="md"
              color="success"
              variant="solid"
              icon="i-mdi-clock-check-outline"
              :label="`Pay Extension (${usePriceFormatter(Number(booking.extension_extra_amount ?? 0))})`"
              class="min-h-11 rounded-full px-5 font-extrabold"
              :loading="payingId === booking.id"
              @click="handlePayBooking(booking, true)"
            />

            <UButton
              v-if="
                (booking.status === 'pending' || booking.status === 'confirmed') &&
                booking.payment_status === 'unpaid'
              "
              size="md"
              color="error"
              variant="outline"
              label="Cancel Request"
              class="min-h-10 rounded-full px-4 font-bold"
              :loading="cancellingId === booking.id"
              @click="handleCancelBooking(booking.id)"
            />

            <UBadge
              v-if="booking.status === 'active'"
              color="primary"
              variant="solid"
              size="md"
              icon="i-mdi-key-variant"
              label="In Use (Active)"
              class="rounded-full font-bold"
            />

            <UBadge
              v-else-if="booking.status === 'returned'"
              color="secondary"
              variant="solid"
              size="md"
              icon="i-mdi-check-all"
              label="Returned"
              class="rounded-full font-bold"
            />

            <UBadge
              v-else-if="booking.status === 'confirmed' && booking.payment_status === 'paid'"
              color="success"
              variant="solid"
              size="md"
              icon="i-mdi-check-circle"
              label="Paid & Ready"
              class="rounded-full font-bold"
            />

            <UButton
              v-if="
                booking.status === 'active' &&
                booking.extension_status !== 'pending' &&
                booking.extension_payment_status !== 'unpaid'
              "
              size="md"
              color="primary"
              variant="outline"
              icon="i-mdi-clock-plus-outline"
              label="Extend Time"
              class="min-h-10 rounded-full px-4 font-bold"
              @click="openExtendDialog(booking)"
            />

            <UBadge
              v-else-if="booking.extension_status === 'pending'"
              color="info"
              variant="subtle"
              size="md"
              label="Extension Pending Host Approval"
              class="rounded-full font-bold"
            />
          </div>
        </div>
        <!-- Active Countdown Timer -->
        <div
          v-if="booking.status === 'active'"
          class="flex items-center gap-2 rounded-2xl border border-accent/25 bg-accent/8 px-3.5 py-2.5 text-xs font-extrabold text-accent"
        >
          <UIcon name="i-mdi-timer-sand" class="size-4.5 shrink-0" />
          <span>Rental in progress • {{ formatRemainingTime(booking.end_at) }}</span>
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
            class="min-h-10 justify-between text-xs font-extrabold"
          />

          <template #content>
            <div class="space-y-2 border-t border-default p-3.5 text-xs">
              <div
                v-for="(entry, idx) in getExtensionHistory(booking.extension_history)"
                :key="idx"
                class="space-y-0.5 rounded-xl border border-default bg-muted/30 p-3"
              >
                <div class="flex items-center justify-between font-extrabold">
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

    <!-- Extension Request Modal -->
    <UModal v-model:open="extendDialog" title="Extend Rental Period">
      <template #body>
        <div class="space-y-4">
          <p v-if="extendingBooking" class="text-xs text-muted">
            Current drop-off:
            <strong class="text-highlighted">{{ formatDateTime(extendingBooking.end_at) }}</strong>
          </p>

          <UFormField label="New Drop-off Date & Time">
            <UInput v-model="newEndDateTime" size="xl" type="datetime-local" class="w-full" />
          </UFormField>

          <div
            class="flex items-center justify-between rounded-2xl border border-default bg-muted/40 p-3.5 text-sm"
          >
            <span class="text-muted">Estimated Extension Fee</span>
            <span class="font-extrabold text-primary">
              {{ usePriceFormatter(extensionExtraCost) }}
            </span>
          </div>

          <div class="grid grid-cols-2 gap-2.5 pt-1 sm:flex sm:justify-end">
            <UButton
              size="lg"
              color="neutral"
              variant="outline"
              label="Cancel"
              class="min-h-11 justify-center rounded-2xl px-5 font-bold"
              @click="extendDialog = false"
            />
            <UButton
              size="lg"
              color="primary"
              variant="solid"
              label="Request Extension"
              class="min-h-11 justify-center rounded-2xl px-6 font-extrabold"
              :disabled="extensionExtraCost <= 0"
              :loading="submittingExtension"
              @click="submitExtensionRequest"
            />
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
