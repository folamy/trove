<script setup lang="ts">
definePageMeta({
  middleware: 'rider-auth'
})
type NigerianBankCode = (typeof NIGERIAN_BANKS)[number]['code']

const supabase = useSupabaseClient()
const toast = useToast()
const { uid, riderProfile, refresh: refreshRider } = useRiderProfile()
const formatPrice = (price: number) => usePriceFormatter(price)

const savingBank = ref(false)
const showWithdrawModal = ref(false)
const withdrawAmount = ref(0)
const requestingPayout = ref(false)

const bankForm = reactive<{
  bankCode: NigerianBankCode | undefined
  accountNumber: string
  accountName: string
}>({
  bankCode: (riderProfile.value?.payout_bank_code as NigerianBankCode | null) || undefined,
  accountNumber: riderProfile.value?.payout_account_number ?? '',
  accountName: riderProfile.value?.payout_account_name ?? ''
})

const bankSelectItems = NIGERIAN_BANKS.map(b => ({ label: b.label, value: b.code }))

const hasSavedBank = computed(() =>
  Boolean(
    riderProfile.value?.payout_bank_name &&
    riderProfile.value?.payout_account_number &&
    riderProfile.value?.payout_account_name
  )
)

const {
  data: walletData,
  status,
  refresh
} = await useAsyncData(
  () => `rider-wallet-${uid.value ?? 'none'}`,
  async () => {
    if (!uid.value) {
      return { minPayout: 1000, settledTotal: 0, availableBalance: 0, recentJobs: [], payouts: [] }
    }

    const [settingsRes, jobsRes, payoutsRes] = await Promise.all([
      supabase.from('platform_settings').select('min_rider_payout_ngn').eq('id', 1).maybeSingle(),
      supabase
        .from('delivery_jobs')
        .select('id, job_code, vertical, pickup_name, dropoff_city, rider_payout_ngn, delivered_at')
        .eq('rider_id', uid.value)
        .eq('status', 'delivered')
        .order('delivered_at', { ascending: false })
        .limit(30),
      supabase
        .from('rider_payouts')
        .select('*')
        .eq('rider_id', uid.value)
        .order('created_at', { ascending: false })
        .limit(20)
    ])

    const minPayout = Number(settingsRes.data?.min_rider_payout_ngn ?? 1000)
    const jobs = jobsRes.data ?? []
    const payouts = payoutsRes.data ?? []

    const settledTotal = jobs.reduce((sum, j) => sum + Number(j.rider_payout_ngn ?? 0), 0)
    const lockedPayouts = payouts
      .filter(p => ['pending', 'processing', 'paid'].includes(p.status))
      .reduce((sum, p) => sum + Number(p.amount ?? 0), 0)

    return {
      minPayout,
      settledTotal,
      availableBalance: Math.max(0, settledTotal - lockedPayouts),
      recentJobs: jobs,
      payouts
    }
  },
  {
    default: () => ({
      minPayout: 1000,
      settledTotal: 0,
      availableBalance: 0,
      recentJobs: [],
      payouts: []
    }),
    watch: [uid]
  }
)

async function handleSaveBank() {
  if (!uid.value) {
    return
  }
  const selectedBank = NIGERIAN_BANKS.find(b => b.code === bankForm.bankCode)
  if (
    !selectedBank ||
    bankForm.accountNumber.trim().length !== 10 ||
    !bankForm.accountName.trim()
  ) {
    toast.add({
      title: 'Select your Nigerian bank and enter a valid 10-digit NUBAN account',
      color: 'warning'
    })
    return
  }

  savingBank.value = true
  try {
    const { error } = await supabase
      .from('riders')
      .update({
        payout_bank_name: selectedBank.label,
        payout_bank_code: selectedBank.code,
        payout_account_number: bankForm.accountNumber.trim(),
        payout_account_name: bankForm.accountName.trim()
      })
      .eq('id', uid.value)

    if (error) {
      throw error
    }
    await refreshRider()
    toast.add({ title: 'Payout bank account saved!', color: 'success' })
  } catch (error) {
    toast.add({
      title: error instanceof Error ? error.message : 'Could not save bank account',
      color: 'error'
    })
  } finally {
    savingBank.value = false
  }
}

function openWithdraw() {
  withdrawAmount.value = walletData.value.availableBalance
  showWithdrawModal.value = true
}

async function submitWithdrawal() {
  if (!riderProfile.value?.payout_bank_name || !riderProfile.value?.payout_account_number) {
    return
  }
  requestingPayout.value = true
  try {
    const { error } = await supabase.rpc('request_rider_payout', {
      p_amount: Number(withdrawAmount.value),
      p_bank_name: riderProfile.value.payout_bank_name,
      p_bank_code: riderProfile.value.payout_bank_code ?? '',
      p_account_number: riderProfile.value.payout_account_number,
      p_account_name: riderProfile.value.payout_account_name ?? ''
    })
    if (error) {
      throw error
    }
    showWithdrawModal.value = false
    toast.add({
      title: `Withdrawal request for ${formatPrice(Number(withdrawAmount.value))} submitted!`,
      color: 'success'
    })
    await refresh()
  } catch (error) {
    toast.add({
      title: error instanceof Error ? error.message : 'Withdrawal failed',
      color: 'error'
    })
  } finally {
    requestingPayout.value = false
  }
}
</script>
<template>
  <div class="space-y-5">
    <!-- Rider Wallet Hero -->
    <section class="space-y-4 rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-6">
      <div class="flex items-start justify-between gap-3">
        <div>
          <UBadge
            color="success"
            variant="subtle"
            size="xs"
            label="AVAILABLE RIDER BALANCE"
            class="font-extrabold"
          />
          <div class="font-display mt-1.5 text-3xl font-extrabold tracking-tight sm:text-4xl">
            {{ formatPrice(walletData.availableBalance) }}
          </div>
          <p class="mt-1 text-xs text-slate-300">
            {{ riderProfile?.completed_trips ?? 0 }} completed trips • Min payout
            <strong>{{ formatPrice(walletData.minPayout) }}</strong>
          </p>
        </div>

        <UButton
          round
          size="md"
          color="neutral"
          variant="ghost"
          icon="i-mdi-refresh"
          aria-label="Refresh wallet"
          class="min-h-10 min-w-10 justify-center border border-white/20 bg-white/10 text-white"
          :loading="status === 'pending'"
          @click="refresh()"
        />
      </div>

      <UButton
        block
        size="xl"
        color="success"
        variant="solid"
        icon="i-mdi-bank-transfer-out"
        label="Withdraw to Nigerian Bank"
        class="min-h-12 rounded-2xl font-extrabold"
        :disabled="walletData.availableBalance < walletData.minPayout || !hasSavedBank"
        @click="openWithdraw"
      />
    </section>

    <!-- Nigerian NUBAN Bank Account Form -->
    <section class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-xs">
      <div class="flex items-center justify-between">
        <h2 class="text-base font-extrabold text-highlighted">Payout Bank Account</h2>
        <UBadge
          :color="hasSavedBank ? 'success' : 'warning'"
          variant="subtle"
          size="xs"
          :label="hasSavedBank ? 'Saved' : 'Required'"
        />
      </div>

      <form class="space-y-3.5" @submit.prevent="handleSaveBank">
        <UFormField label="Select Nigerian Bank *">
          <USelectMenu
            v-model="bankForm.bankCode"
            size="lg"
            :items="bankSelectItems"
            value-key="value"
            placeholder="Search bank..."
            class="w-full"
          />
        </UFormField>

        <UFormField label="10-Digit Account Number (NUBAN) *">
          <UInput
            v-model="bankForm.accountNumber"
            size="lg"
            maxlength="10"
            inputmode="numeric"
            placeholder="0123456789"
            class="w-full font-mono"
          />
        </UFormField>

        <UFormField label="Account Holder Name *">
          <UInput
            v-model="bankForm.accountName"
            size="lg"
            placeholder="Full legal account name"
            class="w-full"
          />
        </UFormField>

        <UButton
          type="submit"
          block
          size="lg"
          color="primary"
          variant="solid"
          label="Save Bank Details"
          class="min-h-11 rounded-2xl font-extrabold"
          :loading="savingBank"
        />
      </form>
    </section>
    <!-- Recent Completed Trips -->
    <section class="space-y-3 rounded-3xl border border-default bg-default p-5 shadow-xs">
      <h2 class="text-base font-extrabold text-highlighted">Recent Completed Trips</h2>

      <div v-if="walletData.recentJobs.length === 0" class="py-8 text-center text-xs text-muted">
        Completed PIN-verified deliveries will appear here.
      </div>

      <div v-else class="divide-y divide-default">
        <div
          v-for="job in walletData.recentJobs"
          :key="job.id"
          class="flex items-center justify-between gap-3 py-3 text-xs"
        >
          <div class="min-w-0">
            <div class="truncate font-extrabold text-highlighted">
              {{ job.pickup_name }} → {{ job.dropoff_city }}
            </div>
            <div class="text-muted">
              {{ job.job_code }}
              <template v-if="job.delivered_at">
                • {{ new Date(job.delivered_at).toLocaleDateString('en-NG') }}
              </template>
            </div>
          </div>
          <span class="shrink-0 text-sm font-extrabold text-success">
            +{{ formatPrice(Number(job.rider_payout_ngn)) }}
          </span>
        </div>
      </div>
    </section>

    <!-- Withdrawal Modal -->
    <UModal v-model:open="showWithdrawModal" title="Withdraw Rider Earnings">
      <template #body>
        <form class="space-y-4" @submit.prevent="submitWithdrawal">
          <div class="rounded-2xl border border-default bg-elevated/40 p-3.5 text-xs">
            <div class="text-muted">Destination Account</div>
            <div class="font-extrabold text-highlighted">
              {{ riderProfile?.payout_bank_name }} • {{ riderProfile?.payout_account_number }}
            </div>
          </div>

          <UFormField
            :label="`Withdrawal Amount (Min: ${formatPrice(walletData.minPayout)} • Max: ${formatPrice(walletData.availableBalance)}) *`"
          >
            <UInput
              v-model.number="withdrawAmount"
              size="lg"
              type="number"
              :min="walletData.minPayout"
              :max="walletData.availableBalance"
              step="100"
              class="w-full"
            />
          </UFormField>

          <div class="grid grid-cols-2 gap-2.5 pt-2">
            <UButton
              type="button"
              size="lg"
              color="neutral"
              variant="outline"
              label="Cancel"
              class="min-h-11 justify-center rounded-2xl font-bold"
              @click="showWithdrawModal = false"
            />
            <UButton
              type="submit"
              size="lg"
              color="success"
              variant="solid"
              icon="i-mdi-bank-transfer-out"
              label="Confirm Payout"
              class="min-h-11 justify-center rounded-2xl font-extrabold"
              :loading="requestingPayout"
            />
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
