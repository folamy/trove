<script setup lang="ts">
interface MerchantRow {
  id: string
  business_name: string
  slug?: string | null
  state?: string | null
  is_verified?: boolean | null
  is_suspended?: boolean | null
  payout_account_number?: string | null
  order_count: number
  rental_count: number
  created_at: string
}

const { isSuperAdmin } = defineProps<{
  isSuperAdmin: boolean
}>()

const emit = defineEmits<{
  'inspect-seller': [sellerId: string]
  mutated: []
}>()

const { openSellerInspector } = useSellerInspector()
const { confirm } = useConfirmDialog()
const requestHeaders = useRequestHeaders(['cookie'])

const search = ref('')
const verifyFilter = ref<'all' | 'verified' | 'unverified' | 'suspended'>('all')
const activityFilter = ref<'all' | 'has_orders' | 'no_orders' | 'bank_linked'>('all')
const sortBy = ref<'newest' | 'most_orders' | 'most_rentals'>('newest')
const busyId = ref<string | null>(null)

const {
  data: merchants,
  status,
  refresh
} = await useAsyncData<MerchantRow[]>(
  'admin-merchants',
  () => $fetch<MerchantRow[]>('/api/admin/merchants', { headers: requestHeaders }),
  { default: () => [] }
)

const directoryMetrics = computed(() => {
  const list = merchants.value
  return {
    total: list.length,
    verified: list.filter(s => s.is_verified).length,
    bankLinked: list.filter(s => Boolean(s.payout_account_number)).length,
    suspended: list.filter(s => s.is_suspended).length
  }
})

const filteredMerchants = computed(() => {
  const q = search.value.trim().toLowerCase()
  const list = merchants.value.filter(s => {
    if (verifyFilter.value === 'verified' && !s.is_verified) {
      return false
    }
    if (verifyFilter.value === 'unverified' && s.is_verified) {
      return false
    }
    if (verifyFilter.value === 'suspended' && !s.is_suspended) {
      return false
    }
    if (activityFilter.value === 'has_orders' && s.order_count === 0 && s.rental_count === 0) {
      return false
    }
    if (activityFilter.value === 'no_orders' && (s.order_count > 0 || s.rental_count > 0)) {
      return false
    }
    if (activityFilter.value === 'bank_linked' && !s.payout_account_number) {
      return false
    }
    if (!q) {
      return true
    }
    return (
      s.business_name.toLowerCase().includes(q) ||
      (s.slug ?? '').toLowerCase().includes(q) ||
      (s.state ?? '').toLowerCase().includes(q)
    )
  })

  if (sortBy.value === 'most_orders') {
    return [...list].sort((a, b) => b.order_count - a.order_count)
  }
  if (sortBy.value === 'most_rentals') {
    return [...list].sort((a, b) => b.rental_count - a.rental_count)
  }
  return list
})

async function toggleVerification(id: string, isVerified: boolean) {
  busyId.value = id
  try {
    await $fetch(`/api/admin/merchants/${id}`, {
      method: 'PATCH',
      body: { isVerified }
    })
    notify({
      message: isVerified ? 'Merchant verified!' : 'Verification removed',
      type: 'positive'
    })
    await refresh()
    emit('mutated')
  } catch (error) {
    notify({ message: error instanceof Error ? error.message : 'Action denied', type: 'negative' })
  } finally {
    busyId.value = null
  }
}

async function toggleSuspension(merchant: MerchantRow) {
  const nextSuspended = !merchant.is_suspended
  const ok = await confirm({
    title: nextSuspended ? 'Suspend Merchant Store' : 'Restore Merchant Store',
    message: nextSuspended
      ? `Suspend "${merchant.business_name}" and unpublish all their retail & rental listings?`
      : `Restore "${merchant.business_name}" so they can operate normally again?`,
    confirmLabel: nextSuspended ? 'Suspend Store' : 'Restore Store',
    confirmColor: nextSuspended ? 'error' : 'success'
  })
  if (!ok) {
    return
  }

  busyId.value = merchant.id
  try {
    await $fetch(`/api/admin/merchants/${merchant.id}`, {
      method: 'PATCH',
      body: { isSuspended: nextSuspended }
    })
    notify({ message: nextSuspended ? 'Store suspended' : 'Store restored', type: 'info' })
    await refresh()
    emit('mutated')
  } catch (error) {
    notify({ message: error instanceof Error ? error.message : 'Action denied', type: 'negative' })
  } finally {
    busyId.value = null
  }
}

async function deleteMerchant(merchant: MerchantRow) {
  const ok = await confirm({
    title: 'Permanently Remove Seller',
    message: `Permanently delete "${merchant.business_name}" and all their listings from Trove? This cannot be undone.`,
    confirmLabel: 'Delete Permanently',
    confirmColor: 'error'
  })
  if (!ok) {
    return
  }

  busyId.value = merchant.id
  try {
    await $fetch(`/api/admin/merchants/${merchant.id}`, {
      method: 'DELETE'
    })
    notify({ message: 'Seller removed from platform', type: 'info' })
    await refresh()
    emit('mutated')
  } catch (error) {
    notify({ message: error instanceof Error ? error.message : 'Action denied', type: 'negative' })
  } finally {
    busyId.value = null
  }
}
</script>
<template>
  <div class="space-y-4">
    <!-- 4 Interactive Directory KPI Cards -->
    <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-primary/60"
        @click="
          () => {
            verifyFilter = 'all'
            activityFilter = 'all'
          }
        "
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Total Stores</span>
          <UIcon name="i-mdi-storefront-outline" class="size-4 text-primary" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-highlighted sm:text-2xl">
          {{ directoryMetrics.total }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-success/60"
        @click="verifyFilter = verifyFilter === 'verified' ? 'all' : 'verified'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Verified</span>
          <UIcon name="i-mdi-check-decagram" class="size-4 text-success" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-success sm:text-2xl">
          {{ directoryMetrics.verified }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-info/60"
        @click="activityFilter = activityFilter === 'bank_linked' ? 'all' : 'bank_linked'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Bank Linked</span>
          <UIcon name="i-mdi-bank-check" class="size-4 text-info" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-info sm:text-2xl">
          {{ directoryMetrics.bankLinked }}
        </div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-xs transition hover:border-error/60"
        @click="verifyFilter = verifyFilter === 'suspended' ? 'all' : 'suspended'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Suspended</span>
          <UIcon name="i-mdi-account-cancel-outline" class="size-4 text-error" />
        </div>
        <div class="mt-1 text-xl font-extrabold text-error sm:text-2xl">
          {{ directoryMetrics.suspended }}
        </div>
      </button>
    </div>

    <!-- Filter & Search Toolbar -->
    <div
      class="grid grid-cols-1 gap-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:grid-cols-12"
    >
      <div class="sm:col-span-4">
        <UInput
          v-model="search"
          size="md"
          icon="i-mdi-magnify"
          placeholder="Search store name, slug, or state..."
          class="w-full"
        />
      </div>
      <div class="sm:col-span-3">
        <USelect
          v-model="verifyFilter"
          size="md"
          :items="[
            { label: 'All Statuses', value: 'all' },
            { label: 'Verified Only', value: 'verified' },
            { label: 'Unverified Only', value: 'unverified' },
            { label: 'Suspended Stores', value: 'suspended' }
          ]"
          value-key="value"
          class="w-full"
        />
      </div>
      <div class="sm:col-span-3">
        <USelect
          v-model="activityFilter"
          size="md"
          :items="[
            { label: 'All Activity', value: 'all' },
            { label: 'Has Orders / Rentals', value: 'has_orders' },
            { label: 'Zero Orders Yet', value: 'no_orders' },
            { label: 'Bank Account Linked', value: 'bank_linked' }
          ]"
          value-key="value"
          class="w-full"
        />
      </div>
      <div class="flex items-center gap-2 sm:col-span-2">
        <USelect
          v-model="sortBy"
          size="md"
          :items="[
            { label: 'Newest First', value: 'newest' },
            { label: 'Most Orders', value: 'most_orders' },
            { label: 'Most Rentals', value: 'most_rentals' }
          ]"
          value-key="value"
          class="flex-1"
        />
        <UButton
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          aria-label="Refresh merchants"
          class="min-h-10 min-w-10 justify-center rounded-xl"
          :loading="status === 'pending'"
          @click="refresh()"
        />
      </div>
    </div>

    <!-- Empty State -->
    <div
      v-if="filteredMerchants.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-3xl border border-default bg-default p-14 text-center shadow-xs"
    >
      <UIcon name="i-mdi-store-off-outline" class="size-11 text-muted" />
      <div class="text-base font-extrabold text-highlighted">No matching merchants found</div>
      <p class="text-xs text-muted">Try adjusting your verification or activity filters above.</p>
    </div>

    <!-- Merchant Cards -->
    <article
      v-for="s in filteredMerchants"
      :key="s.id"
      class="flex flex-col justify-between gap-4 rounded-3xl border border-default bg-default p-4 shadow-xs transition hover:border-primary/40 sm:p-5 lg:flex-row lg:items-center"
    >
      <div class="space-y-1.5">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-base font-extrabold text-highlighted">{{ s.business_name }}</span>
          <UIcon v-if="s.is_verified" name="i-mdi-check-decagram" class="size-4.5 text-primary" />
          <UBadge
            v-if="s.is_suspended"
            color="error"
            variant="solid"
            size="xs"
            label="SUSPENDED"
            class="font-extrabold"
          />
          <UBadge
            :color="s.payout_account_number ? 'success' : 'neutral'"
            variant="subtle"
            size="xs"
            :label="s.payout_account_number ? 'Bank Linked' : 'No Bank'"
            class="font-bold"
          />
          <UBadge color="info" variant="soft" size="xs" class="font-bold">
            {{ s.order_count }} orders • {{ s.rental_count }} rentals
          </UBadge>
        </div>

        <div class="text-xs text-muted">
          @{{ s.slug }} • {{ s.state || 'Nigeria' }} • Joined
          {{ new Date(s.created_at).toLocaleDateString('en-NG') }}
        </div>
      </div>

      <!-- Touch-Friendly Governance Actions -->
      <div class="flex flex-wrap items-center gap-2.5">
        <UButton
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-account-search-outline"
          label="Inspect"
          class="min-h-10 rounded-full px-4 font-bold"
          @click="openSellerInspector(s.id)"
        />

        <template v-if="isSuperAdmin">
          <div class="flex min-h-10 items-center rounded-full border border-default px-3.5">
            <USwitch
              :model-value="Boolean(s.is_verified)"
              label="Verified"
              color="primary"
              size="md"
              :disabled="busyId === s.id"
              @update:model-value="val => toggleVerification(s.id, Boolean(val))"
            />
          </div>

          <UButton
            size="md"
            :color="s.is_suspended ? 'success' : 'warning'"
            variant="soft"
            :label="s.is_suspended ? 'Restore' : 'Suspend'"
            class="min-h-10 rounded-full px-4 font-bold"
            :loading="busyId === s.id"
            @click="toggleSuspension(s)"
          />

          <UButton
            size="md"
            color="error"
            variant="ghost"
            icon="i-mdi-delete-outline"
            aria-label="Remove seller"
            class="min-h-10 min-w-10 justify-center rounded-xl"
            :loading="busyId === s.id"
            @click="deleteMerchant(s)"
          />
        </template>
      </div>
    </article>
  </div>
</template>
