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
  <div class="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
    <!-- Top Action Bar -->
    <div
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-default bg-default p-4"
    >
      <div>
        <h2 class="text-base font-bold text-highlighted">Store Coupons ({{ promos.length }})</h2>
        <p class="text-xs text-muted">
          Share codes on WhatsApp or Instagram—buyers apply them at checkout
        </p>
      </div>

      <div class="flex items-center gap-2">
        <UButton
          round
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          :loading="status === 'pending'"
          @click="refresh()"
        />
        <UButton
          size="sm"
          color="primary"
          variant="solid"
          icon="i-mdi-ticket-percent-outline"
          label="Create Promo Code"
          class="rounded-full font-bold"
          @click="showCreateModal = true"
        />
      </div>
    </div>

    <!-- Loading Skeletons -->
    <div v-if="status === 'pending'" class="grid grid-cols-1 gap-3 md:grid-cols-2">
      <USkeleton v-for="n in 4" :key="n" class="h-36 rounded-2xl" />
    </div>

    <!-- Empty State -->
    <div
      v-else-if="promos.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-default bg-default px-4 py-16 text-center"
    >
      <UIcon name="i-mdi-ticket-percent-outline" class="size-12 text-dimmed" />
      <h3 class="text-base font-bold text-highlighted">No promo codes yet</h3>
      <p class="max-w-md text-xs text-muted">
        Create a percentage or fixed discount code to reward loyal shoppers.
      </p>
      <UButton
        color="primary"
        label="Create Your First Coupon"
        class="mt-2 rounded-full font-bold"
        @click="showCreateModal = true"
      />
    </div>

    <!-- Promo Cards Grid -->
    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <article
        v-for="promo in promos"
        :key="promo.id"
        class="flex flex-col justify-between gap-3 rounded-2xl border border-default bg-default p-4"
      >
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              <span
                class="rounded-lg border border-dashed border-primary bg-primary/10 px-2.5 py-1 font-mono text-sm font-extrabold text-primary"
              >
                {{ promo.code }}
              </span>
              <UButton
                round
                size="xs"
                color="neutral"
                variant="ghost"
                icon="i-mdi-content-copy"
                aria-label="Copy promo code"
                @click="copyCode(promo.code)"
              />
            </div>

            <div class="mt-2 text-lg font-extrabold text-highlighted">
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
            size="xs"
            :label="promo.is_active ? 'Active' : 'Paused'"
          />
        </div>

        <div class="space-y-1 text-xs text-muted">
          <div v-if="Number(promo.min_order_amount) > 0">
            Min. spend: {{ formatPrice(Number(promo.min_order_amount)) }}
          </div>
          <div v-if="promo.max_discount_amount">
            Max. discount cap: {{ formatPrice(Number(promo.max_discount_amount)) }}
          </div>
          <div>
            Used: <strong>{{ promo.used_count }}</strong>
            <span v-if="promo.usage_limit"> / {{ promo.usage_limit }} uses</span>
          </div>
          <div v-if="promo.expires_at">
            Expires: {{ new Date(promo.expires_at).toLocaleDateString() }}
          </div>
        </div>

        <div class="flex items-center justify-between border-t border-default pt-3">
          <USwitch
            :model-value="promo.is_active"
            label="Enabled"
            size="sm"
            :disabled="togglingId === promo.id"
            @update:model-value="togglePromoActive(promo.id, promo.is_active)"
          />

          <UButton
            round
            size="xs"
            color="error"
            variant="ghost"
            icon="i-mdi-delete-outline"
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
                placeholder="e.g., SAVE10"
                class="flex-1 font-mono uppercase"
              />
              <UButton
                type="button"
                color="neutral"
                variant="outline"
                label="Generate"
                @click="generateRandomCode"
              />
            </div>
          </UFormField>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <UFormField label="Discount Type *">
              <USelect
                v-model="form.discount_type"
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
                type="number"
                min="1"
                placeholder="Unlimited"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Expiry Date (Optional)">
              <UInput v-model="form.expires_at" type="datetime-local" class="w-full" />
            </UFormField>
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <UButton
              type="button"
              color="neutral"
              variant="ghost"
              label="Cancel"
              @click="showCreateModal = false"
            />
            <UButton
              type="submit"
              color="primary"
              variant="solid"
              icon="i-mdi-check"
              label="Create Coupon"
              class="rounded-full font-bold"
              :loading="creating"
            />
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
