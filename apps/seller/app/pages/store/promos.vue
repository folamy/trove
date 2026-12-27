<script setup lang="ts">
definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

const { pageTitle, setPageTitle } = usePageTitle()
const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const { confirm } = useConfirmDialog()
const formatPrice = (price: number) => usePriceFormatter(price)

const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)

const showCreateModal = ref(false)
const creating = ref(false)
const togglingId = ref<string | null>(null)
const statusFilter = ref<'all' | 'active' | 'paused'>('all')

const form = reactive({
  code: '',
  discount_type: 'percent' as 'percent' | 'fixed',
  discount_value: 10,
  min_order_amount: 0,
  max_discount_amount: null as number | null,
  usage_limit: null as number | null,
  expires_at: ''
})

const discountTypeOptions: { label: string; value: 'percent' | 'fixed' }[] = [
  { label: 'Percentage (%)', value: 'percent' },
  { label: 'Fixed Amount', value: 'fixed' }
]

const {
  data: promos,
  status,
  refresh
} = await useAsyncData(
  () => `seller-promos-${uid.value ?? 'anon'}`,
  async () => {
    if (!uid.value) {
      return []
    }
    const { data, error } = await supabase
      .from('promo_codes')
      .select('*')
      .eq('seller_id', uid.value)
      .order('created_at', { ascending: false })

    if (error) {
      return []
    }
    return data ?? []
  },
  { default: () => [], watch: [uid] }
)

const promoStats = computed(() => {
  const activeCount = promos.value.filter(p => p.is_active).length
  const totalUses = promos.value.reduce((sum, p) => sum + Number(p.used_count ?? 0), 0)
  return { activeCount, totalUses }
})

const filteredPromos = computed(() =>
  promos.value.filter(p => {
    if (statusFilter.value === 'active') {
      return p.is_active
    }
    if (statusFilter.value === 'paused') {
      return !p.is_active
    }
    return true
  })
)

function generateRandomCode() {
  const random = Math.random().toString(36).substring(2, 7).toUpperCase()
  form.code = `TROVE${random}`
}

async function handleCreatePromo() {
  if (!uid.value) {
    return
  }
  const cleanCode = form.code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
  if (cleanCode.length < 3) {
    notify({ message: 'Promo code must be at least 3 letters/numbers', type: 'warning' })
    return
  }
  if (form.discount_type === 'percent' && (form.discount_value <= 0 || form.discount_value > 90)) {
    notify({ message: 'Percentage discount must be between 1% and 90%', type: 'warning' })
    return
  }
  if (form.discount_type === 'fixed' && form.discount_value <= 0) {
    notify({ message: 'Fixed discount amount must be greater than 0', type: 'warning' })
    return
  }

  creating.value = true
  try {
    const { error } = await supabase.from('promo_codes').insert({
      seller_id: uid.value,
      code: cleanCode,
      discount_type: form.discount_type,
      discount_value: Number(form.discount_value),
      min_order_amount: Math.max(0, Number(form.min_order_amount || 0)),
      max_discount_amount:
        form.discount_type === 'percent' && form.max_discount_amount
          ? Number(form.max_discount_amount)
          : null,
      // oxlint-disable-next-line unicorn/max-nested-calls
      usage_limit: form.usage_limit ? Math.max(1, Math.floor(Number(form.usage_limit))) : null,
      expires_at: form.expires_at ? new Date(form.expires_at).toISOString() : null,
      is_active: true
    })

    if (error) {
      throw error
    }

    notify({ message: `Promo code ${cleanCode} created!`, type: 'positive' })
    showCreateModal.value = false
    form.code = ''
    form.discount_value = 10
    form.min_order_amount = 0
    form.max_discount_amount = null
    form.usage_limit = null
    form.expires_at = ''
    await refresh()
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not create promo code'
    notify({ message: msg, type: 'negative' })
  } finally {
    creating.value = false
  }
}

async function togglePromoActive(id: string, current: boolean) {
  togglingId.value = id
  try {
    const { error } = await supabase
      .from('promo_codes')
      .update({ is_active: !current, updated_at: new Date().toISOString() })
      .eq('id', id)

    if (error) {
      throw error
    }
    await refresh()
  } finally {
    togglingId.value = null
  }
}

async function copyCode(code: string) {
  await navigator.clipboard.writeText(code)
  notify({ message: `Copied "${code}" to clipboard`, type: 'info' })
}

async function handleDeletePromo(id: string, code: string) {
  const ok = await confirm({
    title: 'Delete Promo Code',
    message: `Are you sure you want to delete "${code}"?`,
    confirmLabel: 'Delete',
    confirmColor: 'error'
  })
  if (!ok) {
    return
  }

  const { error } = await supabase.from('promo_codes').delete().eq('id', id)
  if (error) {
    notify({ message: error.message, type: 'negative' })
    return
  }
  notify({ message: 'Promo code deleted', type: 'info' })
  await refresh()
}

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'Promo & Coupon Codes',
    caption: 'Create shareable discount codes to boost repeat purchases'
  })
})
</script>
<template>
  <div class="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
    <!-- Dark Coupon Studio Hero Banner -->
    <section
      class="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7"
    >
      <div class="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        <div class="space-y-1.5">
          <UBadge
            color="primary"
            variant="subtle"
            size="sm"
            icon="i-mdi-ticket-percent-outline"
            label="PROMOTIONS & COUPON STUDIO"
            class="font-extrabold"
          />
          <h2 class="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Store Promo & Discount Codes
          </h2>
          <p class="max-w-xl text-xs text-slate-300 sm:text-sm">
            Share custom codes on WhatsApp or Instagram—buyers apply them directly at checkout.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <UButton
            size="lg"
            color="neutral"
            variant="ghost"
            icon="i-mdi-refresh"
            aria-label="Refresh promo codes"
            class="min-h-11 min-w-11 justify-center rounded-2xl border border-white/25 bg-white/10 text-white hover:bg-white/20"
            :loading="status === 'pending'"
            @click="refresh()"
          />
          <UButton
            size="lg"
            color="primary"
            variant="solid"
            icon="i-mdi-plus"
            label="Create Promo Code"
            class="min-h-11 flex-1 justify-center rounded-2xl px-5 font-extrabold sm:flex-initial"
            @click="showCreateModal = true"
          />
        </div>
      </div>

      <!-- 3 Coupon Performance KPI Tiles -->
      <div class="mt-5 grid grid-cols-3 gap-2.5 sm:gap-4">
        <div class="rounded-2xl border border-white/15 bg-white/5 p-3.5 sm:p-4">
          <div class="text-[11px] font-semibold text-slate-300 sm:text-xs">Total Coupons</div>
          <div class="mt-1 text-xl font-extrabold text-white sm:text-2xl">{{ promos.length }}</div>
        </div>

        <div class="rounded-2xl border border-white/15 bg-white/5 p-3.5 sm:p-4">
          <div class="text-[11px] font-semibold text-emerald-300 sm:text-xs">Active Codes</div>
          <div class="mt-1 text-xl font-extrabold text-emerald-400 sm:text-2xl">
            {{ promoStats.activeCount }}
          </div>
        </div>

        <div class="rounded-2xl border border-white/15 bg-white/5 p-3.5 sm:p-4">
          <div class="text-[11px] font-semibold text-amber-300 sm:text-xs">Total Uses</div>
          <div class="mt-1 text-xl font-extrabold text-amber-400 sm:text-2xl">
            {{ promoStats.totalUses }}
          </div>
        </div>
      </div>
    </section>

    <!-- Status Filter Chips -->
    <section
      v-if="promos.length > 0"
      class="flex flex-wrap gap-2 rounded-3xl border border-default bg-default p-3.5 shadow-xs sm:px-5"
    >
      <UButton
        v-for="pill in [
          { label: `All (${promos.length})`, value: 'all' },
          { label: 'Active', value: 'active' },
          { label: 'Paused', value: 'paused' }
        ]"
        :key="pill.value"
        size="md"
        :color="statusFilter === pill.value ? 'primary' : 'neutral'"
        :variant="statusFilter === pill.value ? 'solid' : 'outline'"
        :label="pill.label"
        class="min-h-10 rounded-full px-4 font-bold"
        @click="statusFilter = pill.value as typeof statusFilter"
      />
    </section>
    <!-- Loading Skeletons -->
    <div v-if="status === 'pending'" class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <USkeleton v-for="n in 4" :key="n" class="h-44 rounded-3xl" />
    </div>

    <!-- Empty State -->
    <div
      v-else-if="filteredPromos.length === 0"
      class="flex flex-col items-center justify-center gap-3 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-xs"
    >
      <span class="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
        <UIcon name="i-mdi-ticket-percent-outline" class="size-8" />
      </span>
      <h3 class="text-base font-extrabold text-highlighted">
        {{ promos.length === 0 ? 'No promo codes yet' : 'No coupons in this view' }}
      </h3>
      <p class="max-w-md text-xs text-muted">
        Create a percentage or fixed discount code to reward loyal shoppers and drive repeat orders.
      </p>
      <UButton
        size="lg"
        color="primary"
        icon="i-mdi-plus"
        label="Create Your First Coupon"
        class="mt-1 min-h-11 rounded-full px-6 font-extrabold"
        @click="showCreateModal = true"
      />
    </div>

    <!-- Ticket-Style Promo Cards Grid -->
    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <article
        v-for="promo in filteredPromos"
        :key="promo.id"
        class="flex flex-col justify-between gap-4 rounded-3xl border border-default bg-default p-4 shadow-xs transition hover:border-primary/40 sm:p-5"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="space-y-2">
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="inline-flex min-h-10 items-center gap-2 rounded-xl border-2 border-dashed border-primary bg-primary/10 px-3.5 py-1.5 font-mono text-sm font-extrabold text-primary transition hover:bg-primary/15 active:scale-[0.99]"
                @click="copyCode(promo.code)"
              >
                <span>{{ promo.code }}</span>
                <UIcon name="i-mdi-content-copy" class="size-4" />
              </button>
            </div>

            <div class="text-2xl font-extrabold text-highlighted">
              {{
                promo.discount_type === 'percent'
                  ? `${promo.discount_value}% OFF`
                  : `${formatPrice(Number(promo.discount_value))} OFF`
              }}
            </div>
          </div>

          <UBadge
            :color="promo.is_active ? 'success' : 'neutral'"
            variant="subtle"
            size="md"
            :label="promo.is_active ? 'Active' : 'Paused'"
            class="font-extrabold"
          />
        </div>

        <div class="flex flex-wrap gap-2 text-xs text-muted">
          <span
            v-if="Number(promo.min_order_amount) > 0"
            class="rounded-lg bg-elevated/60 px-2.5 py-1 font-medium"
          >
            Min spend: {{ formatPrice(Number(promo.min_order_amount)) }}
          </span>
          <span
            v-if="promo.max_discount_amount"
            class="rounded-lg bg-elevated/60 px-2.5 py-1 font-medium"
          >
            Cap: {{ formatPrice(Number(promo.max_discount_amount)) }}
          </span>
          <span class="rounded-lg bg-elevated/60 px-2.5 py-1 font-medium">
            Used: <strong class="text-highlighted">{{ promo.used_count }}</strong>
            <span v-if="promo.usage_limit"> / {{ promo.usage_limit }}</span>
          </span>
          <span v-if="promo.expires_at" class="rounded-lg bg-elevated/60 px-2.5 py-1 font-medium">
            Expires {{ new Date(promo.expires_at).toLocaleDateString() }}
          </span>
        </div>

        <div class="flex items-center justify-between border-t border-default pt-3">
          <div class="flex items-center gap-2.5">
            <USwitch
              :model-value="promo.is_active"
              size="md"
              color="success"
              :disabled="togglingId === promo.id"
              @update:model-value="togglePromoActive(promo.id, promo.is_active)"
            />
            <span class="text-xs font-bold text-highlighted">
              {{ promo.is_active ? 'Enabled' : 'Disabled' }}
            </span>
          </div>

          <UButton
            size="md"
            color="error"
            variant="ghost"
            icon="i-mdi-delete-outline"
            aria-label="Delete promo code"
            class="min-h-10 min-w-10 justify-center rounded-xl"
            @click="handleDeletePromo(promo.id, promo.code)"
          />
        </div>
      </article>
    </div>
    <!-- Create Promo Modal -->
    <UModal v-model:open="showCreateModal" title="Create Store Promo Code">
      <template #body>
        <form class="space-y-4" @submit.prevent="handleCreatePromo">
          <UFormField label="Coupon Code *">
            <div class="flex gap-2">
              <UInput
                v-model="form.code"
                size="lg"
                placeholder="e.g., SAVE10"
                class="flex-1 font-mono uppercase"
              />
              <UButton
                type="button"
                size="lg"
                color="neutral"
                variant="outline"
                icon="i-mdi-auto-fix"
                label="Generate"
                class="min-h-11 rounded-xl font-bold"
                @click="generateRandomCode"
              />
            </div>
          </UFormField>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <UFormField label="Discount Type *">
              <USelect
                v-model="form.discount_type"
                size="lg"
                :items="discountTypeOptions"
                value-key="value"
                class="w-full"
              />
            </UFormField>

            <UFormField
              :label="form.discount_type === 'percent' ? 'Discount (%) *' : 'Discount Amount *'"
            >
              <UInput
                v-model.number="form.discount_value"
                size="lg"
                type="number"
                min="1"
                :max="form.discount_type === 'percent' ? 90 : undefined"
                class="w-full"
              />
            </UFormField>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <UFormField label="Min. Order Spend (Optional)">
              <UInput
                v-model.number="form.min_order_amount"
                size="lg"
                type="number"
                min="0"
                placeholder="0"
                class="w-full"
              />
            </UFormField>

            <UFormField
              v-if="form.discount_type === 'percent'"
              label="Max. Discount Cap (Optional)"
            >
              <UInput
                v-model.number="form.max_discount_amount"
                size="lg"
                type="number"
                min="0"
                placeholder="No cap"
                class="w-full"
              />
            </UFormField>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <UFormField label="Total Usage Limit (Optional)">
              <UInput
                v-model.number="form.usage_limit"
                size="lg"
                type="number"
                min="1"
                placeholder="Unlimited"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Expiry Date (Optional)">
              <UInput v-model="form.expires_at" size="lg" type="datetime-local" class="w-full" />
            </UFormField>
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <UButton
              type="button"
              size="md"
              color="neutral"
              variant="ghost"
              label="Cancel"
              class="min-h-11 rounded-full px-4"
              @click="showCreateModal = false"
            />
            <UButton
              type="submit"
              size="lg"
              color="primary"
              variant="solid"
              icon="i-mdi-check"
              label="Create Coupon"
              class="min-h-11 rounded-full px-6 font-extrabold"
              :loading="creating"
            />
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
