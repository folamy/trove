<script setup lang="ts">
definePageMeta({ middleware: ['admin-auth', 'reset-page-title'], layout: 'admin' })
const refreshStats = inject<() => Promise<void>>('refreshAdminStats', async () => {})
useSeoMeta({ title: 'KYC Verifications — Trove Admin' })
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <!-- Dark Trust & Compliance Hero Banner -->
    <section
      class="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7"
    >
      <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div class="space-y-1.5">
          <UBadge
            color="info"
            variant="subtle"
            size="sm"
            icon="i-mdi-shield-account-outline"
            label="TRUST & COMPLIANCE DESK"
            class="font-extrabold"
          />
          <h1 class="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Merchant KYC Verifications
          </h1>
          <p class="max-w-xl text-xs text-slate-300 sm:text-sm">
            Inspect government ID documents, CAC registration numbers, and physical store addresses
            before granting the Verified Merchant badge.
          </p>
        </div>

        <UBadge
          color="primary"
          variant="subtle"
          size="md"
          icon="i-mdi-lock-check-outline"
          label="Super Admin Screening"
          class="self-start rounded-full px-3.5 py-1 font-bold sm:self-center"
        />
      </div>
    </section>

    <AdminVerificationsTab @mutated="refreshStats()" />
  </div>
</template>
