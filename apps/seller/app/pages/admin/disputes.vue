<script setup lang="ts">
definePageMeta({ middleware: ['admin-auth', 'reset-page-title'], layout: 'admin' })
const refreshStats = inject<() => Promise<void>>('refreshAdminStats', async () => {})
useSeoMeta({ title: 'Disputes — Trove Admin' })
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
    <h1 class="text-xl font-extrabold text-highlighted">Order Disputes</h1>
    <AdminDisputesTab @mutated="refreshStats()" />
  </div>
</template>
