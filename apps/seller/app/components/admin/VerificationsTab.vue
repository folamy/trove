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
  review_status: 'pending' | 'approved' | 'rejected'
  admin_note?: string | null
  created_at: string
  seller?: { business_name?: string | null; state?: string | null } | null
  owner?: { full_name?: string | null; email?: string | null } | null
}

const emit = defineEmits<{
  mutated: []
}>()

const { openSellerInspector } = useSellerInspector()
const formatPrice = (price: number) => usePriceFormatter(price)
const requestHeaders = useRequestHeaders(['cookie'])

const statusFilter = ref<'all' | 'pending' | 'approved' | 'rejected'>('pending')
const search = ref('')
const busyId = ref<string | null>(null)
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
  <div class="space-y-3">
    <!-- Filter & Search Toolbar -->
    <div
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-default bg-default p-3.5"
    >
      <div class="flex flex-wrap gap-1.5">
        <UButton
          v-for="st in ['pending', 'approved', 'rejected', 'all'] as const"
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
          size="md"
          icon="i-mdi-magnify"
          placeholder="Search business name, owner or email..."
          class="w-56 sm:w-64"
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
      v-if="filteredRequests.length === 0"
      class="rounded-2xl border border-default bg-default p-12 text-center text-xs text-muted"
    >
      No matching verification requests found.
    </div>

    <article
      v-for="req in filteredRequests"
      :key="req.id"
      class="space-y-3 rounded-2xl border border-default bg-default p-4 text-xs"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-sm font-bold text-highlighted">
              {{ req.seller?.business_name || 'Merchant Store' }}
            </span>
            <UBadge color="success" variant="soft" size="xs">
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
              size="xs"
              class="uppercase"
            >
              {{ req.review_status }}
            </UBadge>
          </div>

          <div class="text-muted">
            Owner: <strong>{{ req.owner?.full_name }}</strong> ({{ req.owner?.email }}) •
            {{ req.government_id_type }}:
            <span class="font-mono font-bold text-highlighted">{{ req.government_id_number }}</span>
            <span v-if="req.cac_number">
              • CAC: <span class="font-mono">{{ req.cac_number }}</span></span
            >
          </div>
          <div class="text-default">Address: {{ req.business_address }}</div>
          <div v-if="req.notes" class="text-muted">Notes: {{ req.notes }}</div>
        </div>

        <div class="flex flex-wrap gap-2">
          <UButton
            size="xs"
            color="neutral"
            variant="outline"
            icon="i-mdi-account-search-outline"
            label="Inspect Store"
            class="rounded-full"
            @click="openSellerInspector(req.seller_id)"
          />
          <template v-if="req.review_status === 'pending'">
            <UButton
              size="xs"
              color="success"
              variant="solid"
              icon="i-mdi-check-decagram"
              label="Approve & Verify"
              class="rounded-full font-bold"
              :loading="busyId === req.id"
              @click="reviewRequest(req.id, 'approved')"
            />
            <UButton
              size="xs"
              color="error"
              variant="outline"
              label="Reject"
              class="rounded-full"
              :loading="busyId === req.id"
              @click="reviewRequest(req.id, 'rejected')"
            />
          </template>
        </div>
      </div>

      <UInput
        v-if="req.review_status === 'pending'"
        v-model="reviewNotes[req.id]"
        size="sm"
        placeholder="Optional review note (shown to merchant if rejected)..."
        class="w-full"
      />
    </article>
  </div>
</template>
