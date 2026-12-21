<script setup lang="ts">
definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

type PayoutRow = Database['public']['Tables']['seller_payouts']['Row']

interface PayoutLedgerPayload {
  retailRate: number
  rentalRate: number
  minPayout: number
  retailGross: number
  rentalGross: number
  commissionDeducted: number
  settledEarnings: number
  inEscrow: number
  totalWithdrawn: number
  pendingPayouts: number
  availableBalance: number
  payouts: PayoutRow[]
}

const { pageTitle, setPageTitle } = usePageTitle()
const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const { sellerProfile, refresh: fetchSellerProfile } = useSellerProfile()
const formatPrice = (price: number) => usePriceFormatter(price)
const requestHeaders = useRequestHeaders(['cookie'])

const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)

const savingBank = ref(false)
const showWithdrawModal = ref(false)
const requestingPayout = ref(false)

const bankForm = reactive<Partial<SchemaBankAccount>>({
  bankCode: '',
  accountNumber: '',
  accountName: ''
})

const withdrawForm = reactive({
  amount: 0
})

watch(
  sellerProfile,
  sp => {
    if (!sp) {
      return
    }
    if (!bankForm.bankCode && sp.payout_bank_code) {
      bankForm.bankCode = sp.payout_bank_code
    } else if (!bankForm.bankCode && sp.payout_bank_name) {
      const match = NIGERIAN_BANKS.find(b => b.label === sp.payout_bank_name)
      if (match) {
        bankForm.bankCode = match.code
      }
    }
    if (!bankForm.accountNumber && sp.payout_account_number) {
      bankForm.accountNumber = sp.payout_account_number
    }
    if (!bankForm.accountName && sp.payout_account_name) {
      bankForm.accountName = sp.payout_account_name
    }
  },
  { immediate: true }
)

const bankSelectItems: { label: string; value: string }[] = NIGERIAN_BANKS.map(b => ({
  label: b.label,
  value: b.code
}))

const hasSavedBank = computed(() =>
  Boolean(
    sellerProfile.value?.payout_bank_name &&
    sellerProfile.value?.payout_account_number &&
    sellerProfile.value?.payout_account_name
  )
)

const {
  data: ledger,
  status,
  refresh
} = await useAsyncData<PayoutLedgerPayload>(
  () => `seller-payouts-ledger-${uid.value ?? 'anon'}`,
  () =>
    $fetch<PayoutLedgerPayload>('/api/seller/payout-ledger', {
      headers: requestHeaders
    }),
  {
    default: () => ({
      retailRate: 5,
      rentalRate: 8,
      minPayout: 1000,
      retailGross: 0,
      rentalGross: 0,
      commissionDeducted: 0,
      settledEarnings: 0,
      inEscrow: 0,
      totalWithdrawn: 0,
      pendingPayouts: 0,
      availableBalance: 0,
      payouts: []
    }),
    watch: [uid]
  }
)

const withdrawSchema = createWithdrawAmountSchema(
  () => ledger.value.minPayout,
  () => ledger.value.availableBalance
)

async function handleSaveBankDetails(event: FormSubmitEvent<SchemaBankAccount>) {
  if (!uid.value) {
    return
  }
  const formData = event.data
  const selectedBank = NIGERIAN_BANKS.find(b => b.code === formData.bankCode)
  if (!selectedBank) {
    notify({ message: 'Please select your bank', type: 'warning' })
    return
  }

  savingBank.value = true
  try {
    const { error } = await supabase
      .from('sellers')
      .update({
        payout_bank_name: selectedBank.label,
        payout_bank_code: selectedBank.code,
        payout_account_number: formData.accountNumber.trim(),
        payout_account_name: formData.accountName.trim()
      })
      .eq('id', uid.value)

    if (error) {
      throw error
    }

    await fetchSellerProfile()
    notify({ message: 'Payout bank account saved!', type: 'positive' })
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not save bank details'
    notify({ message: msg, type: 'negative' })
  } finally {
    savingBank.value = false
  }
}

function openWithdrawModal() {
  if (!hasSavedBank.value) {
    notify({ message: 'Save your bank account details first before withdrawing', type: 'warning' })
    return
  }
  withdrawForm.amount = ledger.value.availableBalance
  showWithdrawModal.value = true
}

async function handleRequestPayout() {
  if (!sellerProfile.value?.payout_bank_name || !sellerProfile.value?.payout_account_number) {
    notify({ message: 'Please save your bank account details first', type: 'warning' })
    return
  }

  const amt = Number(withdrawForm.amount)
  requestingPayout.value = true
  try {
    const { error } = await supabase.rpc('request_seller_payout', {
      p_amount: amt,
      p_bank_name: sellerProfile.value.payout_bank_name,
      p_bank_code: sellerProfile.value.payout_bank_code ?? '',
      p_account_number: sellerProfile.value.payout_account_number,
      p_account_name: sellerProfile.value.payout_account_name ?? ''
    })

    if (error) {
      throw error
    }

    notify({
      message: `Payout request for ${formatPrice(amt)} submitted!`,
      type: 'positive'
    })
    showWithdrawModal.value = false
    await refresh()
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not submit payout request'
    notify({ message: msg, type: 'negative' })
  } finally {
    requestingPayout.value = false
  }
}

function getPayoutStatusColor(st: string) {
  switch (st) {
    case 'paid': {
      return 'success' as const
    }
    case 'processing': {
      return 'info' as const
    }
    case 'rejected': {
      return 'error' as const
    }
    default: {
      return 'warning' as const
    }
  }
}

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'Payouts & Escrow',
    caption: 'Manage your bank account, PIN-verified settled funds, and withdrawal history'
  })
})
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
    <!-- Top 4 Balance & Escrow KPI Cards -->
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div class="rounded-2xl border border-success/40 bg-success/10 p-4">
        <div class="flex items-center justify-between text-xs font-semibold text-success">
          <span>Available for Payout</span>
          <UIcon name="i-mdi-wallet-outline" class="size-4" />
        </div>
        <div class="mt-1.5 text-2xl font-extrabold text-highlighted">
          {{ formatPrice(ledger.availableBalance) }}
        </div>
        <p class="mt-1 text-[11px] font-medium text-success">
          Net after {{ ledger.retailRate }}% retail / {{ ledger.rentalRate }}% rental fee
        </p>
        <p class="mt-0.5 text-[11px] text-muted">PIN-verified deliveries & paid rentals</p>
      </div>

      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="flex items-center justify-between text-xs text-muted">
          <span>In Escrow (Awaiting PIN)</span>
          <UIcon name="i-mdi-shield-lock-outline" class="size-4 text-warning" />
        </div>
        <div class="mt-1.5 text-2xl font-extrabold text-warning">
          {{ formatPrice(ledger.inEscrow) }}
        </div>
        <p class="mt-1 text-[11px] text-muted">Unlocks once buyer confirms delivery PIN</p>
      </div>

      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="flex items-center justify-between text-xs text-muted">
          <span>Pending Withdrawals</span>
          <UIcon name="i-mdi-clock-outline" class="size-4 text-info" />
        </div>
        <div class="mt-1.5 text-2xl font-extrabold text-info">
          {{ formatPrice(ledger.pendingPayouts) }}
        </div>
        <p class="mt-1 text-[11px] text-muted">Queued for bank transfer</p>
      </div>

      <div class="rounded-2xl border border-default bg-default p-4">
        <div class="flex items-center justify-between text-xs text-muted">
          <span>Total Paid Out</span>
          <UIcon name="i-mdi-bank-check" class="size-4 text-primary" />
        </div>
        <div class="mt-1.5 text-2xl font-extrabold text-highlighted">
          {{ formatPrice(ledger.totalWithdrawn) }}
        </div>
        <p class="mt-1 text-[11px] text-muted">Settled to your bank account</p>
      </div>
    </div>

    <!-- Main 12-Column Split: Bank Setup (5 cols) + Payout History (7 cols) -->
    <div class="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      <!-- Left: Bank Payout Settings -->
      <div class="space-y-4 rounded-2xl border border-default bg-default p-5 lg:col-span-5">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-base font-bold text-highlighted">Payout Bank Account</h2>
            <p class="text-xs text-muted">Where your settled NGN earnings are sent</p>
          </div>
          <UBadge
            :color="hasSavedBank ? 'success' : 'warning'"
            variant="subtle"
            size="xs"
            :label="hasSavedBank ? 'Verified Setup' : 'Action Needed'"
          />
        </div>

        <UForm
          :schema="bankAccountSchema"
          :state="bankForm"
          class="space-y-3.5"
          @submit="handleSaveBankDetails"
        >
          <UFormField label="Select Nigerian Bank *" name="bankCode">
            <USelect
              v-model="bankForm.bankCode"
              :items="bankSelectItems"
              value-key="value"
              placeholder="Choose bank..."
              class="w-full"
            />
          </UFormField>

          <UFormField label="10-Digit Account Number (NUBAN) *" name="accountNumber">
            <UInput
              v-model="bankForm.accountNumber"
              maxlength="10"
              inputmode="numeric"
              placeholder="0123456789"
              class="w-full font-mono"
            />
          </UFormField>

          <UFormField label="Account Holder Name *" name="accountName">
            <UInput
              v-model="bankForm.accountName"
              placeholder="e.g., Folweb IT Solutions Ltd"
              class="w-full"
            />
          </UFormField>

          <UButton
            type="submit"
            block
            color="primary"
            variant="outline"
            icon="i-mdi-content-save-outline"
            label="Save Bank Account"
            class="rounded-full font-bold"
            :loading="savingBank"
          />
        </UForm>

        <USeparator />

        <UButton
          block
          size="lg"
          color="success"
          variant="solid"
          icon="i-mdi-bank-transfer-out"
          label="Request Payout Withdrawal"
          class="rounded-full font-bold"
          :disabled="ledger.availableBalance < ledger.minPayout || !hasSavedBank"
          @click="openWithdrawModal"
        />
        <p class="text-center text-[11px] text-muted">
          Minimum withdrawal: {{ formatPrice(ledger.minPayout) }} • Automated bank transfer
        </p>
      </div>

      <!-- Right: Withdrawal History -->
      <div class="space-y-4 rounded-2xl border border-default bg-default p-5 lg:col-span-7">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-base font-bold text-highlighted">Withdrawal History</h2>
            <p class="text-xs text-muted">Track every payout request and bank settlement</p>
          </div>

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

        <div v-if="status === 'pending'" class="space-y-2.5">
          <USkeleton v-for="n in 3" :key="n" class="h-16 rounded-xl" />
        </div>

        <div
          v-else-if="ledger.payouts.length === 0"
          class="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-default px-4 py-12 text-center"
        >
          <UIcon name="i-mdi-cash-fast" class="size-10 text-dimmed" />
          <p class="text-sm font-bold text-highlighted">No payout requests yet</p>
          <p class="text-xs text-muted">
            Once your delivered orders reach {{ formatPrice(ledger.minPayout) }}+, request a
            transfer to your bank account.
          </p>
        </div>

        <div v-else class="divide-y divide-default">
          <div
            v-for="payout in ledger.payouts"
            :key="payout.id"
            class="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
          >
            <div class="space-y-0.5">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-sm font-extrabold text-highlighted">
                  {{ formatPrice(Number(payout.amount)) }}
                </span>
                <span class="font-mono text-[11px] text-muted">{{ payout.reference }}</span>
                <UBadge
                  v-if="payout.flw_transfer_id"
                  color="primary"
                  variant="soft"
                  size="xs"
                  class="font-mono"
                >
                  FLW #{{ payout.flw_transfer_id }}
                </UBadge>
              </div>
              <div v-if="Number(payout.commission_fee ?? 0) > 0" class="text-[11px] text-muted">
                Gross Sales: {{ formatPrice(Number(payout.gross_amount ?? payout.amount)) }} •
                Platform Fee: -{{ formatPrice(Number(payout.commission_fee)) }}
              </div>
              <div class="text-xs text-muted">
                {{ payout.bank_name }} • ••••{{ payout.account_number.slice(-4) }} ({{
                  payout.account_name
                }})
              </div>
              <div v-if="payout.admin_note" class="text-[11px] text-info">
                Note: {{ payout.admin_note }}
              </div>
              <div v-if="payout.failure_reason" class="text-[11px] font-medium text-error">
                Transfer Issue: {{ payout.failure_reason }}
              </div>
              <div class="text-[11px] text-dimmed">
                Requested
                {{
                  new Date(payout.created_at).toLocaleDateString('en-NG', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric'
                  })
                }}
              </div>
            </div>

            <UBadge
              :color="getPayoutStatusColor(payout.status)"
              variant="subtle"
              class="font-bold uppercase"
            >
              {{ payout.status }}
            </UBadge>
          </div>
        </div>
      </div>
    </div>

    <!-- Withdraw Confirmation Modal -->
    <UModal v-model:open="showWithdrawModal" title="Request Bank Payout">
      <template #body>
        <UForm
          :schema="withdrawSchema"
          :state="withdrawForm"
          class="space-y-4"
          @submit="handleRequestPayout"
        >
          <div class="rounded-xl border border-default bg-muted/20 p-3.5 text-xs">
            <div class="text-muted">Destination Account</div>
            <div class="mt-0.5 text-sm font-bold text-highlighted">
              {{ sellerProfile?.payout_bank_name }} — {{ sellerProfile?.payout_account_number }}
            </div>
            <div class="text-muted">{{ sellerProfile?.payout_account_name }}</div>
          </div>

          <UFormField
            name="amount"
            :label="`Withdrawal Amount (Min: ${formatPrice(ledger.minPayout)} • Max: ${formatPrice(ledger.availableBalance)}) *`"
          >
            <UInput
              v-model.number="withdrawForm.amount"
              type="number"
              :min="ledger.minPayout"
              :max="ledger.availableBalance"
              step="100"
              class="w-full"
            />
          </UFormField>

          <div class="flex justify-end gap-2 pt-1">
            <UButton
              color="neutral"
              variant="ghost"
              label="Cancel"
              @click="showWithdrawModal = false"
            />
            <UButton
              type="submit"
              color="success"
              variant="solid"
              icon="i-mdi-bank-transfer-out"
              label="Confirm Withdrawal"
              class="rounded-full font-bold"
              :loading="requestingPayout"
            />
          </div>
        </UForm>
      </template>
    </UModal>
  </div>
</template>
