<script setup lang="ts">
definePageMeta({ middleware: ['admin-auth', 'reset-page-title'], layout: 'admin' })
const refreshStats = inject<() => Promise<void>>('refreshAdminStats', async () => {})
useSeoMeta({ title: 'Retail Orders — Trove Admin' })
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <!-- Dark Escrow & Retail Orders Hero Banner -->
    <section
      class="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7"
    >
      <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div class="space-y-1.5">
          <UBadge
            color="success"
            variant="subtle"
            size="sm"
            icon="i-mdi-package-variant-closed"
            label="RETAIL ESCROW & LOGISTICS"
            class="font-extrabold"
          />
          <h1 class="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Retail Orders & Escrow
          </h1>
          <p class="max-w-xl text-xs text-slate-300 sm:text-sm">
            Audit paid marketplace transactions, track PIN-protected deliveries, and override stuck
            escrow items when verified.
          </p>
        </div>

        <UBadge
          color="primary"
          variant="subtle"
          size="md"
          icon="i-mdi-shield-lock-outline"
          label="Escrow Audit Active"
          class="self-start rounded-full px-3.5 py-1 font-bold sm:self-center"
        />
      </div>
    </section>

    <AdminOrdersTab @mutated="refreshStats()" />
  </div>
</template>
