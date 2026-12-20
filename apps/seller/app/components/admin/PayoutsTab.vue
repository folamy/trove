<script setup lang="ts">
interface PayoutRow {
  id: string
  seller_id: string
  amount: number
  reference: string
  bank_name: string
  account_number: string
  account_name: string
  status: string
  created_at: string
  sellers?: { business_name?: string | null; is_verified?: boolean | null } | null
}

defineProps<{ canManagePayouts: boolean }>()

const emit = defineEmits<{
  'inspect-seller': [sellerId: string]
  mutated: []
}>()

const { openSellerInspector } = useSellerInspector()

const formatPrice = (price: number) => usePriceFormatter(price)
const requestHeaders = useRequestHeaders(['cookie'])

const statusFilter = ref<'all' | 'pending' | 'processing' | 'paid' | 'rejected'>('all')
const search = ref('')
const busyId = ref<string | null>(null)
const adminNotes = reactive<Record<string, string>>({})

const {
  data: payouts,
  status,
  refresh
} = await useAsyncData<PayoutRow[]>(
  'admin-payouts',
  () => $fetch<PayoutRow[]>('/api/admin/payouts', { headers: requestHeaders }),
  { default: () => [] }
)

const filteredPayouts = computed(() => {
  const q = search.value.trim().toLowerCase()
  return payouts.value.filter(p => {
    if (statusFilter.value !== 'all' && p.status !== statusFilter.value) {
      return false
    }
    if (!q) {
      return true
    }
    return (
      p.reference.toLowerCase().includes(q) ||
      p.account_name.toLowerCase().includes(q) ||
      p.account_number.includes(q) ||
      (p.sellers?.business_name ?? '').toLowerCase().includes(q)
    )
  })
})

async function updatePayout(id: string, nextStatus: 'processing' | 'paid' | 'rejected') {
  busyId.value = id
  try {
    await $fetch(`/api/admin/payouts/${id}`, {
      method: 'PATCH',
      body: { status: nextStatus, adminNote: adminNotes[id] || '' }
    })
    notify({ message: `Payout marked as ${nextStatus}`, type: 'positive' })
    await refresh()
    emit('mutated')
  } catch (error) {
    notify({ message: error instanceof Error ? error.message : 'Action failed', type: 'negative' })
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
          v-for="st in ['all', 'pending', 'processing', 'paid', 'rejected'] as const"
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
        <UInput
          v-model="search"
          size="sm"
          icon="i-mdi-magnify"
          placeholder="Search ref, bank, account or seller..."
          class="w-56 sm:w-64"
        />
        <UButton
          round
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          :loading="status === 'pending'"
          @click="refresh()"
        />
      </div>
    </div>

    <div
      v-if="filteredPayouts.length === 0"
      class="rounded-2xl border border-default bg-default p-12 text-center text-xs text-muted"
    >
      No matching payout requests found.
    </div>

    <article
      v-for="p in filteredPayouts"
      :key="p.id"
      class="space-y-3 rounded-2xl border border-default bg-default p-4"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-base font-extrabold text-highlighted">
              {{ formatPrice(Number(p.amount)) }}
            </span>
            <span class="font-mono text-xs text-muted">{{ p.reference }}</span>
            <UBadge
              :color="
                p.status === 'paid' ? 'success' : p.status === 'rejected' ? 'error' : 'warning'
              "
              variant="subtle"
              size="xs"
              class="uppercase"
            >
              {{ p.status }}
            </UBadge>
          </div>
          <div class="mt-1 text-xs text-default">
            <button
              type="button"
              class="font-bold text-primary underline-offset-2 hover:underline"
              @click="emit('inspect-seller', p.seller_id)"
            >
              {{ p.sellers?.business_name || 'Inspect Seller' }}
            </button>
            • {{ p.bank_name }} — <span class="font-mono">{{ p.account_number }}</span> ({{
              p.account_name
            }})
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <UButton
            size="xs"
            color="neutral"
            variant="outline"
            icon="i-mdi-account-search-outline"
            label="Inspect Seller"
            class="rounded-full"
            @click="openSellerInspector(p.seller_id)"
          />
          <template
            v-if="canManagePayouts && (p.status === 'pending' || p.status === 'processing')"
          >
            <UButton
              v-if="p.status === 'pending'"
              size="xs"
              color="info"
              variant="outline"
              label="Mark Processing"
              class="rounded-full"
              :loading="busyId === p.id"
              @click="updatePayout(p.id, 'processing')"
            />
            <UButton
              size="xs"
              color="success"
              variant="solid"
              icon="i-mdi-check"
              label="Mark Paid"
              class="rounded-full font-bold"
              :loading="busyId === p.id"
              @click="updatePayout(p.id, 'paid')"
            />
            <UButton
              size="xs"
              color="error"
              variant="outline"
              label="Reject"
              class="rounded-full"
              :loading="busyId === p.id"
              @click="updatePayout(p.id, 'rejected')"
            />
          </template>
        </div>
      </div>

      <UInput
        v-if="canManagePayouts && (p.status === 'pending' || p.status === 'processing')"
        v-model="adminNotes[p.id]"
        size="sm"
        placeholder="Optional bank transfer reference or note for seller..."
        class="w-full"
      />
    </article>
  </div>
</template>
