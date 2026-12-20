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

const filteredRentals = computed(() =>
  rentals.value.filter(rb => {
    if (statusFilter.value !== 'all' && rb.status !== statusFilter.value) {
      return false
    }
    if (paymentFilter.value !== 'all' && rb.payment_status !== paymentFilter.value) {
      return false
    }
    return true
  })
)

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
  <div class="space-y-3">
    <div
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-default bg-default p-3.5"
    >
      <div class="flex flex-wrap gap-1.5">
        <UButton
          v-for="st in ['all', 'pending', 'confirmed', 'active', 'returned', 'cancelled'] as const"
          :key="st"
          size="xs"
          :color="statusFilter === st ? 'primary' : 'neutral'"
          :variant="statusFilter === st ? 'solid' : 'outline'"
          :label="st.toUpperCase()"
          class="rounded-full"
          @click="statusFilter = st"
        />
      </div>

      <div class="flex items-center gap-2">
        <USelect
          v-model="paymentFilter"
          size="md"
          :items="[
            { label: 'All Payments', value: 'all' },
            { label: 'Paid Rentals', value: 'paid' },
            { label: 'Unpaid Rentals', value: 'unpaid' }
          ]"
          value-key="value"
          class="w-36"
        />
        <UButton
          round
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          :loading="status === 'pending'"
          @click="refresh()"
        />
      </div>
    </div>

    <div
      v-if="filteredRentals.length === 0"
      class="rounded-2xl border border-default bg-default p-12 text-center text-xs text-muted"
    >
      No matching rental bookings found.
    </div>

    <article
      v-for="rb in filteredRentals"
      :key="rb.id"
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-default bg-default p-4 text-xs"
    >
      <div class="space-y-1">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-sm font-bold text-highlighted">
            {{ rb.rental_listings?.title || 'Rental Item' }}
          </span>
          <span class="font-mono text-muted">({{ rb.booking_code }})</span>
          <UBadge
            :color="rb.payment_status === 'paid' ? 'success' : 'warning'"
            variant="subtle"
            size="xs"
            class="uppercase"
          >
            {{ rb.payment_status }}
          </UBadge>
          <UBadge color="secondary" variant="outline" size="xs" class="uppercase">
            {{ rb.status }}
          </UBadge>
        </div>
        <div class="text-muted">
          Host:
          <button
            type="button"
            class="font-bold text-primary underline-offset-2 hover:underline"
            @click="emit('inspect-seller', rb.seller_id)"
          >
            {{ rb.sellers?.business_name || 'Host' }}
          </button>
          • Renter: <strong>{{ rb.profiles?.full_name || rb.profiles?.email }}</strong> •
          {{ formatPrice(Number(rb.total_amount)) }}
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UButton
          size="xs"
          color="neutral"
          variant="outline"
          icon="i-mdi-account-search-outline"
          label="Inspect Host"
          class="rounded-full"
          @click="openSellerInspector(rb.seller_id)"
        />
        <UButton
          v-if="rb.status !== 'returned' && rb.status !== 'cancelled'"
          size="xs"
          color="secondary"
          variant="outline"
          label="Mark Returned"
          class="rounded-full"
          :loading="busyId === rb.id"
          @click="overrideRental(rb.id, 'returned')"
        />
      </div>
    </article>
  </div>
</template>
