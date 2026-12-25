<script setup lang="ts">
interface PlatformSettingsRow {
  retail_commission_percent: number
  rental_commission_percent: number
  kitchen_commission_percent: number
  min_payout_amount: number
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
  min_payout_amount: 1000,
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
  free_delivery_threshold_ngn: 0,
  kitchen_commission_percent: 10,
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
    form.min_payout_amount = Number(s.min_payout_amount ?? 1000)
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
    form.free_delivery_threshold_ngn = Number(s.free_delivery_threshold_ngn ?? 0)
    form.kitchen_commission_percent = Number(s.kitchen_commission_percent ?? 10)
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
    <!-- Pricing & Commission Configuration -->
    <div class="space-y-4 rounded-2xl border border-default bg-default p-5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-base font-bold text-highlighted">Platform Commission & Pricing Rules</h3>
          <p class="text-xs text-muted">
            Live rates used across seller payouts, verification badge checkout, sponsored ads,
            employer jobs, and Trove Logistics
          </p>
        </div>
        <div class="flex items-center gap-2">
          <UBadge
            :color="isSuperAdmin ? 'primary' : 'neutral'"
            variant="subtle"
            size="xs"
            :label="isSuperAdmin ? 'Super Admin Editable' : 'Read-Only View'"
          />
          <UButton
            round
            size="xs"
            color="neutral"
            variant="outline"
            icon="i-mdi-refresh"
            :loading="status === 'pending'"
            @click="refresh()"
          />
        </div>
      </div>

      <form class="space-y-5" @submit.prevent="handleSaveSettings">
        <!-- Commissions, Ads & Jobs -->
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <UFormField label="Retail Commission (%)">
            <UInput
              v-model.number="form.retail_commission_percent"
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
              type="number"
              min="0"
              step="100"
              :disabled="!isSuperAdmin"
              class="w-full"
            />
          </UFormField>
        </div>

        <USeparator />

        <!-- Trove-Managed Delivery & Express Logistics Rates -->
        <div class="space-y-3">
          <div>
            <h4 class="text-sm font-bold text-highlighted">Trove Logistics & Delivery Rates</h4>
            <p class="text-xs text-muted">
              Delivery fees collected by Trove per seller package based on buyer & store location
            </p>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <UFormField label="Same-City Delivery (₦)">
              <UInput
                v-model.number="form.delivery_same_city_ngn"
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
                type="number"
                min="0"
                step="500"
                :disabled="!isSuperAdmin"
                class="w-full"
              />
            </UFormField>
          </div>
        </div>

        <USeparator />

        <!-- Trove Kitchen Commission & Hot-Food Delivery Rates -->
        <div class="space-y-3">
          <div>
            <h4 class="text-sm font-bold text-highlighted">Trove Kitchen & Catering Rates</h4>
            <p class="text-xs text-muted">
              Commission applies to meal subtotals only (100% of takeaway packaging goes to the
              kitchen; 100% of rider fee goes to Trove Logistics)
            </p>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <UFormField label="Kitchen Food Commission (%)">
              <UInput
                v-model.number="form.kitchen_commission_percent"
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
                type="number"
                min="0"
                step="100"
                :disabled="!isSuperAdmin"
                class="w-full"
              />
            </UFormField>
          </div>
        </div>

        <div v-if="isSuperAdmin" class="flex justify-end">
          <UButton
            type="submit"
            color="primary"
            variant="solid"
            icon="i-mdi-content-save-outline"
            label="Save Platform Settings"
            class="rounded-full font-bold"
            :loading="saving"
          />
        </div>
      </form>
    </div>
    <!-- Admin Audit Trail -->
    <div class="space-y-3 rounded-2xl border border-default bg-default p-5">
      <div>
        <h3 class="text-base font-bold text-highlighted">Recent Admin Audit Log</h3>
        <p class="text-xs text-muted">
          Immutable log of payout approvals, dispute rulings, verifications, and settings updates
        </p>
      </div>

      <div v-if="data.auditLogs.length === 0" class="py-8 text-center text-xs text-muted">
        No admin actions logged yet.
      </div>

      <div v-else class="divide-y divide-default">
        <div
          v-for="log in data.auditLogs"
          :key="log.id"
          class="flex flex-wrap items-start justify-between gap-2 py-3 text-xs first:pt-0 last:pb-0"
        >
          <div class="space-y-0.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <UBadge color="primary" variant="soft" size="xs" class="uppercase">
                {{ log.action_type.replace('_', ' ') }}
              </UBadge>
              <span class="font-bold text-highlighted">{{ log.summary }}</span>
            </div>
            <div class="text-muted">
              By <strong>{{ log.actor_email || 'Admin' }}</strong> ({{ log.actor_role }})
            </div>
          </div>

          <span class="shrink-0 text-[11px] text-dimmed">
            {{ new Date(log.created_at).toLocaleString('en-NG') }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
