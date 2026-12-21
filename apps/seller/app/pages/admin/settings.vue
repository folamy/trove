<script setup lang="ts">
definePageMeta({ middleware: ['admin-auth', 'reset-page-title'], layout: 'admin' })
const statsData = inject<Ref<{ currentAdminRole: string }>>('adminStats')
const isSuperAdmin = computed(() => statsData?.value.currentAdminRole === 'super_admin')
useSeoMeta({ title: 'Settings & Audit — Trove Admin' })
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
    <h1 class="text-xl font-extrabold text-highlighted">Platform Settings & Audit Log</h1>
    <AdminPlatformSettingsPanel :is-super-admin="isSuperAdmin" />
  </div>
</template>
