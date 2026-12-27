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
    class="space-y-3 rounded-2xl border p-4 text-xs sm:p-4.5"
    :class="
      dispute.status === 'resolved'
        ? 'border-success/35 bg-success/10'
        : 'border-error/35 bg-error/10'
    "
  >
    <!-- Header Row -->
    <div class="flex flex-wrap items-center justify-between gap-2.5">
      <div class="flex flex-wrap items-center gap-2">
        <span
          class="grid size-8 shrink-0 place-items-center rounded-xl"
          :class="
            dispute.status === 'resolved' ? 'bg-success/15 text-success' : 'bg-error/15 text-error'
          "
        >
          <UIcon
            :name="
              dispute.status === 'resolved'
                ? 'i-mdi-check-circle-outline'
                : 'i-mdi-alert-circle-outline'
            "
            class="size-4.5"
          />
        </span>

        <div>
          <div
            class="text-xs font-extrabold sm:text-sm"
            :class="dispute.status === 'resolved' ? 'text-success' : 'text-error'"
          >
            {{ reasonLabels[dispute.reason] ?? dispute.reason }}
          </div>
          <div class="text-[11px] text-muted">Buyer Reported Delivery Issue</div>
        </div>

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
          class="font-extrabold uppercase"
        >
          {{ dispute.status.replace('_', ' ') }}
        </UBadge>
      </div>

      <UButton
        v-if="!isReplying && dispute.status !== 'resolved'"
        size="md"
        color="primary"
        variant="soft"
        icon="i-mdi-reply"
        :label="dispute.seller_response ? 'Edit Response' : 'Reply to Buyer'"
        class="min-h-10 rounded-full px-4 font-bold"
        @click="openReply"
      />
    </div>

    <!-- Buyer Description -->
    <p class="whitespace-pre-line rounded-xl bg-default/75 p-3 leading-relaxed text-default">
      {{ dispute.description }}
    </p>

    <!-- Existing Seller Response -->
    <div
      v-if="dispute.seller_response && !isReplying"
      class="rounded-xl border border-default bg-default p-3 text-default shadow-2xs"
    >
      <div class="mb-1 text-[11px] font-extrabold tracking-wider text-primary uppercase">
        Your Response
      </div>
      <div class="whitespace-pre-line leading-relaxed">{{ dispute.seller_response }}</div>
    </div>

    <!-- Inline Reply Form -->
    <form v-if="isReplying" class="space-y-2.5 pt-1" @submit.prevent="handleSendResponse">
      <UTextarea
        v-model="replyText"
        :rows="3"
        placeholder="Explain the delivery update, rider contact, or replacement plan for the buyer..."
        class="w-full"
      />

      <div class="flex justify-end gap-2">
        <UButton
          size="md"
          color="neutral"
          variant="ghost"
          label="Cancel"
          class="min-h-10 rounded-full px-4 font-bold"
          :disabled="saving"
          @click="isReplying = false"
        />
        <UButton
          type="submit"
          size="md"
          color="primary"
          variant="solid"
          icon="i-mdi-send"
          label="Send Response"
          class="min-h-10 rounded-full px-5 font-extrabold"
          :loading="saving"
        />
      </div>
    </form>
  </div>
</template>
