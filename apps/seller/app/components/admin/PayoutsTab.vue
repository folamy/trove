<script setup lang="ts">
interface PayoutRow {
  id: string
  seller_id: string
  amount: number
  gross_amount?: number | null
  commission_fee?: number | null
  reference: string
  bank_name: string
  bank_code?: string | null
  account_number: string
  account_name: string
  status: string
  flw_transfer_id?: string | null
  flw_transfer_status?: string | null
  failure_reason?: string | null
  created_at: string
  sellers?: { business_name?: string | null; is_verified?: boolean | null } | null
}

defineProps<{ canManagePayouts: boolean }>()

const emit = defineEmits<{
  mutated: []
}>()

const { openSellerInspector } = useSellerInspector()
const { confirm } = useConfirmDialog()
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

async function triggerPayoutAction(payout: PayoutRow, action: 'disburse' | 'paid' | 'rejected') {
  if (action === 'disburse') {
    const ok = await confirm({
      title: 'Confirm Flutterwave Bank Transfer',
      message: `Disburse ${formatPrice(Number(payout.amount))} immediately to ${payout.account_name} (${payout.bank_name} — ${payout.account_number}) via Flutterwave?`,
      confirmLabel: 'Disburse Funds',
      confirmColor: 'primary'
    })
    if (!ok) {
      return
    }
  }

  busyId.value = payout.id
  try {
    const res = await $fetch<{
      ok: boolean
      transferId?: number
      transferStatus?: string
    }>(`/api/admin/payouts/${payout.id}`, {
      method: 'PATCH',
      body: { action, adminNote: adminNotes[payout.id] || '' }
    })

    if (action === 'disburse') {
      notify({
        message: `Flutterwave transfer #${res.transferId} initiated (${res.transferStatus || 'PROCESSING'})`,
        type: 'positive'
      })
    } else {
      notify({
        message: action === 'paid' ? 'Payout marked as paid' : 'Payout request rejected',
        type: action === 'paid' ? 'positive' : 'info'
      })
    }

    await refresh()
    emit('mutated')
  } catch (error) {
    notify({ message: error instanceof Error ? error.message : 'Action failed', type: 'negative' })
    await refresh()
  } finally {
    busyId.value = null
  }
}
</script>

<template>
  <div class="space-y-3">
    <!-- Toolbar -->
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
          size="xs"
          icon="i-mdi-magnify"
          placeholder="Search ref, bank, account or seller..."
          class="w-56 sm:w-64"
        />
        <UButton
          round
          size="xs"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          :loading="status === 'pending'"
          @click="refresh()"
        />
      </div>
    </div>

    <!-- Empty State -->
    <div
      v-if="filteredPayouts.length === 0"
      class="rounded-2xl border border-default bg-default p-12 text-center text-xs text-muted"
    >
      No matching payout requests found.
    </div>

    <!-- Payout Cards -->
    <article
      v-for="p in filteredPayouts"
      :key="p.id"
      class="space-y-3 rounded-2xl border border-default bg-default p-4"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-base font-extrabold text-highlighted">
              {{ formatPrice(Number(p.amount)) }}
            </span>
            <span class="font-mono text-xs text-muted">{{ p.reference }}</span>
            <UBadge
              :color="
                p.status === 'paid'
                  ? 'success'
                  : p.status === 'rejected'
                    ? 'error'
                    : p.status === 'processing'
                      ? 'info'
                      : 'warning'
              "
              variant="subtle"
              size="xs"
              class="uppercase"
            >
              {{ p.status }}
            </UBadge>
            <UBadge
              v-if="p.flw_transfer_id"
              color="primary"
              variant="soft"
              size="xs"
              class="font-mono"
            >
              FLW #{{ p.flw_transfer_id }} ({{ p.flw_transfer_status || 'SENT' }})
            </UBadge>
          </div>

          <div class="text-xs text-default">
            <button
              type="button"
              class="font-bold text-primary underline-offset-2 hover:underline"
              @click="openSellerInspector(p.seller_id)"
            >
              {{ p.sellers?.business_name || 'Inspect Seller' }}
            </button>
            • {{ p.bank_name }} — <span class="font-mono">{{ p.account_number }}</span> ({{
              p.account_name
            }})
          </div>

          <div v-if="Number(p.commission_fee ?? 0) > 0" class="text-[11px] text-muted">
            Gross Sales: {{ formatPrice(Number(p.gross_amount ?? p.amount)) }} • Platform Fee
            Retained: {{ formatPrice(Number(p.commission_fee)) }}
          </div>

          <div v-if="p.failure_reason" class="text-xs font-medium text-error">
            Transfer Failed: {{ p.failure_reason }}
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
              color="primary"
              variant="solid"
              icon="i-mdi-bank-transfer-out"
              label="Disburse via Flutterwave"
              class="rounded-full font-bold"
              :loading="busyId === p.id"
              @click="triggerPayoutAction(p, 'disburse')"
            />

            <UButton
              size="xs"
              color="success"
              variant="outline"
              icon="i-mdi-check"
              label="Mark Paid (Manual)"
              class="rounded-full"
              :loading="busyId === p.id"
              @click="triggerPayoutAction(p, 'paid')"
            />

            <UButton
              size="xs"
              color="error"
              variant="ghost"
              label="Reject"
              class="rounded-full"
              :loading="busyId === p.id"
              @click="triggerPayoutAction(p, 'rejected')"
            />
          </template>
        </div>
      </div>

      <UInput
        v-if="canManagePayouts && (p.status === 'pending' || p.status === 'processing')"
        v-model="adminNotes[p.id]"
        size="xs"
        placeholder="Optional bank transfer note for seller..."
        class="w-full"
      />
    </article>
  </div>
</template>
