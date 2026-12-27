<script setup lang="ts">
interface VerificationRequestItem {
  id: string
  seller_id: string
  amount_paid: number
  tx_ref: string
  cac_number?: string | null
  government_id_type: string
  government_id_number: string
  business_address: string
  notes?: string | null
  id_document_url?: string | null
  review_status: 'pending' | 'approved' | 'rejected'
  admin_note?: string | null
  created_at: string
  seller?: { business_name?: string | null; state?: string | null } | null
  owner?: { full_name?: string | null; email?: string | null } | null
}

const emit = defineEmits<{
  mutated: []
}>()

const supabase = useSupabaseClient<Database>()
const { openSellerInspector } = useSellerInspector()
const formatPrice = (price: number) => usePriceFormatter(price)
const requestHeaders = useRequestHeaders(['cookie'])

const statusFilter = ref<'all' | 'pending' | 'approved' | 'rejected'>('pending')
const search = ref('')
const busyId = ref<string | null>(null)
const openingDocId = ref<string | null>(null)
const reviewNotes = reactive<Record<string, string>>({})

const {
  data: requests,
  status,
  refresh
} = await useAsyncData<VerificationRequestItem[]>(
  'admin-verifications',
  () => $fetch<VerificationRequestItem[]>('/api/admin/verifications', { headers: requestHeaders }),
  { default: () => [] }
)

const kycStats = computed(() => {
  const list = requests.value
  return {
    pendingCount: list.filter(r => r.review_status === 'pending').length,
    approvedCount: list.filter(r => r.review_status === 'approved').length,
    rejectedCount: list.filter(r => r.review_status === 'rejected').length
  }
})

const filteredRequests = computed(() => {
  const q = search.value.trim().toLowerCase()

  return requests.value.filter(r => {
    if (statusFilter.value !== 'all' && r.review_status !== statusFilter.value) {
      return false
    }

    if (!q) {
      return true
    }

    return (
      (r.seller?.business_name ?? '').toLowerCase().includes(q) ||
      (r.owner?.full_name ?? '').toLowerCase().includes(q) ||
      (r.owner?.email ?? '').toLowerCase().includes(q) ||
      (r.cac_number ?? '').toLowerCase().includes(q) ||
      r.tx_ref.toLowerCase().includes(q)
    )
  })
})

async function openIdDocument(req: VerificationRequestItem) {
  if (!req.id_document_url) {
    return
  }

  openingDocId.value = req.id_document_url
  try {
    if (req.id_document_url.startsWith('http')) {
      window.open(req.id_document_url, '_blank', 'noopener,noreferrer')
      return
    }

    const { data, error } = await supabase.storage
      .from('kyc-documents')
      .createSignedUrl(req.id_document_url, 600)

    if (error || !data?.signedUrl) {
      throw error || new Error('Could not generate signed URL')
    }

    window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Unable to open ID document',
      type: 'negative'
    })
  } finally {
    openingDocId.value = null
  }
}

async function reviewRequest(id: string, decision: 'approved' | 'rejected') {
  busyId.value = id
  try {
    await $fetch(`/api/admin/verifications/${id}`, {
      method: 'PATCH',
      body: { decision, adminNote: reviewNotes[id] || '' }
    })
    notify({
      message: decision === 'approved' ? 'Merchant verified!' : 'Verification rejected',
      type: decision === 'approved' ? 'positive' : 'info'
    })
    await refresh()
    emit('mutated')
  } catch (error) {
    notify({ message: error instanceof Error ? error.message : 'Review failed', type: 'negative' })
  } finally {
    busyId.value = null
  }
}
</script>
<template>
  <div class="space-y-4">
    <!-- 3 Interactive KYC Queue KPI Cards -->
    <div class="grid grid-cols-3 gap-2.5 sm:gap-4">
      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-warning/60"
        @click="statusFilter = 'pending'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Awaiting Review</span>
          <UIcon name="i-mdi-clock-outline" class="size-4 text-warning" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-warning sm:text-2xl">
          {{ kycStats.pendingCount }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-success/60"
        @click="statusFilter = 'approved'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Approved</span>
          <UIcon name="i-mdi-check-decagram" class="size-4 text-success" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-success sm:text-2xl">
          {{ kycStats.approvedCount }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-error/60"
        @click="statusFilter = 'rejected'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Rejected</span>
          <UIcon name="i-mdi-close-circle-outline" class="size-4 text-error" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-error sm:text-2xl">
          {{ kycStats.rejectedCount }}
        </div>
      </button>
    </div>

    <!-- Filter & Search Toolbar -->
    <div
      class="flex flex-col justify-between gap-3 rounded-3xl border border-default bg-default p-4 shadow-xs lg:flex-row lg:items-center"
    >
      <div class="flex flex-wrap gap-2">
        <UButton
          v-for="st in ['pending', 'approved', 'rejected', 'all'] as const"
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
          placeholder="Search business name, owner or email..."
          class="min-w-0 flex-1 sm:w-68 sm:flex-initial"
        />
        <UButton
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          aria-label="Refresh verifications"
          class="min-h-10 min-w-10 justify-center rounded-xl"
          :loading="status === 'pending'"
          @click="refresh()"
        />
      </div>
    </div>
    <!-- Empty State -->
    <div
      v-if="filteredRequests.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-3xl border border-default bg-default p-14 text-center shadow-xs"
    >
      <UIcon name="i-mdi-shield-check-outline" class="size-11 text-muted" />
      <div class="text-base font-extrabold text-highlighted">No matching verification requests</div>
      <p class="text-xs text-muted">Switch status tabs above or clear your search filter.</p>
    </div>

    <!-- KYC Verification Cards -->
    <article
      v-for="req in filteredRequests"
      :key="req.id"
      class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs transition hover:border-primary/40 sm:p-5"
    >
      <div class="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div class="space-y-2.5">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-base font-extrabold text-highlighted sm:text-lg">
              {{ req.seller?.business_name || 'Merchant Store' }}
            </span>
            <UBadge color="success" variant="soft" size="sm" class="font-bold">
              Paid {{ formatPrice(Number(req.amount_paid)) }}
            </UBadge>
            <UBadge
              :color="
                req.review_status === 'approved'
                  ? 'success'
                  : req.review_status === 'rejected'
                    ? 'error'
                    : 'warning'
              "
              variant="subtle"
              size="sm"
              class="font-extrabold uppercase"
            >
              {{ req.review_status }}
            </UBadge>
          </div>

          <!-- Structured Credential Box -->
          <div class="space-y-1 rounded-2xl border border-default bg-elevated/40 p-3.5 text-xs">
            <div class="text-muted">
              Owner: <strong class="text-highlighted">{{ req.owner?.full_name }}</strong> ({{
                req.owner?.email
              }})
            </div>
            <div class="text-muted">
              {{ req.government_id_type }}:
              <span class="font-mono font-bold text-highlighted">{{
                req.government_id_number
              }}</span>
              <span v-if="req.cac_number">
                • CAC: <span class="font-mono font-semibold">{{ req.cac_number }}</span>
              </span>
            </div>
            <div class="text-default">
              Address: <strong class="text-highlighted">{{ req.business_address }}</strong>
            </div>
            <div v-if="req.notes" class="pt-1 text-muted italic">Notes: {{ req.notes }}</div>
          </div>
        </div>

        <!-- Touch-Friendly Action Controls -->
        <div class="flex flex-wrap items-center gap-2">
          <UButton
            v-if="req.id_document_url"
            size="md"
            color="info"
            variant="soft"
            icon="i-mdi-file-document-outline"
            label="View ID Document"
            class="min-h-10 rounded-full px-4 font-bold"
            :loading="openingDocId === req.id_document_url"
            @click="openIdDocument(req)"
          />
          <UButton
            size="md"
            color="neutral"
            variant="outline"
            icon="i-mdi-account-search-outline"
            label="Inspect Store"
            class="min-h-10 rounded-full px-4 font-bold"
            @click="openSellerInspector(req.seller_id)"
          />
          <template v-if="req.review_status === 'pending'">
            <UButton
              size="md"
              color="success"
              variant="solid"
              icon="i-mdi-check-decagram"
              label="Approve & Verify"
              class="min-h-10 rounded-full px-4 font-extrabold"
              :loading="busyId === req.id"
              @click="reviewRequest(req.id, 'approved')"
            />
            <UButton
              size="md"
              color="error"
              variant="outline"
              label="Reject"
              class="min-h-10 rounded-full px-4 font-bold"
              :loading="busyId === req.id"
              @click="reviewRequest(req.id, 'rejected')"
            />
          </template>
        </div>
      </div>

      <UInput
        v-if="req.review_status === 'pending'"
        v-model="reviewNotes[req.id]"
        size="md"
        placeholder="Optional review note (shown to merchant if rejected)..."
        class="w-full"
      />
    </article>
  </div>
</template>
