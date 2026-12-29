<script setup lang="ts">
interface PlatformSettingsRow {
  retail_commission_percent: number
  rental_commission_percent: number
  kitchen_commission_percent: number
  rider_commission_percent: number
  min_payout_amount: number
  min_rider_payout_ngn: number
  verification_fee_ngn: number
  ad_daily_rate_ngn: number
  ad_featured_daily_rate_ngn: number
  free_active_jobs_limit: number
  extra_job_post_fee_ngn: number
  featured_job_boost_fee_ngn: number
  delivery_same_city_ngn: number
  delivery_same_state_ngn: number
  delivery_interstate_ngn: number
  delivery_express_surcharge_ngn: number
  delivery_tricycle_surcharge_ngn: number
  delivery_van_surcharge_ngn: number
  free_delivery_threshold_ngn: number
  kitchen_delivery_fee_ngn: number
  kitchen_express_surcharge_ngn: number
  updated_at?: string
}

interface AuditLogRow {
  id: string
  actor_email?: string | null
  actor_role?: string | null
  action_type: string
  target_id?: string | null
  summary: string
  created_at: string
}

interface SettingsResponse {
  settings: PlatformSettingsRow | null
  auditLogs: AuditLogRow[]
}

const { isSuperAdmin } = defineProps<{
  isSuperAdmin: boolean
}>()

const requestHeaders = useRequestHeaders(['cookie'])
const saving = ref(false)

const { data, status, refresh } = await useAsyncData<SettingsResponse>(
  'admin-settings',
  () => $fetch<SettingsResponse>('/api/admin/settings', { headers: requestHeaders }),
  { default: () => ({ settings: null, auditLogs: [] }) }
)

const form = reactive({
  retail_commission_percent: 5,
  rental_commission_percent: 8,
  kitchen_commission_percent: 10,
  rider_commission_percent: 15,
  min_payout_amount: 1000,
  min_rider_payout_ngn: 1000,
  verification_fee_ngn: 5000,
  ad_daily_rate_ngn: 1500,
  ad_featured_daily_rate_ngn: 3500,
  free_active_jobs_limit: 1,
  extra_job_post_fee_ngn: 2500,
  featured_job_boost_fee_ngn: 4000,
  delivery_same_city_ngn: 1500,
  delivery_same_state_ngn: 2500,
  delivery_interstate_ngn: 4000,
  delivery_express_surcharge_ngn: 2000,
  delivery_tricycle_surcharge_ngn: 3500,
  delivery_van_surcharge_ngn: 10_000,
  free_delivery_threshold_ngn: 0,
  kitchen_delivery_fee_ngn: 1500,
  kitchen_express_surcharge_ngn: 1000
})

watch(
  () => data.value.settings,
  s => {
    if (!s) {
      return
    }
    form.retail_commission_percent = Number(s.retail_commission_percent ?? 5)
    form.rental_commission_percent = Number(s.rental_commission_percent ?? 8)
    form.kitchen_commission_percent = Number(s.kitchen_commission_percent ?? 10)
    form.rider_commission_percent = Number(s.rider_commission_percent ?? 15)
    form.min_payout_amount = Number(s.min_payout_amount ?? 1000)
    form.min_rider_payout_ngn = Number(s.min_rider_payout_ngn ?? 1000)
    form.verification_fee_ngn = Number(s.verification_fee_ngn ?? 5000)
    form.ad_daily_rate_ngn = Number(s.ad_daily_rate_ngn ?? 1500)
    form.ad_featured_daily_rate_ngn = Number(s.ad_featured_daily_rate_ngn ?? 3500)
    form.free_active_jobs_limit = Number(s.free_active_jobs_limit ?? 1)
    form.extra_job_post_fee_ngn = Number(s.extra_job_post_fee_ngn ?? 2500)
    form.featured_job_boost_fee_ngn = Number(s.featured_job_boost_fee_ngn ?? 4000)
    form.delivery_same_city_ngn = Number(s.delivery_same_city_ngn ?? 1500)
    form.delivery_same_state_ngn = Number(s.delivery_same_state_ngn ?? 2500)
    form.delivery_interstate_ngn = Number(s.delivery_interstate_ngn ?? 4000)
    form.delivery_express_surcharge_ngn = Number(s.delivery_express_surcharge_ngn ?? 2000)
    form.delivery_tricycle_surcharge_ngn = Number(s.delivery_tricycle_surcharge_ngn ?? 3500)
    form.delivery_van_surcharge_ngn = Number(s.delivery_van_surcharge_ngn ?? 10_000)
    form.free_delivery_threshold_ngn = Number(s.free_delivery_threshold_ngn ?? 0)
    form.kitchen_delivery_fee_ngn = Number(s.kitchen_delivery_fee_ngn ?? 1500)
    form.kitchen_express_surcharge_ngn = Number(s.kitchen_express_surcharge_ngn ?? 1000)
  },
  { immediate: true }
)

async function handleSaveSettings() {
  if (!isSuperAdmin) {
    return
  }
  saving.value = true
  try {
    await $fetch('/api/admin/settings', {
      method: 'PUT',
      body: { ...form }
    })
    notify({
      message: 'Platform pricing, logistics & commission settings saved!',
      type: 'positive'
    })
    await refresh()
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not save settings',
      type: 'negative'
    })
  } finally {
    saving.value = false
  }
}
</script>
<template>
  <div class="space-y-6">
    <form class="space-y-5" @submit.prevent="handleSaveSettings">
      <!-- 1. Commissions, Ads & Jobs Card -->
      <div class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6">
        <div
          class="flex flex-wrap items-center justify-between gap-2 border-b border-default pb-3.5"
        >
          <div>
            <h3 class="text-base font-extrabold text-highlighted">
              1. Commissions, Ads & Jobs Pricing
            </h3>
            <p class="text-xs text-muted">
              Live rates applied to seller payouts, verification badges, sponsored ads & job boards
            </p>
          </div>
          <UButton
            size="md"
            color="neutral"
            variant="outline"
            icon="i-mdi-refresh"
            label="Sync"
            class="min-h-10 rounded-full px-4 font-bold"
            :loading="status === 'pending'"
            @click="refresh()"
          />
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <UFormField label="Retail Commission (%)">
            <UInput
              v-model.number="form.retail_commission_percent"
              size="lg"
              type="number"
              min="0"
              max="50"
              step="0.5"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Rental Commission (%)">
            <UInput
              v-model.number="form.rental_commission_percent"
              size="lg"
              type="number"
              min="0"
              max="50"
              step="0.5"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Min. Payout Withdrawal (₦)">
            <UInput
              v-model.number="form.min_payout_amount"
              size="lg"
              type="number"
              min="100"
              step="100"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Store Verification Fee (₦)">
            <UInput
              v-model.number="form.verification_fee_ngn"
              size="lg"
              type="number"
              min="0"
              step="500"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Standard Ad Rate / Day (₦)">
            <UInput
              v-model.number="form.ad_daily_rate_ngn"
              size="lg"
              type="number"
              min="0"
              step="100"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Homepage Featured Ad / Day (₦)">
            <UInput
              v-model.number="form.ad_featured_daily_rate_ngn"
              size="lg"
              type="number"
              min="0"
              step="100"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Free Active Jobs Quota / Employer">
            <UInput
              v-model.number="form.free_active_jobs_limit"
              size="lg"
              type="number"
              min="0"
              max="50"
              step="1"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Extra Job Slot Fee (₦)">
            <UInput
              v-model.number="form.extra_job_post_fee_ngn"
              size="lg"
              type="number"
              min="0"
              step="100"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Featured Job Boost — 14 Days (₦)">
            <UInput
              v-model.number="form.featured_job_boost_fee_ngn"
              size="lg"
              type="number"
              min="0"
              step="100"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>
        </div>
      </div>

      <!-- 2. Trove Logistics & Retail Delivery Rates -->
      <div class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6">
        <div class="border-b border-default pb-3.5">
          <h3 class="text-base font-extrabold text-highlighted">
            2. Trove Logistics & Retail Delivery Rates
          </h3>
          <p class="text-xs text-muted">
            Delivery fees collected by Trove per seller package based on buyer & store location
          </p>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <UFormField label="Same-City Delivery (₦)">
            <UInput
              v-model.number="form.delivery_same_city_ngn"
              size="lg"
              type="number"
              min="0"
              step="100"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Same-State / Other Town (₦)">
            <UInput
              v-model.number="form.delivery_same_state_ngn"
              size="lg"
              type="number"
              min="0"
              step="100"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Interstate Delivery (₦)">
            <UInput
              v-model.number="form.delivery_interstate_ngn"
              size="lg"
              type="number"
              min="0"
              step="100"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Urgent Express Surcharge (₦)">
            <UInput
              v-model.number="form.delivery_express_surcharge_ngn"
              size="lg"
              type="number"
              min="0"
              step="100"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>

          <UFormField
            label="Free Standard Delivery Min. (₦)"
            hint="Set to 0 to disable free shipping"
          >
            <UInput
              v-model.number="form.free_delivery_threshold_ngn"
              size="lg"
              type="number"
              min="0"
              step="500"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>
        </div>
      </div>
      <!-- 3. Trove Kitchen Commission & Hot-Food Delivery Rates -->
      <div class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6">
        <div class="border-b border-default pb-3.5">
          <h3 class="text-base font-extrabold text-highlighted">
            3. Trove Kitchen & Hot-Food Delivery Rates
          </h3>
          <p class="text-xs text-muted">
            Commission applies to meal subtotals only (100% of takeaway packaging goes to the
            kitchen; rider fee splits per Section 4)
          </p>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <UFormField label="Kitchen Food Commission (%)">
            <UInput
              v-model.number="form.kitchen_commission_percent"
              size="lg"
              type="number"
              min="0"
              max="50"
              step="0.5"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Same-City Hot Food Delivery (₦)">
            <UInput
              v-model.number="form.kitchen_delivery_fee_ngn"
              size="lg"
              type="number"
              min="0"
              step="100"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Priority Hot Express Surcharge (₦)">
            <UInput
              v-model.number="form.kitchen_express_surcharge_ngn"
              size="lg"
              type="number"
              min="0"
              step="100"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>
        </div>
      </div>

      <!-- 4. Trove Riders & Heavy-Load Vehicle Rates -->
      <div class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6">
        <div class="border-b border-default pb-3.5">
          <h3 class="text-base font-extrabold text-highlighted">
            4. Trove Riders & Heavy-Load Vehicle Rates
          </h3>
          <p class="text-xs text-muted">
            Platform cut on total delivery charges (default 15%), minimum rider cash-out, and Keke /
            Mini Van heavy-load surcharges
          </p>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <UFormField label="Rider Commission Cut (%)">
            <UInput
              v-model.number="form.rider_commission_percent"
              size="lg"
              type="number"
              min="0"
              max="50"
              step="0.5"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Min. Rider Payout (₦)">
            <UInput
              v-model.number="form.min_rider_payout_ngn"
              size="lg"
              type="number"
              min="500"
              step="100"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Tricycle / Keke Surcharge (₦)">
            <UInput
              v-model.number="form.delivery_tricycle_surcharge_ngn"
              size="lg"
              type="number"
              min="0"
              step="500"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Mini Van Surcharge (₦)">
            <UInput
              v-model.number="form.delivery_van_surcharge_ngn"
              size="lg"
              type="number"
              min="0"
              step="500"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>
        </div>

        <div v-if="isSuperAdmin" class="hidden justify-end pt-2 lg:flex">
          <UButton
            type="submit"
            size="lg"
            color="primary"
            variant="solid"
            icon="i-mdi-content-save-outline"
            label="Save Platform Settings"
            class="min-h-11 rounded-full px-6 font-extrabold"
            :loading="saving"
          />
        </div>
      </div>

      <!-- Fixed Thumb-Friendly Mobile Bottom Save Bar (< 1024px) -->
      <div
        v-if="isSuperAdmin"
        class="fixed inset-x-0 bottom-16 z-30 border-t border-default bg-default/95 px-4 py-3 backdrop-blur-md lg:hidden"
      >
        <UButton
          type="submit"
          block
          size="lg"
          color="primary"
          variant="solid"
          icon="i-mdi-content-save-outline"
          label="Save Platform Settings"
          class="min-h-12 rounded-2xl font-extrabold"
          :loading="saving"
        />
      </div>
    </form>
    <!-- Admin Audit Trail -->
    <div class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6">
      <div class="border-b border-default pb-3.5">
        <h3 class="text-base font-extrabold text-highlighted">Recent Admin Audit Log</h3>
        <p class="text-xs text-muted">
          Immutable log of payout approvals, dispute rulings, verifications, and settings updates
        </p>
      </div>

      <div v-if="data.auditLogs.length === 0" class="py-10 text-center text-xs text-muted">
        No admin actions logged yet.
      </div>

      <div v-else class="divide-y divide-default">
        <div
          v-for="log in data.auditLogs"
          :key="log.id"
          class="flex flex-col justify-between gap-2 py-3.5 text-xs first:pt-1 last:pb-1 sm:flex-row sm:items-start"
        >
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <UBadge color="primary" variant="subtle" size="xs" class="font-extrabold uppercase">
                {{ log.action_type.replace('_', ' ') }}
              </UBadge>
              <span class="text-sm font-bold text-highlighted">{{ log.summary }}</span>
            </div>
            <div class="text-muted">
              By <strong class="text-highlighted">{{ log.actor_email || 'Admin' }}</strong> ({{
                log.actor_role
              }})
            </div>
          </div>

          <span class="shrink-0 text-[11px] font-medium text-dimmed">
            {{ new Date(log.created_at).toLocaleString('en-NG') }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
