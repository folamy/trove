<script setup lang="ts">
definePageMeta({ middleware: ['admin-auth', 'reset-page-title'], layout: 'admin' })
const refreshStats = inject<() => Promise<void>>('refreshAdminStats', async () => {})
useSeoMeta({ title: 'Concierge Inbox — Trove Admin' })
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <!-- Dark Concierge Relay Header -->
    <section
      class="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7"
    >
      <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div class="space-y-1.5">
          <UBadge
            color="primary"
            variant="subtle"
            size="sm"
            icon="i-mdi-headset"
            label="CONCIERGE & SUPPORT DESK"
            class="font-extrabold"
          />
          <h1 class="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Trove Concierge Inbox
          </h1>
          <p class="max-w-xl text-xs text-slate-300 sm:text-sm">
            Assist shoppers and merchants in real time, and relay availability questions to stores
            without exposing private contact details.
          </p>
        </div>

        <UBadge
          color="success"
          variant="subtle"
          size="md"
          icon="i-mdi-shield-check-outline"
          label="Privacy-Shielded Relay"
          class="self-start rounded-full px-3.5 py-1 font-bold sm:self-center"
        />
      </div>
    </section>

    <AdminConciergeTab @mutated="refreshStats()" />
  </div>
</template>
