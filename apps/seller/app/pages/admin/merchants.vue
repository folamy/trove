<script setup lang="ts">
definePageMeta({ middleware: ['admin-auth', 'reset-page-title'], layout: 'admin' })
const statsData = inject<Ref<{ currentAdminRole: string }>>('adminStats')
const refreshStats = inject<() => Promise<void>>('refreshAdminStats', async () => {})
const isSuperAdmin = computed(() => statsData?.value.currentAdminRole === 'super_admin')
useSeoMeta({ title: 'Merchants — Trove Admin' })
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <!-- Dark Merchant Governance Hero Banner -->
    <section
      class="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7"
    >
      <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div class="space-y-1.5">
          <UBadge
            color="primary"
            variant="subtle"
            size="sm"
            icon="i-mdi-storefront-outline"
            label="MERCHANT DIRECTORY & GOVERNANCE"
            class="font-extrabold"
          />
          <h1 class="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Merchants Directory
          </h1>
          <p class="max-w-xl text-xs text-slate-300 sm:text-sm">
            Audit store accounts, inspect bank and escrow ledgers, grant verification badges, or
            suspend policy violators.
          </p>
        </div>

        <UBadge
          :color="isSuperAdmin ? 'success' : 'neutral'"
          variant="subtle"
          size="md"
          :icon="isSuperAdmin ? 'i-mdi-shield-crown-outline' : 'i-mdi-eye-outline'"
          :label="isSuperAdmin ? 'Full Governance Access' : 'Inspector View'"
          class="self-start rounded-full px-3.5 py-1 font-bold sm:self-center"
        />
      </div>
    </section>

    <AdminMerchantsTab :is-super-admin="isSuperAdmin" @mutated="refreshStats()" />
  </div>
</template>
