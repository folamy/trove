<script setup lang="ts">
definePageMeta({ middleware: ['admin-auth', 'reset-page-title'], layout: 'admin' })
const statsData = inject<Ref<{ currentAdminRole: string }>>('adminStats')
const refreshStats = inject<() => Promise<void>>('refreshAdminStats', async () => {})
const canManagePayouts = computed(
  () =>
    statsData?.value.currentAdminRole === 'super_admin' ||
    statsData?.value.currentAdminRole === 'ops_admin'
)
useSeoMeta({ title: 'Payouts — Trove Admin' })
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
    <h1 class="text-xl font-extrabold text-highlighted">Seller Payout Requests</h1>
    <AdminPayoutsTab :can-manage-payouts="canManagePayouts" @mutated="refreshStats()" />
  </div>
</template>
