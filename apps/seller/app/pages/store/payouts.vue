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

function setWithdrawFraction(fraction: number) {
  const raw = Math.floor((ledger.value.availableBalance * fraction) / 100) * 100
  withdrawForm.amount = Math.max(
    ledger.value.minPayout,
    Math.min(ledger.value.availableBalance, raw)
  )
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
    <!-- Dark Treasury & Wallet Hero Card -->
    <section
      class="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7"
    >
      <div class="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        <div class="space-y-2">
          <div class="flex flex-wrap items-center gap-2">
            <UBadge
              color="success"
              variant="subtle"
              size="sm"
              icon="i-mdi-wallet-outline"
              label="AVAILABLE FOR PAYOUT"
              class="font-extrabold"
            />
            <span class="text-xs text-slate-400">
              Net after {{ ledger.retailRate }}% retail / {{ ledger.rentalRate }}% rental fee
            </span>
          </div>

          <div class="font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            {{ formatPrice(ledger.availableBalance) }}
          </div>

          <p class="text-xs text-slate-300">
            PIN-verified deliveries & paid rentals • Minimum withdrawal
            <strong class="text-white">{{ formatPrice(ledger.minPayout) }}</strong>
          </p>
        </div>

        <div class="space-y-1.5">
          <div class="flex flex-wrap items-center gap-2.5">
            <UButton
              size="lg"
              color="neutral"
              variant="ghost"
              icon="i-mdi-refresh"
              aria-label="Refresh ledger"
              class="min-h-12 min-w-12 justify-center rounded-2xl border border-white/25 bg-white/10 text-white hover:bg-white/20"
              :loading="status === 'pending'"
              @click="refresh()"
            />
            <UButton
              size="lg"
              color="success"
              variant="solid"
              icon="i-mdi-bank-transfer-out"
              label="Request Withdrawal"
              class="min-h-12 flex-1 justify-center rounded-2xl px-6 font-extrabold sm:flex-initial"
              :disabled="ledger.availableBalance < ledger.minPayout || !hasSavedBank"
              @click="openWithdrawModal"
            />
          </div>
          <p v-if="!hasSavedBank" class="text-[11px] font-semibold text-amber-300 lg:text-right">
            Save your Nigerian bank account below to enable payouts
          </p>
          <p
            v-else-if="ledger.availableBalance < ledger.minPayout"
            class="text-[11px] text-slate-400 lg:text-right"
          >
            Minimum {{ formatPrice(ledger.minPayout) }} settled balance required
          </p>
        </div>
      </div>

      <!-- 3 Secondary Escrow & Settlement Tiles -->
      <div class="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div class="rounded-2xl border border-white/15 bg-white/5 p-4">
          <div class="flex items-center justify-between text-xs font-semibold text-amber-300">
            <span>In Escrow (Awaiting PIN)</span>
            <UIcon name="i-mdi-shield-lock-outline" class="size-4" />
          </div>
          <div class="mt-1 text-xl font-extrabold text-amber-400 sm:text-2xl">
            {{ formatPrice(ledger.inEscrow) }}
          </div>
          <div class="mt-0.5 text-[11px] text-slate-400">Unlocks once buyer confirms PIN</div>
        </div>

        <div class="rounded-2xl border border-white/15 bg-white/5 p-4">
          <div class="flex items-center justify-between text-xs font-semibold text-sky-300">
            <span>Pending Withdrawals</span>
            <UIcon name="i-mdi-clock-outline" class="size-4" />
          </div>
          <div class="mt-1 text-xl font-extrabold text-sky-400 sm:text-2xl">
            {{ formatPrice(ledger.pendingPayouts) }}
          </div>
          <div class="mt-0.5 text-[11px] text-slate-400">Queued for bank transfer</div>
        </div>

        <div class="rounded-2xl border border-white/15 bg-white/5 p-4">
          <div class="flex items-center justify-between text-xs font-semibold text-slate-300">
            <span>Total Paid Out</span>
            <UIcon name="i-mdi-bank-check" class="size-4" />
          </div>
          <div class="mt-1 text-xl font-extrabold text-white sm:text-2xl">
            {{ formatPrice(ledger.totalWithdrawn) }}
          </div>
          <div class="mt-0.5 text-[11px] text-slate-400">Settled to your bank account</div>
        </div>
      </div>
    </section>

    <!-- Main 12-Column Split: Bank Setup (5 cols) + Equal-Height Scrollable Payout History (7 cols) -->
    <div class="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
      <!-- Left: Bank Payout Settings -->
      <div
        class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6 lg:col-span-5"
      >
        <div class="flex items-center justify-between border-b border-default pb-3.5">
          <div>
            <h2 class="text-base font-extrabold text-highlighted">Payout Bank Account</h2>
            <p class="text-xs text-muted">Where your settled NGN earnings are sent</p>
          </div>
          <UBadge
            :color="hasSavedBank ? 'success' : 'warning'"
            variant="subtle"
            size="sm"
            :label="hasSavedBank ? 'Verified Setup' : 'Action Needed'"
            class="font-bold"
          />
        </div>

        <UForm
          :schema="bankAccountSchema"
          :state="bankForm"
          class="space-y-4"
          @submit="handleSaveBankDetails"
        >
          <UFormField label="Select Nigerian Bank *" name="bankCode">
            <USelectMenu
              v-model="bankForm.bankCode"
              size="lg"
              :items="bankSelectItems"
              value-key="value"
              placeholder="Search or choose bank..."
              class="w-full"
            />
          </UFormField>

          <UFormField label="10-Digit Account Number (NUBAN) *" name="accountNumber">
            <UInput
              v-model="bankForm.accountNumber"
              size="lg"
              maxlength="10"
              inputmode="numeric"
              placeholder="0123456789"
              class="w-full font-mono"
            />
          </UFormField>

          <UFormField label="Account Holder Name *" name="accountName">
            <UInput
              v-model="bankForm.accountName"
              size="lg"
              placeholder="e.g., Folweb IT Solutions Ltd"
              class="w-full"
            />
          </UFormField>

          <UButton
            type="submit"
            block
            size="lg"
            color="primary"
            variant="solid"
            icon="i-mdi-content-save-outline"
            label="Save Bank Account"
            class="min-h-12 rounded-2xl font-extrabold"
            :loading="savingBank"
          />
        </UForm>
      </div>
      <!-- Right: Equal-Height Scrollable Withdrawal History -->
      <div
        class="flex flex-col rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6 lg:col-span-7"
      >
        <div class="flex shrink-0 items-center justify-between border-b border-default pb-3.5">
          <div>
            <h2 class="text-base font-extrabold text-highlighted">Withdrawal History</h2>
            <p class="text-xs text-muted">Track every payout request and bank settlement</p>
          </div>

          <UButton
            size="md"
            color="neutral"
            variant="outline"
            icon="i-mdi-refresh"
            label="Sync"
            class="min-h-10 rounded-full px-4 font-bold"
            :loading="status === 'pending'"
            @click="refresh()"
          />
        </div>

        <div v-if="status === 'pending'" class="mt-4 space-y-3">
          <USkeleton v-for="n in 3" :key="n" class="h-20 rounded-2xl" />
        </div>

        <div
          v-else-if="ledger.payouts.length === 0"
          class="mt-4 flex flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-default px-4 py-14 text-center"
        >
          <span class="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
            <UIcon name="i-mdi-cash-fast" class="size-7" />
          </span>
          <p class="text-sm font-extrabold text-highlighted">No payout requests yet</p>
          <p class="max-w-sm text-xs text-muted">
            Once your delivered orders reach {{ formatPrice(ledger.minPayout) }}+, request a
            transfer to your bank account.
          </p>
        </div>

        <div
          v-else
          class="mt-4 max-h-104 flex-1 divide-y divide-default overflow-y-auto pr-1 lg:max-h-96"
        >
          <div
            v-for="payout in ledger.payouts"
            :key="payout.id"
            class="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1"
          >
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-base font-extrabold text-highlighted">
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
              <div class="text-xs font-medium text-muted">
                {{ payout.bank_name }} • ••••{{ payout.account_number.slice(-4) }} ({{
                  payout.account_name
                }})
              </div>
              <div v-if="payout.admin_note" class="text-[11px] text-info">
                Note: {{ payout.admin_note }}
              </div>
              <div v-if="payout.failure_reason" class="text-[11px] font-semibold text-error">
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
              size="md"
              class="font-extrabold uppercase"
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
          <div class="rounded-2xl border border-default bg-elevated/40 p-4 text-xs">
            <div class="text-muted">Destination Bank Account</div>
            <div class="mt-0.5 text-sm font-extrabold text-highlighted">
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
              size="lg"
              type="number"
              :min="ledger.minPayout"
              :max="ledger.availableBalance"
              step="100"
              class="w-full"
            />
          </UFormField>

          <!-- Quick Percentage Chips -->
          <div class="grid grid-cols-3 gap-2">
            <UButton
              type="button"
              size="md"
              color="neutral"
              variant="outline"
              label="25%"
              class="min-h-10 justify-center rounded-xl font-bold"
              @click="setWithdrawFraction(0.25)"
            />
            <UButton
              type="button"
              size="md"
              color="neutral"
              variant="outline"
              label="50%"
              class="min-h-10 justify-center rounded-xl font-bold"
              @click="setWithdrawFraction(0.5)"
            />
            <UButton
              type="button"
              size="md"
              color="primary"
              variant="soft"
              label="100% Max"
              class="min-h-10 justify-center rounded-xl font-bold"
              @click="withdrawForm.amount = ledger.availableBalance"
            />
          </div>

          <div class="grid grid-cols-2 gap-2.5 pt-2 sm:flex sm:justify-end">
            <UButton
              type="button"
              size="lg"
              color="neutral"
              variant="outline"
              label="Cancel"
              class="min-h-11 justify-center rounded-full px-4 font-bold"
              @click="showWithdrawModal = false"
            />
            <UButton
              type="submit"
              size="lg"
              color="success"
              variant="solid"
              icon="i-mdi-bank-transfer-out"
              label="Confirm Withdrawal"
              class="min-h-11 justify-center rounded-full px-6 font-extrabold"
              :loading="requestingPayout"
            />
          </div>
        </UForm>
      </template>
    </UModal>
  </div>
</template>
