<script setup lang="ts">
type DisputeRow = Database['public']['Tables']['order_disputes']['Row']

const { dispute } = defineProps<{
  dispute: DisputeRow
}>()

const emit = defineEmits<{
  updated: []
}>()

const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const sellerId = computed(() => user.value?.sub ?? user.value?.id ?? null)

const reasonLabels: Record<string, string> = {
  not_received: 'Item Not Received',
  damaged_item: 'Damaged or Defective Item',
  wrong_item: 'Wrong Item / Color / Size',
  missing_parts: 'Missing Parts or Accessories',
  seller_unresponsive: 'Seller or Rider Unresponsive',
  other: 'Other Delivery Issue'
}

const isReplying = ref(false)
const replyText = ref('')
const saving = ref(false)

function openReply() {
  replyText.value = dispute.seller_response ?? ''
  isReplying.value = true
}

async function handleSendResponse() {
  if (!sellerId.value) {
    return
  }
  const clean = replyText.value.trim()
  if (clean.length < 5) {
    notify({ message: 'Please enter a response of at least 5 characters', type: 'warning' })
    return
  }

  saving.value = true
  try {
    const { error } = await supabase
      .from('order_disputes')
      .update({
        seller_response: clean,
        status: 'seller_responded',
        updated_at: new Date().toISOString()
      })
      .eq('id', dispute.id)
      .eq('seller_id', sellerId.value)

    if (error) {
      throw error
    }

    notify({ message: 'Response sent to buyer', type: 'positive' })
    isReplying.value = false
    emit('updated')
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not send response'
    notify({ message: msg, type: 'negative' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div
    class="space-y-2.5 rounded-xl border p-3.5 text-xs"
    :class="
      dispute.status === 'resolved'
        ? 'border-success/30 bg-success/10'
        : 'border-error/30 bg-error/10'
    "
  >
    <!-- Header Row -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-1.5">
        <UIcon
          :name="
            dispute.status === 'resolved'
              ? 'i-mdi-check-circle-outline'
              : 'i-mdi-alert-circle-outline'
          "
          class="size-4 shrink-0"
          :class="dispute.status === 'resolved' ? 'text-success' : 'text-error'"
        />
        <span
          class="font-bold"
          :class="dispute.status === 'resolved' ? 'text-success' : 'text-error'"
        >
          Buyer Reported Issue: {{ reasonLabels[dispute.reason] ?? dispute.reason }}
        </span>
        <UBadge
          :color="
            dispute.status === 'resolved'
              ? 'success'
              : dispute.status === 'seller_responded'
                ? 'info'
                : 'error'
          "
          variant="subtle"
          size="xs"
          class="uppercase"
        >
          {{ dispute.status.replace('_', ' ') }}
        </UBadge>
      </div>

      <UButton
        v-if="!isReplying && dispute.status !== 'resolved'"
        size="xs"
        color="primary"
        variant="outline"
        icon="i-mdi-reply"
        :label="dispute.seller_response ? 'Edit Response' : 'Reply to Buyer'"
        class="rounded-full"
        @click="openReply"
      />
    </div>

    <!-- Buyer Description -->
    <p class="whitespace-pre-line leading-relaxed text-default">
      {{ dispute.description }}
    </p>

    <!-- Existing Seller Response -->
    <div
      v-if="dispute.seller_response && !isReplying"
      class="rounded-lg border border-default bg-default/85 p-2.5 text-default"
    >
      <span class="font-bold text-highlighted">Your Response: </span>
      <span class="whitespace-pre-line">{{ dispute.seller_response }}</span>
    </div>

    <!-- Inline Reply Form -->
    <form v-if="isReplying" class="space-y-2 pt-1" @submit.prevent="handleSendResponse">
      <UTextarea
        v-model="replyText"
        :rows="3"
        placeholder="Explain the delivery update, rider contact, or replacement plan for the buyer..."
        class="w-full"
      />

      <div class="flex justify-end gap-2">
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          label="Cancel"
          :disabled="saving"
          @click="isReplying = false"
        />
        <UButton
          type="submit"
          size="xs"
          color="primary"
          variant="solid"
          icon="i-mdi-send"
          label="Send Response"
          class="rounded-full font-semibold"
          :loading="saving"
        />
      </div>
    </form>
  </div>
</template>
