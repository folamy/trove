<script setup lang="ts">
definePageMeta({ middleware: ['admin-auth', 'reset-page-title'], layout: 'admin' })
const statsData = inject<Ref<{ currentAdminRole: string }>>('adminStats')
const refreshStats = inject<() => Promise<void>>('refreshAdminStats', async () => {})
const isSuperAdmin = computed(() => statsData?.value.currentAdminRole === 'super_admin')
useSeoMeta({ title: 'Merchants — Trove Admin' })
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
    <h1 class="text-xl font-extrabold text-highlighted">Merchants Directory</h1>
    <AdminMerchantsTab :is-super-admin="isSuperAdmin" @mutated="refreshStats()" />
  </div>
</template>
