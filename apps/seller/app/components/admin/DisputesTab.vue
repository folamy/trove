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
  <div class="space-y-3">
    <!-- Filter & Search Toolbar -->
    <div
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-default bg-default p-3.5"
    >
      <div class="flex flex-wrap gap-1.5">
        <UButton
          v-for="tab in statusTabs"
          :key="tab.value"
          size="xs"
          :color="statusFilter === tab.value ? 'primary' : 'neutral'"
          :variant="statusFilter === tab.value ? 'solid' : 'outline'"
          :label="tab.label.toUpperCase()"
          class="rounded-full"
          @click="statusFilter = tab.value"
        />
      </div>

      <div class="flex items-center gap-2">
        <UInput
          v-model="search"
          size="md"
          icon="i-mdi-magnify"
          placeholder="Search order ID, buyer, seller or reason..."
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

    <!-- Empty State -->
    <div
      v-if="filteredDisputes.length === 0"
      class="rounded-2xl border border-default bg-default p-12 text-center text-xs text-muted"
    >
      No matching disputes found.
    </div>

    <!-- Disputes List -->
    <article
      v-for="d in filteredDisputes"
      :key="d.id"
      class="space-y-3 rounded-2xl border border-default bg-default p-4"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div class="flex items-center gap-2">
            <span class="font-mono text-xs font-bold text-primary">{{ d.order_id }}</span>
            <UBadge
              :color="getStatusBadgeColor(d.status)"
              variant="subtle"
              size="xs"
              class="uppercase"
            >
              {{ d.status.replace('_', ' ') }}
            </UBadge>
          </div>
          <div class="mt-1 text-xs text-muted">
            Buyer: <strong>{{ d.profiles?.full_name || d.profiles?.email }}</strong> • Seller:
            <button
              type="button"
              class="font-bold text-primary underline-offset-2 hover:underline"
              @click="openSellerInspector(d.seller_id)"
            >
              {{ d.sellers?.business_name || 'Seller' }}
            </button>
            • Reason: {{ d.reason }}
          </div>
        </div>

        <div class="flex flex-wrap gap-2">
          <UButton
            size="xs"
            color="neutral"
            variant="outline"
            icon="i-mdi-account-search-outline"
            label="Inspect Seller"
            class="rounded-full"
            @click="openSellerInspector(d.seller_id)"
          />
          <template v-if="d.status !== 'resolved'">
            <UButton
              v-if="d.status !== 'escalated'"
              size="xs"
              color="warning"
              variant="outline"
              label="Escalate"
              class="rounded-full"
              :loading="busyId === d.id"
              @click="updateDispute(d.id, 'escalated')"
            />
            <UButton
              size="xs"
              color="success"
              variant="solid"
              label="Mark Resolved"
              class="rounded-full font-bold"
              :loading="busyId === d.id"
              @click="updateDispute(d.id, 'resolved')"
            />
          </template>
        </div>
      </div>

      <p class="rounded-xl bg-muted/30 p-3 text-xs text-default">{{ d.description }}</p>

      <UInput
        v-if="d.status !== 'resolved'"
        v-model="adminNotes[d.id]"
        size="sm"
        placeholder="Optional admin resolution note sent to buyer & seller..."
        class="w-full"
      />
    </article>
  </div>
</template>
