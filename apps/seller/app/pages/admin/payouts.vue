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
  <div class="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <!-- Dark Treasury Header Banner -->
    <section
      class="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7"
    >
      <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div class="space-y-1.5">
          <UBadge
            color="warning"
            variant="subtle"
            size="sm"
            icon="i-mdi-bank-transfer-out"
            label="ADMIN TREASURY DESK"
            class="font-extrabold"
          />
          <h1 class="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Seller Payout Requests
          </h1>
          <p class="max-w-xl text-xs text-slate-300 sm:text-sm">
            Audit merchant net earnings, trigger instant Flutterwave bank disbursements, or record
            manual settlements.
          </p>
        </div>

        <UBadge
          :color="canManagePayouts ? 'success' : 'neutral'"
          variant="subtle"
          size="md"
          :icon="canManagePayouts ? 'i-mdi-shield-check-outline' : 'i-mdi-eye-outline'"
          :label="canManagePayouts ? 'Disbursement Access Active' : 'Read-Only View'"
          class="self-start rounded-full px-3.5 py-1 font-bold sm:self-center"
        />
      </div>
    </section>

    <AdminPayoutsTab :can-manage-payouts="canManagePayouts" @mutated="refreshStats()" />
  </div>
</template>
