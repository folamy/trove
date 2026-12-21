<script setup lang="ts">
definePageMeta({ middleware: ['admin-auth', 'reset-page-title'], layout: 'admin' })
const refreshStats = inject<() => Promise<void>>('refreshAdminStats', async () => {})
useSeoMeta({ title: 'KYC Verifications — Trove Admin' })
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
    <h1 class="text-xl font-extrabold text-highlighted">Merchant KYC Verifications</h1>
    <AdminVerificationsTab @mutated="refreshStats()" />
  </div>
</template>
