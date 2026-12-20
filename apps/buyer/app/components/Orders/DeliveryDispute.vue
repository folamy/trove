<script setup lang="ts">
// oxlint-disable vue/require-default-prop
type DisputeRow = Database['public']['Tables']['order_disputes']['Row']

const { orderId, orderStatus, line, dispute } = defineProps<{
  orderId: string
  orderStatus?: string | null
  line: OrderItemWithProduct & { seller_id?: string }
  dispute?: DisputeRow | null
}>()

const emit = defineEmits<{
  updated: []
}>()

const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)

const disputeReasons = [
  { label: 'Item Not Received (Delayed / Missing)', value: 'not_received' },
  { label: 'Damaged or Defective Item', value: 'damaged_item' },
  { label: 'Wrong Item / Color / Size Delivered', value: 'wrong_item' },
  { label: 'Missing Parts or Accessories', value: 'missing_parts' },
  { label: 'Seller or Rider Unresponsive', value: 'seller_unresponsive' },
  { label: 'Other Issue', value: 'other' }
] as const

type DisputeReason = (typeof disputeReasons)[number]['value']

const showModal = ref(false)
const submitting = ref(false)
const resolving = ref(false)

const form = reactive({
  reason: 'not_received' as DisputeReason,
  description: ''
})

const canReport = computed(() => {
  const status = orderStatus?.toLowerCase()
  return Boolean(!dispute && status && status !== 'pending' && status !== 'cancelled')
})

function openModal() {
  form.reason = 'not_received'
  form.description = ''
  showModal.value = true
}

async function handleSubmit() {
  if (!uid.value) {
    return
  }
  if (form.description.trim().length < 10) {
    notify({ message: 'Please describe the issue in at least 10 characters', type: 'warning' })
    return
  }
  if (!line.seller_id) {
    notify({ message: 'Seller details missing for this item', type: 'negative' })
    return
  }

  submitting.value = true
  try {
    const { error } = await supabase.from('order_disputes').insert({
      order_id: orderId,
      order_item_id: line.id,
      buyer_id: uid.value,
      seller_id: line.seller_id,
      reason: form.reason,
      description: form.description.trim()
    })

    if (error) {
      throw error
    }

    notify({
      message: 'Delivery issue reported. The seller has been notified to respond.',
      type: 'positive'
    })
    showModal.value = false
    emit('updated')
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not submit delivery issue'
    notify({ message: msg, type: 'negative' })
  } finally {
    submitting.value = false
  }
}

async function handleResolve() {
  if (!dispute) {
    return
  }
  resolving.value = true
  try {
    const { error } = await supabase
      .from('order_disputes')
      .update({ status: 'resolved', updated_at: new Date().toISOString() })
      .eq('id', dispute.id)

    if (error) {
      throw error
    }

    notify({ message: 'Issue marked as resolved', type: 'positive' })
    emit('updated')
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not update dispute'
    notify({ message: msg, type: 'negative' })
  } finally {
    resolving.value = false
  }
}
</script>

<template>
  <div>
    <!-- Active or Resolved Dispute Card -->
    <div
      v-if="dispute"
      class="space-y-1.5 rounded-xl border border-error/30 bg-error/10 p-3 text-xs"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-bold text-error">
          Delivery Issue Reported ({{ dispute.status.replace('_', ' ').toUpperCase() }})
        </span>
        <UButton
          v-if="dispute.status !== 'resolved'"
          size="xs"
          color="success"
          variant="outline"
          label="Mark Resolved"
          class="rounded-full"
          :loading="resolving"
          @click="handleResolve"
        />
      </div>

      <p class="text-default">{{ dispute.description }}</p>

      <p v-if="dispute.seller_response" class="rounded-lg bg-default/80 p-2 text-default">
        <strong>Seller Response:</strong> {{ dispute.seller_response }}
      </p>
    </div>

    <!-- Trigger Button -->
    <div v-else-if="canReport" class="flex justify-end">
      <UButton
        size="xs"
        color="error"
        variant="ghost"
        icon="i-mdi-alert-circle-outline"
        label="Report Delivery Issue"
        @click="openModal"
      />
    </div>

    <!-- Report Issue Modal -->
    <UModal v-model:open="showModal" title="Report a Delivery Issue">
      <template #body>
        <form class="space-y-4" @submit.prevent="handleSubmit">
          <p class="text-xs text-muted">
            Reporting an issue for
            <strong class="text-highlighted">{{ line.items?.name }}</strong>. Do not share your
            6-digit Handover PIN until the issue is resolved.
          </p>

          <UFormField label="What went wrong? *">
            <USelect
              v-model="form.reason"
              :items="[...disputeReasons]"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Describe the issue *">
            <UTextarea
              v-model="form.description"
              :rows="4"
              placeholder="Share details (e.g., rider hasn't arrived, wrong size delivered, packaging damaged)..."
              class="w-full"
            />
          </UFormField>

          <div class="flex justify-end gap-2 pt-1">
            <UButton color="neutral" variant="ghost" label="Cancel" @click="showModal = false" />
            <UButton
              type="submit"
              color="error"
              variant="solid"
              icon="i-mdi-alert-circle-outline"
              label="Submit Report"
              class="rounded-full font-bold"
              :loading="submitting"
            />
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
