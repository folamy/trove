<script setup lang="ts">
interface RentalRow {
  id: string
  booking_code: string
  seller_id: string
  total_amount: number
  status: string
  payment_status: string
  rental_listings?: { title?: string | null } | null
  sellers?: { business_name?: string | null } | null
  profiles?: { full_name?: string | null; email?: string | null } | null
}

const emit = defineEmits<{
  'inspect-seller': [sellerId: string]
  mutated: []
}>()

const { openSellerInspector } = useSellerInspector()
const formatPrice = (price: number) => usePriceFormatter(price)
const requestHeaders = useRequestHeaders(['cookie'])

const search = ref('')
const statusFilter = ref<'all' | 'pending' | 'confirmed' | 'active' | 'returned' | 'cancelled'>(
  'all'
)
const paymentFilter = ref<'all' | 'paid' | 'unpaid'>('all')
const busyId = ref<string | null>(null)

const {
  data: rentals,
  status,
  refresh
} = await useAsyncData<RentalRow[]>(
  'admin-rentals',
  () => $fetch<RentalRow[]>('/api/admin/rentals', { headers: requestHeaders }),
  { default: () => [] }
)

const rentalMetrics = computed(() => {
  const list = rentals.value
  return {
    total: list.length,
    activeCount: list.filter(r => r.status === 'active').length,
    paidCount: list.filter(r => r.payment_status === 'paid').length,
    returnedCount: list.filter(r => r.status === 'returned').length
  }
})

const filteredRentals = computed(() => {
  const q = search.value.trim().toLowerCase()
  return rentals.value.filter(rb => {
    if (statusFilter.value !== 'all' && rb.status !== statusFilter.value) {
      return false
    }
    if (paymentFilter.value !== 'all' && rb.payment_status !== paymentFilter.value) {
      return false
    }
    if (!q) {
      return true
    }
    return (
      rb.booking_code.toLowerCase().includes(q) ||
      (rb.rental_listings?.title ?? '').toLowerCase().includes(q) ||
      (rb.sellers?.business_name ?? '').toLowerCase().includes(q) ||
      (rb.profiles?.full_name ?? '').toLowerCase().includes(q) ||
      (rb.profiles?.email ?? '').toLowerCase().includes(q)
    )
  })
})

async function overrideRental(id: string, nextStatus: 'returned' | 'cancelled') {
  busyId.value = id
  try {
    await $fetch(`/api/admin/rentals/${id}`, {
      method: 'PATCH',
      body: { status: nextStatus }
    })
    notify({ message: `Rental marked as ${nextStatus}`, type: 'positive' })
    await refresh()
    emit('mutated')
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not update rental',
      type: 'negative'
    })
  } finally {
    busyId.value = null
  }
}
</script>
<template>
  <div class="space-y-4">
    <!-- 4 Interactive Trip Oversight KPI Cards -->
    <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-accent/60"
        @click="
          () => {
            statusFilter = 'all'
            paymentFilter = 'all'
          }
        "
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>All Bookings</span>
          <UIcon name="i-mdi-calendar-multiple" class="size-4 text-accent" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-highlighted sm:text-2xl">
          {{ rentalMetrics.total }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-primary/60"
        @click="statusFilter = statusFilter === 'active' ? 'all' : 'active'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Active Trips</span>
          <UIcon name="i-mdi-car-key" class="size-4 text-primary" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-primary sm:text-2xl">
          {{ rentalMetrics.activeCount }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-success/60"
        @click="paymentFilter = paymentFilter === 'paid' ? 'all' : 'paid'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Paid Rentals</span>
          <UIcon name="i-mdi-cash-check" class="size-4 text-success" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-success sm:text-2xl">
          {{ rentalMetrics.paidCount }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-secondary/60"
        @click="statusFilter = statusFilter === 'returned' ? 'all' : 'returned'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Returned</span>
          <UIcon name="i-mdi-check-circle-outline" class="size-4 text-secondary" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-secondary sm:text-2xl">
          {{ rentalMetrics.returnedCount }}
        </div>
      </button>
    </div>

    <!-- Filter & Search Toolbar -->
    <div
      class="flex flex-col justify-between gap-3 rounded-3xl border border-default bg-default p-4 shadow-xs lg:flex-row lg:items-center"
    >
      <div class="flex flex-wrap gap-2">
        <UButton
          v-for="st in ['all', 'pending', 'confirmed', 'active', 'returned', 'cancelled'] as const"
          :key="st"
          size="md"
          :color="statusFilter === st ? 'primary' : 'neutral'"
          :variant="statusFilter === st ? 'solid' : 'outline'"
          :label="st.toUpperCase()"
          class="min-h-10 rounded-full px-4 font-bold"
          @click="statusFilter = st"
        />
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UInput
          v-model="search"
          size="md"
          icon="i-mdi-magnify"
          placeholder="Search code, listing, host or renter..."
          class="min-w-0 flex-1 sm:w-60 sm:flex-initial"
        />
        <USelect
          v-model="paymentFilter"
          size="md"
          :items="[
            { label: 'All Payments', value: 'all' },
            { label: 'Paid Rentals', value: 'paid' },
            { label: 'Unpaid Rentals', value: 'unpaid' }
          ]"
          value-key="value"
          class="w-38"
        />
        <UButton
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          aria-label="Refresh rentals"
          class="min-h-10 min-w-10 justify-center rounded-xl"
          :loading="status === 'pending'"
          @click="refresh()"
        />
      </div>
    </div>

    <!-- Empty State -->
    <div
      v-if="filteredRentals.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-3xl border border-default bg-default p-14 text-center shadow-xs"
    >
      <UIcon name="i-mdi-car-off" class="size-11 text-muted" />
      <div class="text-base font-extrabold text-highlighted">No matching rental bookings</div>
      <p class="text-xs text-muted">Adjust your status or payment filters above.</p>
    </div>

    <!-- Rental Booking Cards -->
    <article
      v-for="rb in filteredRentals"
      :key="rb.id"
      class="flex flex-col justify-between gap-4 rounded-3xl border border-default bg-default p-4 text-xs shadow-xs transition hover:border-accent/40 sm:p-5 lg:flex-row lg:items-center"
    >
      <div class="space-y-1.5">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-base font-extrabold text-highlighted">
            {{ rb.rental_listings?.title || 'Rental Item' }}
          </span>
          <UBadge color="primary" variant="subtle" size="sm" class="font-mono font-bold">
            {{ rb.booking_code }}
          </UBadge>
          <UBadge
            :color="rb.payment_status === 'paid' ? 'success' : 'warning'"
            variant="subtle"
            size="sm"
            class="font-extrabold uppercase"
          >
            {{ rb.payment_status }}
          </UBadge>
          <UBadge color="secondary" variant="outline" size="sm" class="font-bold uppercase">
            {{ rb.status }}
          </UBadge>
        </div>

        <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted">
          <span>
            Host:
            <button
              type="button"
              class="font-extrabold text-primary underline-offset-2 hover:underline"
              @click="openSellerInspector(rb.seller_id)"
            >
              {{ rb.sellers?.business_name || 'Host' }}
            </button>
          </span>
          <span>•</span>
          <span>
            Renter:
            <strong class="text-highlighted">{{
              rb.profiles?.full_name || rb.profiles?.email
            }}</strong>
          </span>
          <span>•</span>
          <strong class="text-sm font-extrabold text-primary">
            {{ formatPrice(Number(rb.total_amount)) }}
          </strong>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UButton
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-account-search-outline"
          label="Inspect Host"
          class="min-h-10 rounded-full px-4 font-bold"
          @click="openSellerInspector(rb.seller_id)"
        />
        <UButton
          v-if="rb.status !== 'returned' && rb.status !== 'cancelled'"
          size="md"
          color="secondary"
          variant="soft"
          icon="i-mdi-check-circle-outline"
          label="Mark Returned"
          class="min-h-10 rounded-full px-4 font-extrabold"
          :loading="busyId === rb.id"
          @click="overrideRental(rb.id, 'returned')"
        />
      </div>
    </article>
  </div>
</template>
