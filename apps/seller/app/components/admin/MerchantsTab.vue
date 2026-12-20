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
  <div class="space-y-3">
    <div
      class="grid grid-cols-1 gap-2.5 rounded-2xl border border-default bg-default p-3.5 sm:grid-cols-12"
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
      v-if="filteredMerchants.length === 0"
      class="rounded-2xl border border-default bg-default p-12 text-center text-xs text-muted"
    >
      No matching merchants found.
    </div>

    <article
      v-for="s in filteredMerchants"
      :key="s.id"
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-default bg-default p-4"
    >
      <div class="space-y-1">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-sm font-bold text-highlighted">{{ s.business_name }}</span>
          <UIcon v-if="s.is_verified" name="i-mdi-check-decagram" class="size-4 text-primary" />
          <UBadge v-if="s.is_suspended" color="error" variant="solid" size="xs" label="SUSPENDED" />
          <UBadge
            :color="s.payout_account_number ? 'success' : 'neutral'"
            variant="subtle"
            size="xs"
            :label="s.payout_account_number ? 'Bank Linked' : 'No Bank'"
          />
          <UBadge color="info" variant="soft" size="xs">
            {{ s.order_count }} orders • {{ s.rental_count }} rentals
          </UBadge>
        </div>
        <div class="text-xs text-muted">
          @{{ s.slug }} • {{ s.state || 'Nigeria' }} • Joined
          {{ new Date(s.created_at).toLocaleDateString('en-NG') }}
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <UButton
          size="xs"
          color="neutral"
          variant="outline"
          icon="i-mdi-account-search-outline"
          label="Inspect"
          class="rounded-full"
          @click="openSellerInspector(s.id)"
        />

        <template v-if="isSuperAdmin">
          <USwitch
            :model-value="Boolean(s.is_verified)"
            label="Verified"
            color="primary"
            size="sm"
            :disabled="busyId === s.id"
            @update:model-value="val => toggleVerification(s.id, Boolean(val))"
          />

          <UButton
            size="xs"
            :color="s.is_suspended ? 'success' : 'warning'"
            variant="outline"
            :label="s.is_suspended ? 'Restore' : 'Suspend'"
            class="rounded-full"
            :loading="busyId === s.id"
            @click="toggleSuspension(s)"
          />

          <UButton
            round
            size="xs"
            color="error"
            variant="ghost"
            icon="i-mdi-delete-outline"
            aria-label="Remove seller"
            :loading="busyId === s.id"
            @click="deleteMerchant(s)"
          />
        </template>
      </div>
    </article>
  </div>
</template>
