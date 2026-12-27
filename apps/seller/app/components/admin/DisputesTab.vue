<script setup lang="ts">
interface DisputeRow {
  id: string
  order_id: string
  buyer_id: string
  seller_id: string
  reason: string
  description: string
  status: string
  created_at: string
  sellers?: { business_name?: string | null } | null
  profiles?: { full_name?: string | null; email?: string | null } | null
}

const emit = defineEmits<{
  mutated: []
}>()

const { openSellerInspector } = useSellerInspector()
const requestHeaders = useRequestHeaders(['cookie'])

const statusFilter = ref<'all' | 'open' | 'escalated' | 'resolved'>('all')
const search = ref('')
const busyId = ref<string | null>(null)
const adminNotes = reactive<Record<string, string>>({})

const {
  data: disputes,
  status,
  refresh
} = await useAsyncData<DisputeRow[]>(
  'admin-disputes',
  () => $fetch<DisputeRow[]>('/api/admin/disputes', { headers: requestHeaders }),
  { default: () => [] }
)

const disputeMetrics = computed(() => {
  const list = disputes.value
  return {
    openCount: list.filter(d => d.status !== 'resolved' && d.status !== 'escalated').length,
    escalatedCount: list.filter(d => d.status === 'escalated').length,
    resolvedCount: list.filter(d => d.status === 'resolved').length
  }
})

const statusTabs = [
  { label: 'All', value: 'all' as const },
  { label: 'Open', value: 'open' as const },
  { label: 'Escalated', value: 'escalated' as const },
  { label: 'Resolved', value: 'resolved' as const }
]

const filteredDisputes = computed(() => {
  const q = search.value.trim().toLowerCase()

  return disputes.value.filter(d => {
    if (statusFilter.value === 'open' && (d.status === 'resolved' || d.status === 'escalated')) {
      return false
    }
    if (statusFilter.value === 'escalated' && d.status !== 'escalated') {
      return false
    }
    if (statusFilter.value === 'resolved' && d.status !== 'resolved') {
      return false
    }

    if (!q) {
      return true
    }

    return (
      d.order_id.toLowerCase().includes(q) ||
      d.reason.toLowerCase().includes(q) ||
      d.description.toLowerCase().includes(q) ||
      (d.sellers?.business_name ?? '').toLowerCase().includes(q) ||
      (d.profiles?.full_name ?? '').toLowerCase().includes(q) ||
      (d.profiles?.email ?? '').toLowerCase().includes(q)
    )
  })
})

function getStatusBadgeColor(st: string) {
  if (st === 'resolved') {
    return 'success' as const
  }
  if (st === 'escalated') {
    return 'warning' as const
  }
  return 'error' as const
}

async function updateDispute(id: string, nextStatus: 'resolved' | 'escalated') {
  busyId.value = id
  try {
    await $fetch(`/api/admin/disputes/${id}`, {
      method: 'PATCH',
      body: { status: nextStatus, adminNote: adminNotes[id] || '' }
    })
    notify({ message: `Dispute marked as ${nextStatus}`, type: 'positive' })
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
  <div class="space-y-4">
    <!-- 3 Interactive Case Queue KPI Cards -->
    <div class="grid grid-cols-3 gap-2.5 sm:gap-4">
      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-error/60"
        @click="statusFilter = statusFilter === 'open' ? 'all' : 'open'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Open Cases</span>
          <UIcon name="i-mdi-alert-circle-outline" class="size-4 text-error" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-error sm:text-2xl">
          {{ disputeMetrics.openCount }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-warning/60"
        @click="statusFilter = statusFilter === 'escalated' ? 'all' : 'escalated'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Escalated</span>
          <UIcon name="i-mdi-fire-alert" class="size-4 text-warning" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-warning sm:text-2xl">
          {{ disputeMetrics.escalatedCount }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-success/60"
        @click="statusFilter = statusFilter === 'resolved' ? 'all' : 'resolved'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Resolved</span>
          <UIcon name="i-mdi-check-decagram-outline" class="size-4 text-success" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-success sm:text-2xl">
          {{ disputeMetrics.resolvedCount }}
        </div>
      </button>
    </div>

    <!-- Filter & Search Toolbar -->
    <div
      class="flex flex-col justify-between gap-3 rounded-3xl border border-default bg-default p-4 shadow-xs lg:flex-row lg:items-center"
    >
      <div class="flex flex-wrap gap-2">
        <UButton
          v-for="tab in statusTabs"
          :key="tab.value"
          size="md"
          :color="statusFilter === tab.value ? 'primary' : 'neutral'"
          :variant="statusFilter === tab.value ? 'solid' : 'outline'"
          :label="tab.label.toUpperCase()"
          class="min-h-10 rounded-full px-4 font-bold"
          @click="statusFilter = tab.value"
        />
      </div>

      <div class="flex items-center gap-2">
        <UInput
          v-model="search"
          size="md"
          icon="i-mdi-magnify"
          placeholder="Search order ID, buyer, seller or reason..."
          class="min-w-0 flex-1 sm:w-68 sm:flex-initial"
        />
        <UButton
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          aria-label="Refresh disputes"
          class="min-h-10 min-w-10 justify-center rounded-xl"
          :loading="status === 'pending'"
          @click="refresh()"
        />
      </div>
    </div>

    <!-- Empty State -->
    <div
      v-if="filteredDisputes.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-3xl border border-default bg-default p-14 text-center shadow-xs"
    >
      <UIcon name="i-mdi-shield-check-outline" class="size-11 text-muted" />
      <div class="text-base font-extrabold text-highlighted">No matching disputes</div>
      <p class="text-xs text-muted">Switch status tabs above or clear your search query.</p>
    </div>

    <!-- Disputes Case Cards -->
    <article
      v-for="d in filteredDisputes"
      :key="d.id"
      class="space-y-3.5 rounded-3xl border border-default bg-default p-4 shadow-xs transition hover:border-primary/40 sm:p-5"
    >
      <div class="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div class="space-y-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono text-sm font-extrabold text-primary">{{ d.order_id }}</span>
            <UBadge
              :color="getStatusBadgeColor(d.status)"
              variant="subtle"
              size="sm"
              class="font-extrabold uppercase"
            >
              {{ d.status.replace('_', ' ') }}
            </UBadge>
            <span class="text-[11px] text-muted">
              {{ new Date(d.created_at).toLocaleDateString() }}
            </span>
          </div>

          <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            <span>
              Buyer:
              <strong class="text-highlighted">{{
                d.profiles?.full_name || d.profiles?.email
              }}</strong>
            </span>
            <span>•</span>
            <span>
              Seller:
              <button
                type="button"
                class="font-extrabold text-primary underline-offset-2 hover:underline"
                @click="openSellerInspector(d.seller_id)"
              >
                {{ d.sellers?.business_name || 'Seller' }}
              </button>
            </span>
            <span>•</span>
            <span> Reason: <strong class="text-highlighted">{{ d.reason }}</strong> </span>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <UButton
            size="md"
            color="neutral"
            variant="outline"
            icon="i-mdi-account-search-outline"
            label="Inspect Seller"
            class="min-h-10 rounded-full px-4 font-bold"
            @click="openSellerInspector(d.seller_id)"
          />
          <template v-if="d.status !== 'resolved'">
            <UButton
              v-if="d.status !== 'escalated'"
              size="md"
              color="warning"
              variant="soft"
              icon="i-mdi-fire-alert"
              label="Escalate"
              class="min-h-10 rounded-full px-4 font-bold"
              :loading="busyId === d.id"
              @click="updateDispute(d.id, 'escalated')"
            />
            <UButton
              size="md"
              color="success"
              variant="solid"
              icon="i-mdi-check-decagram"
              label="Mark Resolved"
              class="min-h-10 rounded-full px-4 font-extrabold"
              :loading="busyId === d.id"
              @click="updateDispute(d.id, 'resolved')"
            />
          </template>
        </div>
      </div>

      <p
        class="rounded-2xl border border-default bg-elevated/40 p-3.5 text-xs leading-relaxed text-default"
      >
        {{ d.description }}
      </p>

      <UInput
        v-if="d.status !== 'resolved'"
        v-model="adminNotes[d.id]"
        size="md"
        placeholder="Optional admin resolution note sent to buyer & seller..."
        class="w-full"
      />
    </article>
  </div>
</template>
