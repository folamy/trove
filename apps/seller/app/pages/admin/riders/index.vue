<script setup lang="ts">
definePageMeta({
  middleware: ['admin-auth', 'reset-page-title'],
  layout: 'admin'
})

const supabase = useSupabaseClient<Database>()
const formatPrice = (price: number) => usePriceFormatter(price)

const activeTab = ref<'riders' | 'jobs' | 'payouts'>('riders')
const kycFilter = ref<'all' | 'pending' | 'verified' | 'rejected' | 'suspended'>('all')
const riderSearch = ref('')

const processingRiderId = ref<string | null>(null)
const rejectModalOpen = ref(false)
const rejectTargetRider = ref<{ id: string; full_name: string } | null>(null)
const rejectionReason = ref('')

const kycPreviewOpen = ref(false)
const kycPreviewLoading = ref(false)
const expandedDoc = ref<{ title: string; url: string; isPdf: boolean } | null>(null)
const kycPreviewData = ref<{
  fullName: string
  idType: string
  idNumber: string
  idDocUrl: string
  idDocDownloadUrl: string
  idDocIsPdf: boolean
  selfieUrl: string
  selfieDownloadUrl: string
} | null>(null)

const processingPayoutId = ref<string | null>(null)
const savingRates = ref(false)

const {
  data: fleetData,
  status,
  refresh
} = await useAsyncData(
  'admin-riders-fleet-hub',
  async () => {
    const [ridersRes, jobsRes, payoutsRes, settingsRes] = await Promise.all([
      supabase.from('riders').select('*').order('created_at', { ascending: false }),
      supabase
        .from('delivery_jobs')
        .select(
          'id, job_code, vertical, pickup_name, pickup_city, pickup_state, dropoff_name, dropoff_city, distance_km, required_vehicle, total_weight_kg, delivery_fee_ngn, rider_payout_ngn, status, created_at, riders(full_name, phone, plate_number)'
        )
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('rider_payouts')
        .select('*, riders(full_name, phone)')
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('platform_settings')
        .select(
          'rider_commission_percent, min_rider_payout_ngn, delivery_tricycle_surcharge_ngn, delivery_van_surcharge_ngn'
        )
        .eq('id', 1)
        .maybeSingle()
    ])

    return {
      riders: ridersRes.data ?? [],
      jobs: jobsRes.data ?? [],
      payouts: payoutsRes.data ?? [],
      settings: {
        riderCommissionPercent: Number(settingsRes.data?.rider_commission_percent ?? 15),
        minRiderPayoutNgn: Number(settingsRes.data?.min_rider_payout_ngn ?? 1000),
        tricycleSurchargeNgn: Number(settingsRes.data?.delivery_tricycle_surcharge_ngn ?? 3500),
        vanSurchargeNgn: Number(settingsRes.data?.delivery_van_surcharge_ngn ?? 10_000)
      }
    }
  },
  {
    default: () => ({
      riders: [],
      jobs: [],
      payouts: [],
      settings: {
        riderCommissionPercent: 15,
        minRiderPayoutNgn: 1000,
        tricycleSurchargeNgn: 3500,
        vanSurchargeNgn: 10_000
      }
    })
  }
)

const rateForm = reactive({
  riderCommissionPercent: fleetData.value.settings.riderCommissionPercent,
  minRiderPayoutNgn: fleetData.value.settings.minRiderPayoutNgn,
  tricycleSurchargeNgn: fleetData.value.settings.tricycleSurchargeNgn,
  vanSurchargeNgn: fleetData.value.settings.vanSurchargeNgn
})

watch(
  () => fleetData.value.settings,
  s => {
    rateForm.riderCommissionPercent = s.riderCommissionPercent
    rateForm.minRiderPayoutNgn = s.minRiderPayoutNgn
    rateForm.tricycleSurchargeNgn = s.tricycleSurchargeNgn
    rateForm.vanSurchargeNgn = s.vanSurchargeNgn
  }
)

const kpis = computed(() => ({
  totalRiders: fleetData.value.riders.length,
  pendingKyc: fleetData.value.riders.filter(r => r.kyc_status === 'pending').length,
  onlineNow: fleetData.value.riders.filter(r => r.is_online && r.kyc_status === 'verified').length,
  pendingPayouts: fleetData.value.payouts.filter(p => p.status === 'pending').length
}))

const filteredRiders = computed(() =>
  fleetData.value.riders.filter(r => {
    const matchesKyc = kycFilter.value === 'all' || r.kyc_status === kycFilter.value
    const q = riderSearch.value.trim().toLowerCase()
    const matchesSearch =
      !q ||
      r.full_name.toLowerCase().includes(q) ||
      r.phone.toLowerCase().includes(q) ||
      (r.plate_number ?? '').toLowerCase().includes(q) ||
      r.state.toLowerCase().includes(q) ||
      r.city.toLowerCase().includes(q)
    return matchesKyc && matchesSearch
  })
)
async function openKycDocuments(rider: (typeof fleetData.value.riders)[number]) {
  kycPreviewOpen.value = true
  kycPreviewLoading.value = true
  kycPreviewData.value = null
  expandedDoc.value = null

  const cleanName = rider.full_name.trim().replace(/\s+/g, '_') || 'rider'
  const idIsPdf = Boolean(rider.kyc_id_doc_url?.toLowerCase().includes('.pdf'))

  try {
    const [idViewRes, idDlRes, selfieViewRes, selfieDlRes] = await Promise.all([
      rider.kyc_id_doc_url
        ? supabase.storage.from('rider-kyc').createSignedUrl(rider.kyc_id_doc_url, 600)
        : Promise.resolve({ data: null }),
      rider.kyc_id_doc_url
        ? supabase.storage.from('rider-kyc').createSignedUrl(rider.kyc_id_doc_url, 600, {
            download: `${cleanName}_Gov_ID.${idIsPdf ? 'pdf' : 'jpg'}`
          })
        : Promise.resolve({ data: null }),
      rider.kyc_selfie_url
        ? supabase.storage.from('rider-kyc').createSignedUrl(rider.kyc_selfie_url, 600)
        : Promise.resolve({ data: null }),
      rider.kyc_selfie_url
        ? supabase.storage.from('rider-kyc').createSignedUrl(rider.kyc_selfie_url, 600, {
            download: `${cleanName}_Selfie.jpg`
          })
        : Promise.resolve({ data: null })
    ])

    kycPreviewData.value = {
      fullName: rider.full_name,
      idType: rider.kyc_id_type || 'Government ID',
      idNumber: rider.kyc_id_number || 'N/A',
      idDocUrl: idViewRes.data?.signedUrl ?? '',
      idDocDownloadUrl: idDlRes.data?.signedUrl ?? '',
      idDocIsPdf: idIsPdf,
      selfieUrl: selfieViewRes.data?.signedUrl ?? '',
      selfieDownloadUrl: selfieDlRes.data?.signedUrl ?? ''
    }
  } finally {
    kycPreviewLoading.value = false
  }
}

async function approveRiderKyc(riderId: string, fullName: string) {
  processingRiderId.value = riderId
  try {
    const now = new Date().toISOString()
    const { error } = await supabase
      .from('riders')
      .update({
        kyc_status: 'verified',
        kyc_rejection_reason: null,
        verified_at: now,
        updated_at: now
      })
      .eq('id', riderId)

    if (error) {
      throw error
    }
    notify({ message: `${fullName} is now KYC Verified!`, type: 'positive' })
    await refresh()
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not approve rider',
      type: 'negative'
    })
  } finally {
    processingRiderId.value = null
  }
}

function openRejectModal(rider: { id: string; full_name: string }) {
  rejectTargetRider.value = rider
  rejectionReason.value = ''
  rejectModalOpen.value = true
}

async function submitRejectKyc() {
  if (!rejectTargetRider.value) {
    return
  }
  processingRiderId.value = rejectTargetRider.value.id
  try {
    const now = new Date().toISOString()
    const { error } = await supabase
      .from('riders')
      .update({
        kyc_status: 'rejected',
        is_online: false,
        kyc_rejection_reason:
          rejectionReason.value.trim() || 'KYC documents were unclear. Please re-upload.',
        updated_at: now
      })
      .eq('id', rejectTargetRider.value.id)

    if (error) {
      throw error
    }
    rejectModalOpen.value = false
    notify({ message: 'Rider KYC rejected', type: 'warning' })
    await refresh()
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not reject rider',
      type: 'negative'
    })
  } finally {
    processingRiderId.value = null
  }
}
async function updatePayoutStatus(payoutId: string, action: 'disburse' | 'paid' | 'rejected') {
  processingPayoutId.value = payoutId
  try {
    const res = await $fetch<{
      ok: boolean
      transferId?: string | number
      transferStatus?: string
    }>('/api/admin/riders/payout', {
      method: 'POST',
      body: {
        payoutId,
        action
      }
    })

    if (action === 'disburse') {
      notify({
        message: `Flutterwave NUBAN transfer sent! Ref ID: #${res.transferId ?? 'OK'}`,
        type: 'positive'
      })
    } else if (action === 'paid') {
      notify({ message: 'Rider payout manually marked as Paid!', type: 'positive' })
    } else {
      notify({ message: 'Rider payout rejected & balance restored', type: 'warning' })
    }

    await refresh()
  } catch (error) {
    const msg =
      (error as { data?: { statusMessage?: string; message?: string } } | null)?.data
        ?.statusMessage ||
      (error as { data?: { message?: string } } | null)?.data?.message ||
      (error instanceof Error ? error.message : 'Failed to process rider payout')
    notify({
      message: msg,
      type: 'negative'
    })
  } finally {
    processingPayoutId.value = null
  }
}

async function saveFleetRates() {
  savingRates.value = true
  try {
    const { error } = await supabase
      .from('platform_settings')
      .update({
        rider_commission_percent: Number(rateForm.riderCommissionPercent),
        min_rider_payout_ngn: Number(rateForm.minRiderPayoutNgn),
        delivery_tricycle_surcharge_ngn: Number(rateForm.tricycleSurchargeNgn),
        delivery_van_surcharge_ngn: Number(rateForm.vanSurchargeNgn)
      })
      .eq('id', 1)

    if (error) {
      throw error
    }
    notify({ message: 'Fleet commission & heavy-load surcharges updated!', type: 'positive' })
    await refresh()
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not save fleet settings',
      type: 'negative'
    })
  } finally {
    savingRates.value = false
  }
}

const removeModalOpen = ref(false)
const removeTargetRider = ref<{
  id: string
  full_name: string
  kyc_id_doc_url?: string | null
  kyc_selfie_url?: string | null
} | null>(null)

async function toggleSuspendRider(rider: { id: string; full_name: string; kyc_status: string }) {
  const isSuspending = rider.kyc_status === 'verified'
  processingRiderId.value = rider.id
  try {
    const now = new Date().toISOString()
    const { error } = await supabase
      .from('riders')
      .update({
        kyc_status: isSuspending ? 'suspended' : 'verified',
        is_online: false,
        updated_at: now
      })
      .eq('id', rider.id)

    if (error) {
      throw error
    }
    notify({
      message: isSuspending
        ? `${rider.full_name} has been suspended from taking deliveries`
        : `${rider.full_name} has been reinstated!`,
      type: isSuspending ? 'warning' : 'positive'
    })
    await refresh()
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not update rider status',
      type: 'negative'
    })
  } finally {
    processingRiderId.value = null
  }
}

function openRemoveRiderModal(rider: {
  id: string
  full_name: string
  kyc_id_doc_url?: string | null
  kyc_selfie_url?: string | null
}) {
  removeTargetRider.value = rider
  removeModalOpen.value = true
}

async function confirmRemoveRider() {
  if (!removeTargetRider.value) {
    return
  }
  const target = removeTargetRider.value
  processingRiderId.value = target.id
  try {
    const [activeJobsRes, pendingPayoutsRes] = await Promise.all([
      supabase
        .from('delivery_jobs')
        .select('id', { count: 'exact', head: true })
        .eq('rider_id', target.id)
        .in('status', ['assigned', 'arrived_pickup', 'picked_up']),
      supabase
        .from('rider_payouts')
        .select('id', { count: 'exact', head: true })
        .eq('rider_id', target.id)
        .in('status', ['pending', 'processing'])
    ])

    if ((activeJobsRes.count ?? 0) > 0) {
      notify({
        message: 'Cannot remove rider while they have an active delivery in progress',
        type: 'warning'
      })
      return
    }

    if ((pendingPayoutsRes.count ?? 0) > 0) {
      notify({
        message: 'Settle or reject this rider’s pending payout request before removing them',
        type: 'warning'
      })
      return
    }

    const filesToDelete = [target.kyc_id_doc_url, target.kyc_selfie_url].filter((p): p is string =>
      Boolean(p)
    )
    if (filesToDelete.length > 0) {
      await supabase.storage.from('rider-kyc').remove(filesToDelete)
    }

    const { error } = await supabase.from('riders').delete().eq('id', target.id)
    if (error) {
      throw error
    }

    removeModalOpen.value = false
    notify({
      message: `${target.full_name} has been removed from the rider fleet`,
      type: 'warning'
    })
    await refresh()
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not remove rider',
      type: 'negative'
    })
  } finally {
    processingRiderId.value = null
  }
}

useSeoMeta({ title: 'Riders & Fleet — Trove Admin' })
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-6 p-4 pb-24 sm:p-6 lg:pb-8">
    <!-- Dark Executive Fleet & Dispatch Command Banner -->
    <section
      class="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7"
    >
      <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div class="space-y-1.5">
          <div class="flex flex-wrap items-center gap-2">
            <UBadge
              color="primary"
              variant="subtle"
              size="sm"
              icon="i-mdi-moped-outline"
              label="LOGISTICS & FLEET OPERATIONS"
              class="font-extrabold"
            />
            <UBadge
              v-if="kpis.pendingKyc + kpis.pendingPayouts > 0"
              color="warning"
              variant="solid"
              size="sm"
              :label="`${kpis.pendingKyc + kpis.pendingPayouts} pending action(s)`"
              class="font-extrabold"
            />
          </div>

          <h1 class="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Trove Riders & Fleet Dispatch
          </h1>
          <p class="max-w-xl text-xs text-slate-300 sm:text-sm">
            Screen Rider KYC documents, monitor live multi-vertical dispatches, and settle NUBAN
            withdrawals across Nigeria.
          </p>
        </div>

        <UButton
          size="lg"
          color="neutral"
          variant="ghost"
          icon="i-mdi-refresh"
          label="Sync Fleet"
          class="min-h-11 self-start rounded-2xl border border-white/25 bg-white/10 px-5 font-bold text-white hover:bg-white/20 sm:self-center"
          :loading="status === 'pending'"
          @click="refresh()"
        />
      </div>

      <!-- 4 Interactive Fleet KPI Cards Inside Dark Banner -->
      <div class="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
        <button
          type="button"
          class="cursor-pointer rounded-2xl border border-white/15 bg-white/5 p-3.5 text-left transition hover:border-primary/60 hover:bg-white/10 sm:p-4"
          @click="
            () => {
              activeTab = 'riders'
              kycFilter = 'all'
            }
          "
        >
          <div class="flex items-center justify-between text-xs font-semibold text-slate-300">
            <span>Total Riders</span>
            <UIcon name="i-mdi-account-group-outline" class="size-4" />
          </div>
          <div class="mt-1 text-2xl font-extrabold text-white">{{ kpis.totalRiders }}</div>
        </button>

        <button
          type="button"
          class="cursor-pointer rounded-2xl border border-white/15 bg-white/5 p-3.5 text-left transition hover:border-amber-400/60 hover:bg-white/10 sm:p-4"
          @click="
            () => {
              activeTab = 'riders'
              kycFilter = 'pending'
            }
          "
        >
          <div class="flex items-center justify-between text-xs font-semibold text-amber-300">
            <span>Pending KYC</span>
            <UIcon name="i-mdi-shield-account-outline" class="size-4" />
          </div>
          <div class="mt-1 text-2xl font-extrabold text-amber-400">{{ kpis.pendingKyc }}</div>
        </button>

        <button
          type="button"
          class="cursor-pointer rounded-2xl border border-white/15 bg-white/5 p-3.5 text-left transition hover:border-emerald-400/60 hover:bg-white/10 sm:p-4"
          @click="activeTab = 'jobs'"
        >
          <div class="flex items-center justify-between text-xs font-semibold text-emerald-300">
            <span>Online Now</span>
            <UIcon name="i-mdi-radar" class="size-4" />
          </div>
          <div class="mt-1 text-2xl font-extrabold text-emerald-400">{{ kpis.onlineNow }}</div>
        </button>

        <button
          type="button"
          class="cursor-pointer rounded-2xl border border-white/15 bg-white/5 p-3.5 text-left transition hover:border-sky-400/60 hover:bg-white/10 sm:p-4"
          @click="activeTab = 'payouts'"
        >
          <div class="flex items-center justify-between text-xs font-semibold text-sky-300">
            <span>Pending Payouts</span>
            <UIcon name="i-mdi-bank-transfer-out" class="size-4" />
          </div>
          <div class="mt-1 text-2xl font-extrabold text-sky-400">{{ kpis.pendingPayouts }}</div>
        </button>
      </div>
    </section>

    <!-- Navigation Pills -->
    <div class="flex flex-wrap gap-2 rounded-3xl border border-default bg-default p-3 shadow-2xs">
      <UButton
        size="md"
        :color="activeTab === 'riders' ? 'primary' : 'neutral'"
        :variant="activeTab === 'riders' ? 'solid' : 'ghost'"
        icon="i-mdi-account-badge-outline"
        :label="`Riders & KYC (${fleetData.riders.length})`"
        class="min-h-10 rounded-full px-4 font-bold"
        @click="activeTab = 'riders'"
      />
      <UButton
        size="md"
        :color="activeTab === 'jobs' ? 'primary' : 'neutral'"
        :variant="activeTab === 'jobs' ? 'solid' : 'ghost'"
        icon="i-mdi-moped-outline"
        :label="`Dispatch Board (${fleetData.jobs.length})`"
        class="min-h-10 rounded-full px-4 font-bold"
        @click="activeTab = 'jobs'"
      />
      <UButton
        size="md"
        :color="activeTab === 'payouts' ? 'primary' : 'neutral'"
        :variant="activeTab === 'payouts' ? 'solid' : 'ghost'"
        icon="i-mdi-wallet-outline"
        :label="`Payouts & Heavy-Load Rates (${kpis.pendingPayouts})`"
        class="min-h-10 rounded-full px-4 font-bold"
        @click="activeTab = 'payouts'"
      />
    </div>
    <!-- TAB 1: RIDERS & KYC COMPLIANCE -->
    <template v-if="activeTab === 'riders'">
      <div
        class="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-default bg-default p-4 shadow-2xs"
      >
        <div class="flex flex-wrap gap-1.5">
          <UButton
            v-for="st in ['all', 'pending', 'verified', 'rejected', 'suspended'] as const"
            :key="st"
            size="sm"
            :color="kycFilter === st ? 'primary' : 'neutral'"
            :variant="kycFilter === st ? 'solid' : 'outline'"
            :label="st.toUpperCase()"
            class="min-h-9 rounded-full px-3.5 font-bold"
            @click="kycFilter = st"
          />
        </div>

        <UInput
          v-model="riderSearch"
          size="md"
          icon="i-mdi-magnify"
          placeholder="Search name, phone, plate, state..."
          class="w-full sm:w-72"
        >
          <template v-if="riderSearch" #trailing>
            <UButton
              round
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-mdi-close"
              aria-label="Clear search"
              @click="riderSearch = ''"
            />
          </template>
        </UInput>
      </div>

      <div
        v-if="filteredRiders.length === 0"
        class="rounded-3xl border border-default bg-default p-12 text-center text-sm text-muted"
      >
        No riders match the selected filter.
      </div>

      <div v-else class="space-y-3">
        <article
          v-for="rider in filteredRiders"
          :key="rider.id"
          class="flex flex-col justify-between gap-4 rounded-3xl border border-default bg-default p-5 shadow-2xs lg:flex-row lg:items-center"
        >
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-base font-extrabold text-highlighted">{{ rider.full_name }}</span>
              <UBadge
                :color="
                  rider.kyc_status === 'verified'
                    ? 'success'
                    : rider.kyc_status === 'rejected'
                      ? 'error'
                      : 'warning'
                "
                variant="solid"
                size="xs"
                class="font-extrabold uppercase"
              >
                {{ rider.kyc_status }}
              </UBadge>
              <UBadge
                :color="rider.is_online ? 'success' : 'neutral'"
                variant="subtle"
                size="xs"
                :label="rider.is_online ? 'ONLINE' : 'OFFLINE'"
              />
              <UBadge color="info" variant="subtle" size="xs" class="font-bold uppercase">
                {{ rider.vehicle_type }}
                <template v-if="rider.plate_number"> • {{ rider.plate_number }}</template>
              </UBadge>
            </div>

            <div class="text-xs text-muted">
              {{ rider.phone }} • {{ rider.city }}, {{ rider.state }} • {{ rider.completed_trips }}
              trips
              <template v-if="rider.guarantor_name">
                • Guarantor: {{ rider.guarantor_name }} ({{ rider.guarantor_phone }})
              </template>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <UButton
              size="md"
              color="info"
              variant="soft"
              icon="i-mdi-card-account-details-outline"
              label="Inspect KYC"
              class="min-h-10 rounded-full px-4 font-bold"
              @click="openKycDocuments(rider)"
            />

            <!-- Pending / Rejected Onboarding Actions -->
            <template v-if="rider.kyc_status === 'pending' || rider.kyc_status === 'rejected'">
              <UButton
                size="md"
                color="success"
                variant="solid"
                icon="i-mdi-check-decagram"
                label="Approve"
                class="min-h-10 rounded-full px-4 font-extrabold"
                :loading="processingRiderId === rider.id"
                @click="approveRiderKyc(rider.id, rider.full_name)"
              />
              <UButton
                v-if="rider.kyc_status === 'pending'"
                size="md"
                color="error"
                variant="outline"
                label="Reject"
                class="min-h-10 rounded-full px-4 font-bold"
                @click="openRejectModal(rider)"
              />
            </template>

            <!-- Approved / Suspended Fleet Actions -->
            <template v-else>
              <UButton
                size="md"
                :color="rider.kyc_status === 'verified' ? 'warning' : 'success'"
                variant="soft"
                :icon="
                  rider.kyc_status === 'verified'
                    ? 'i-mdi-account-cancel-outline'
                    : 'i-mdi-account-check-outline'
                "
                :label="rider.kyc_status === 'verified' ? 'Suspend' : 'Reinstate'"
                class="min-h-10 rounded-full px-4 font-bold"
                :loading="processingRiderId === rider.id"
                @click="toggleSuspendRider(rider)"
              />
              <UButton
                size="md"
                color="error"
                variant="outline"
                icon="i-mdi-delete-outline"
                label="Remove"
                class="min-h-10 rounded-full px-4 font-bold"
                @click="openRemoveRiderModal(rider)"
              />
            </template>
          </div>
        </article>
      </div>
    </template>
    <!-- TAB 2: LIVE DISPATCH BOARD -->
    <template v-else-if="activeTab === 'jobs'">
      <div class="space-y-3">
        <article
          v-for="job in fleetData.jobs"
          :key="job.id"
          class="flex flex-col justify-between gap-3 rounded-3xl border border-default bg-default p-4 shadow-2xs sm:flex-row sm:items-center sm:p-5"
        >
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono text-sm font-extrabold text-highlighted">
                {{ job.job_code }}
              </span>
              <UBadge
                :color="job.vertical === 'kitchen' ? 'warning' : 'primary'"
                variant="subtle"
                size="xs"
                class="font-bold uppercase"
              >
                {{ job.vertical }}
              </UBadge>
              <UBadge
                :color="job.required_vehicle === 'motorcycle' ? 'neutral' : 'warning'"
                variant="soft"
                size="xs"
                class="font-bold uppercase"
              >
                {{ job.required_vehicle }} ({{ job.total_weight_kg }} kg)
              </UBadge>
              <UBadge
                :color="
                  job.status === 'delivered'
                    ? 'success'
                    : job.status === 'open'
                      ? 'warning'
                      : 'info'
                "
                variant="solid"
                size="xs"
                class="font-extrabold uppercase"
              >
                {{ job.status }}
              </UBadge>
            </div>
            <div class="text-xs text-muted">
              <strong>{{ job.pickup_name }}</strong> ({{ job.pickup_city }}, {{ job.pickup_state }})
              → <strong>{{ job.dropoff_name }}</strong> ({{ job.dropoff_city }})
            </div>
          </div>

          <div class="text-left sm:text-right">
            <div class="text-sm font-extrabold text-success">
              Rider: {{ formatPrice(Number(job.rider_payout_ngn)) }}
            </div>
            <div class="text-[11px] text-muted">
              Total Fee: {{ formatPrice(Number(job.delivery_fee_ngn)) }}
            </div>
          </div>
        </article>
      </div>
    </template>

    <!-- TAB 3: RIDER PAYOUTS & FLEET SURCHARGE SETTINGS -->
    <template v-else>
      <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <!-- Left (7 cols): Rider Withdrawal Requests -->
        <div class="space-y-3 lg:col-span-7">
          <h2 class="text-base font-extrabold text-highlighted">Rider Withdrawal Requests</h2>

          <div
            v-if="fleetData.payouts.length === 0"
            class="rounded-3xl border border-default bg-default p-10 text-center text-xs text-muted"
          >
            No rider withdrawal requests yet.
          </div>

          <article
            v-for="p in fleetData.payouts"
            :key="p.id"
            class="flex flex-col justify-between gap-3 rounded-3xl border border-default bg-default p-4 shadow-2xs sm:flex-row sm:items-center"
          >
            <div class="space-y-1 text-xs">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono font-extrabold text-highlighted">{{ p.reference }}</span>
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
                  variant="solid"
                  size="xs"
                  class="font-extrabold uppercase"
                >
                  {{ p.status }}
                </UBadge>
                <span v-if="p.flw_transfer_id" class="font-mono text-[11px] font-bold text-primary">
                  FLW #{{ p.flw_transfer_id }}
                </span>
              </div>

              <div class="font-bold text-default">
                {{ (p.riders as { full_name?: string } | null)?.full_name }} • {{ p.bank_name }} (
                {{ p.account_number }} — {{ p.account_name }})
              </div>

              <div v-if="p.failure_reason" class="text-[11px] font-semibold text-error">
                Last Error: {{ p.failure_reason }}
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <span class="mr-1 text-base font-extrabold text-highlighted">
                {{ formatPrice(Number(p.amount)) }}
              </span>

              <template v-if="p.status === 'pending' || p.status === 'rejected'">
                <UButton
                  size="sm"
                  color="primary"
                  variant="solid"
                  icon="i-mdi-bank-transfer-out"
                  label="Disburse (FLW)"
                  class="min-h-9 rounded-full px-3.5 font-extrabold"
                  :loading="processingPayoutId === p.id"
                  :disabled="processingPayoutId !== null"
                  @click="updatePayoutStatus(p.id, 'disburse')"
                />
                <UButton
                  size="sm"
                  color="success"
                  variant="soft"
                  label="Mark Paid"
                  class="min-h-9 rounded-full px-3 font-bold"
                  :loading="processingPayoutId === p.id"
                  :disabled="processingPayoutId !== null"
                  @click="updatePayoutStatus(p.id, 'paid')"
                />
                <UButton
                  v-if="p.status === 'pending'"
                  size="sm"
                  color="error"
                  variant="outline"
                  label="Reject"
                  class="min-h-9 rounded-full px-3 font-bold"
                  :loading="processingPayoutId === p.id"
                  :disabled="processingPayoutId !== null"
                  @click="updatePayoutStatus(p.id, 'rejected')"
                />
              </template>
            </div>
          </article>
        </div>

        <!-- Right (5 cols): Commission & Heavy-Load Vehicle Surcharges -->
        <form
          class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-2xs lg:col-span-5"
          @submit.prevent="saveFleetRates"
        >
          <h2 class="text-base font-extrabold text-highlighted">
            Rider Commission & Heavy-Load Surcharges
          </h2>

          <UFormField label="Platform Rider Commission (%)">
            <UInput
              v-model.number="rateForm.riderCommissionPercent"
              size="lg"
              type="number"
              min="0"
              max="50"
              step="0.5"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Minimum Rider Payout (NGN)">
            <UInput
              v-model.number="rateForm.minRiderPayoutNgn"
              size="lg"
              type="number"
              min="500"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Tricycle / Keke Heavy Surcharge (15–120 kg, NGN)">
            <UInput
              v-model.number="rateForm.tricycleSurchargeNgn"
              size="lg"
              type="number"
              min="0"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Mini Van Heavy Surcharge (>120 kg, NGN)">
            <UInput
              v-model.number="rateForm.vanSurchargeNgn"
              size="lg"
              type="number"
              min="0"
              class="w-full"
            />
          </UFormField>

          <UButton
            type="submit"
            block
            size="lg"
            color="primary"
            variant="solid"
            label="Save Fleet Rates"
            class="min-h-11 rounded-2xl font-extrabold"
            :loading="savingRates"
          />
        </form>
      </div>
    </template>
    <!-- KYC Document Viewer Modal (With Expand Zoom & Download) -->
    <UModal
      v-model:open="kycPreviewOpen"
      :title="`KYC Verification • ${kycPreviewData?.fullName ?? ''}`"
      :ui="{ content: 'sm:max-w-3xl' }"
    >
      <template #body>
        <div v-if="kycPreviewLoading" class="space-y-3">
          <USkeleton class="h-56 rounded-2xl" />
          <USkeleton class="h-56 rounded-2xl" />
        </div>

        <!-- Expanded Full-Width Inspection View -->
        <div v-else-if="expandedDoc" class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <UButton
              size="sm"
              color="neutral"
              variant="outline"
              icon="i-mdi-arrow-left"
              label="Back to Side-by-Side"
              class="rounded-full font-bold"
              @click="expandedDoc = null"
            />
            <span class="text-xs font-extrabold text-highlighted">{{ expandedDoc.title }}</span>
            <UButton
              :href="expandedDoc.url"
              target="_blank"
              rel="noopener noreferrer"
              size="sm"
              color="primary"
              variant="soft"
              icon="i-mdi-open-in-new"
              label="Open in New Tab"
              class="rounded-full font-bold"
            />
          </div>

          <div class="overflow-auto rounded-2xl border border-default bg-slate-950/95 p-2">
            <iframe
              v-if="expandedDoc.isPdf"
              :src="expandedDoc.url"
              class="h-[70vh] w-full rounded-xl bg-white"
            />
            <img
              v-else
              :src="expandedDoc.url"
              :alt="expandedDoc.title"
              class="mx-auto max-h-[75vh] w-auto object-contain"
            />
          </div>
        </div>

        <!-- Side-by-Side KYC Comparison View -->
        <div v-else-if="kycPreviewData" class="space-y-4 text-xs">
          <div
            class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-default bg-elevated/40 p-3.5"
          >
            <div>
              <span class="text-muted">Submitted ID: </span>
              <strong class="text-highlighted">{{ kycPreviewData.idType }}</strong>
              <span class="mx-1.5 text-muted">•</span>
              <span class="font-mono font-extrabold text-primary">{{
                kycPreviewData.idNumber
              }}</span>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <!-- Government ID Card -->
            <div class="space-y-2 rounded-2xl border border-default bg-default p-3">
              <div class="flex items-center justify-between gap-2">
                <span class="font-extrabold text-highlighted">Government ID Document</span>
                <div v-if="kycPreviewData.idDocUrl" class="flex items-center gap-1">
                  <UButton
                    size="xs"
                    color="primary"
                    variant="soft"
                    icon="i-mdi-magnify-plus-outline"
                    label="Expand"
                    class="rounded-full font-bold"
                    @click="
                      expandedDoc = {
                        title: `${kycPreviewData.idType} (${kycPreviewData.idNumber})`,
                        url: kycPreviewData.idDocUrl,
                        isPdf: kycPreviewData.idDocIsPdf
                      }
                    "
                  />
                  <UButton
                    v-if="kycPreviewData.idDocDownloadUrl"
                    :href="kycPreviewData.idDocDownloadUrl"
                    download
                    size="xs"
                    color="neutral"
                    variant="outline"
                    icon="i-mdi-download"
                    aria-label="Download Government ID"
                    class="rounded-full"
                  />
                </div>
              </div>

              <div
                v-if="kycPreviewData.idDocUrl"
                class="group relative cursor-zoom-in overflow-hidden rounded-xl border border-default bg-elevated/30"
                @click="
                  expandedDoc = {
                    title: `${kycPreviewData.idType} (${kycPreviewData.idNumber})`,
                    url: kycPreviewData.idDocUrl,
                    isPdf: kycPreviewData.idDocIsPdf
                  }
                "
              >
                <div
                  v-if="kycPreviewData.idDocIsPdf"
                  class="flex h-60 flex-col items-center justify-center gap-2 p-4 text-center"
                >
                  <UIcon name="i-mdi-file-pdf-box" class="size-12 text-error" />
                  <span class="font-bold text-highlighted">PDF Identity Document</span>
                  <span class="text-[11px] text-primary underline">Tap to expand & read</span>
                </div>
                <img
                  v-else
                  :src="kycPreviewData.idDocUrl"
                  alt="Government ID"
                  class="h-60 w-full object-contain transition group-hover:scale-[1.02]"
                />
              </div>
              <div v-else class="flex h-60 items-center justify-center text-muted">
                No ID document uploaded
              </div>
            </div>

            <!-- Rider Selfie Card -->
            <div class="space-y-2 rounded-2xl border border-default bg-default p-3">
              <div class="flex items-center justify-between gap-2">
                <span class="font-extrabold text-highlighted">Rider Face Selfie</span>
                <div v-if="kycPreviewData.selfieUrl" class="flex items-center gap-1">
                  <UButton
                    size="xs"
                    color="primary"
                    variant="soft"
                    icon="i-mdi-magnify-plus-outline"
                    label="Expand"
                    class="rounded-full font-bold"
                    @click="
                      expandedDoc = {
                        title: `Rider Selfie • ${kycPreviewData.fullName}`,
                        url: kycPreviewData.selfieUrl,
                        isPdf: false
                      }
                    "
                  />
                  <UButton
                    v-if="kycPreviewData.selfieDownloadUrl"
                    :href="kycPreviewData.selfieDownloadUrl"
                    download
                    size="xs"
                    color="neutral"
                    variant="outline"
                    icon="i-mdi-download"
                    aria-label="Download Rider Selfie"
                    class="rounded-full"
                  />
                </div>
              </div>

              <div
                v-if="kycPreviewData.selfieUrl"
                class="group relative cursor-zoom-in overflow-hidden rounded-xl border border-default bg-elevated/30"
                @click="
                  expandedDoc = {
                    title: `Rider Selfie • ${kycPreviewData.fullName}`,
                    url: kycPreviewData.selfieUrl,
                    isPdf: false
                  }
                "
              >
                <img
                  :src="kycPreviewData.selfieUrl"
                  alt="Rider Selfie"
                  class="h-60 w-full object-contain transition group-hover:scale-[1.02]"
                />
              </div>
              <div v-else class="flex h-60 items-center justify-center text-muted">
                No selfie uploaded
              </div>
            </div>
          </div>
        </div>
      </template>
    </UModal>

    <!-- Reject KYC Modal -->
    <UModal
      v-model:open="rejectModalOpen"
      :title="`Reject KYC • ${rejectTargetRider?.full_name ?? ''}`"
    >
      <template #body>
        <form class="space-y-4" @submit.prevent="submitRejectKyc">
          <UFormField label="Rejection Reason (Shown to Rider)">
            <UTextarea
              v-model="rejectionReason"
              :rows="3"
              placeholder="e.g., Government ID photo is blurry or plate number does not match."
              class="w-full"
            />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton
              type="button"
              color="neutral"
              variant="outline"
              label="Cancel"
              @click="rejectModalOpen = false"
            />
            <UButton
              type="submit"
              color="error"
              variant="solid"
              label="Confirm Rejection"
              :loading="processingRiderId !== null"
            />
          </div>
        </form>
      </template>
    </UModal>
    <!-- Remove Rider Confirmation Modal -->
    <UModal
      v-model:open="removeModalOpen"
      :title="`Remove Rider • ${removeTargetRider?.full_name ?? ''}`"
    >
      <template #body>
        <div class="space-y-4">
          <p class="text-xs leading-relaxed text-muted sm:text-sm">
            Are you sure you want to permanently remove
            <strong class="text-highlighted">{{ removeTargetRider?.full_name }}</strong> from the
            Trove Riders fleet? They will lose access to the dispatch radar immediately.
          </p>

          <div class="flex justify-end gap-2">
            <UButton
              type="button"
              color="neutral"
              variant="outline"
              label="Cancel"
              @click="removeModalOpen = false"
            />
            <UButton
              type="button"
              color="error"
              variant="solid"
              icon="i-mdi-delete-outline"
              label="Remove Rider"
              :loading="processingRiderId !== null"
              @click="confirmRemoveRider"
            />
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
