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

const queueMetrics = computed(() => {
  const list = payouts.value
  const pendingRows = list.filter(p => p.status === 'pending')
  const pendingAmount = pendingRows.reduce((sum, p) => sum + Number(p.amount ?? 0), 0)
  const paidRows = list.filter(p => p.status === 'paid')
  const paidAmount = paidRows.reduce((sum, p) => sum + Number(p.amount ?? 0), 0)
  return {
    pendingCount: pendingRows.length,
    pendingAmount,
    processingCount: list.filter(p => p.status === 'processing').length,
    paidAmount
  }
})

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
  <div class="space-y-4">
    <!-- 3 Interactive Treasury KPI Cards -->
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-warning/60"
        @click="statusFilter = statusFilter === 'pending' ? 'all' : 'pending'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Pending Queue ({{ queueMetrics.pendingCount }})</span>
          <UIcon name="i-mdi-clock-outline" class="size-4 text-warning" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-warning sm:text-2xl">
          {{ formatPrice(queueMetrics.pendingAmount) }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-info/60"
        @click="statusFilter = statusFilter === 'processing' ? 'all' : 'processing'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Processing Transfers</span>
          <UIcon name="i-mdi-sync" class="size-4 text-info" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-info sm:text-2xl">
          {{ queueMetrics.processingCount }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-success/60"
        @click="statusFilter = statusFilter === 'paid' ? 'all' : 'paid'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Total Disbursed</span>
          <UIcon name="i-mdi-check-decagram-outline" class="size-4 text-success" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-success sm:text-2xl">
          {{ formatPrice(queueMetrics.paidAmount) }}
        </div>
      </button>
    </div>

    <!-- Touch-Friendly Filter Chips & Search -->
    <div
      class="flex flex-col justify-between gap-3 rounded-3xl border border-default bg-default p-4 shadow-xs lg:flex-row lg:items-center"
    >
      <div class="flex flex-wrap gap-2">
        <UButton
          v-for="st in ['all', 'pending', 'processing', 'paid', 'rejected'] as const"
          :key="st"
          size="md"
          :color="statusFilter === st ? 'primary' : 'neutral'"
          :variant="statusFilter === st ? 'solid' : 'outline'"
          :label="st.toUpperCase()"
          class="min-h-10 rounded-full px-4 font-bold"
          @click="statusFilter = st"
        />
      </div>

      <div class="flex items-center gap-2">
        <UInput
          v-model="search"
          size="md"
          icon="i-mdi-magnify"
          placeholder="Search ref, bank, account or seller..."
          class="min-w-0 flex-1 sm:w-68 sm:flex-initial"
        />
        <UButton
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          aria-label="Refresh payouts"
          class="min-h-10 min-w-10 justify-center rounded-xl"
          :loading="status === 'pending'"
          @click="refresh()"
        />
      </div>
    </div>
    <!-- Empty State -->
    <div
      v-if="filteredPayouts.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-3xl border border-default bg-default p-14 text-center shadow-xs"
    >
      <UIcon name="i-mdi-cash-check" class="size-11 text-muted" />
      <div class="text-base font-extrabold text-highlighted">No matching payout requests</div>
      <p class="text-xs text-muted">Try switching status tabs or clearing your search query.</p>
    </div>

    <!-- Payout Cards -->
    <article
      v-for="p in filteredPayouts"
      :key="p.id"
      class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs transition hover:border-primary/40 sm:p-5"
    >
      <div class="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div class="space-y-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-xl font-extrabold text-highlighted">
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
              size="sm"
              class="font-extrabold uppercase"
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

          <!-- Destination Bank Box -->
          <div class="rounded-2xl border border-default bg-elevated/40 p-3 text-xs">
            <div class="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                class="font-extrabold text-primary underline-offset-2 hover:underline"
                @click="openSellerInspector(p.seller_id)"
              >
                {{ p.sellers?.business_name || 'Inspect Seller' }}
              </button>
              <span class="text-muted">•</span>
              <span class="font-semibold text-highlighted">{{ p.bank_name }}</span>
              <span class="font-mono font-bold text-default">{{ p.account_number }}</span>
              <span class="text-muted">({{ p.account_name }})</span>
            </div>

            <div v-if="Number(p.commission_fee ?? 0) > 0" class="mt-1 text-[11px] text-muted">
              Gross Sales: {{ formatPrice(Number(p.gross_amount ?? p.amount)) }} • Platform Fee
              Retained: {{ formatPrice(Number(p.commission_fee)) }}
            </div>
          </div>

          <div
            v-if="p.failure_reason"
            class="rounded-xl bg-error/10 px-3 py-1.5 text-xs font-semibold text-error"
          >
            Transfer Failed: {{ p.failure_reason }}
          </div>
        </div>

        <!-- Touch-Friendly Action Controls -->
        <div class="flex flex-wrap items-center gap-2">
          <UButton
            size="md"
            color="neutral"
            variant="outline"
            icon="i-mdi-account-search-outline"
            label="Inspect Seller"
            class="min-h-10 rounded-full px-4 font-bold"
            @click="openSellerInspector(p.seller_id)"
          />

          <template
            v-if="canManagePayouts && (p.status === 'pending' || p.status === 'processing')"
          >
            <UButton
              v-if="p.status === 'pending'"
              size="md"
              color="primary"
              variant="solid"
              icon="i-mdi-bank-transfer-out"
              label="Disburse via Flutterwave"
              class="min-h-10 rounded-full px-4 font-extrabold"
              :loading="busyId === p.id"
              @click="triggerPayoutAction(p, 'disburse')"
            />

            <UButton
              size="md"
              color="success"
              variant="soft"
              icon="i-mdi-check"
              label="Mark Paid"
              class="min-h-10 rounded-full px-4 font-bold"
              :loading="busyId === p.id"
              @click="triggerPayoutAction(p, 'paid')"
            />

            <UButton
              size="md"
              color="error"
              variant="ghost"
              label="Reject"
              class="min-h-10 rounded-full px-4 font-bold"
              :loading="busyId === p.id"
              @click="triggerPayoutAction(p, 'rejected')"
            />
          </template>
        </div>
      </div>

      <UInput
        v-if="canManagePayouts && (p.status === 'pending' || p.status === 'processing')"
        v-model="adminNotes[p.id]"
        size="md"
        placeholder="Optional bank transfer note for seller..."
        class="w-full"
      />
    </article>
  </div>
</template>
