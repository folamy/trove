<script setup lang="ts">
interface SupportMessageRow {
  id: string
  thread_id: string
  sender_id: string
  sender_role: 'user' | 'admin'
  body: string
  created_at: string
}

const {
  portal,
  initialSubject = '',
  initialItemId = '',
  initialRentalId = '',
  initialSellerId = '',
  initialPrompt = ''
} = defineProps<{
  portal: 'buyer' | 'seller'
  initialSubject?: string
  initialItemId?: string
  initialRentalId?: string
  initialSellerId?: string
  initialPrompt?: string
}>()

const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)

const messageInput = ref(initialPrompt)
const sending = ref(false)
const messagesEndRef = ref<HTMLElement | null>(null)

const {
  data: threadData,
  status,
  refresh
} = await useAsyncData(
  () => `concierge-thread-${portal}-${uid.value ?? 'anon'}`,
  async () => {
    if (!uid.value) {
      return { thread: null, messages: [] as SupportMessageRow[] }
    }

    const upsertPayload: Record<string, unknown> = {
      user_id: uid.value,
      portal
    }
    if (initialSubject) {
      upsertPayload.subject = initialSubject
    }
    if (initialItemId) {
      upsertPayload.context_item_id = initialItemId
    }
    if (initialRentalId) {
      upsertPayload.context_rental_id = initialRentalId
    }
    if (initialSellerId) {
      upsertPayload.context_seller_id = initialSellerId
    }

    const { data: thread } = await supabase
      .from('support_threads')
      .upsert(upsertPayload as never, { onConflict: 'user_id,portal' })
      .select('*')
      .single()

    if (!thread) {
      return { thread: null, messages: [] as SupportMessageRow[] }
    }

    const { data: msgs } = await supabase
      .from('support_messages')
      .select('*')
      .eq('thread_id', thread.id)
      .order('created_at', { ascending: true })
      .limit(200)

    if ((thread.user_unread_count ?? 0) > 0) {
      await supabase.from('support_threads').update({ user_unread_count: 0 }).eq('id', thread.id)
    }

    return {
      thread,
      messages: (msgs ?? []) as SupportMessageRow[]
    }
  },
  {
    default: () => ({ thread: null, messages: [] as SupportMessageRow[] }),
    watch: [uid]
  }
)

function scrollToBottom() {
  nextTick(() => {
    messagesEndRef.value?.scrollIntoView({ behavior: 'smooth' })
  })
}

watch(
  () => threadData.value.messages.length,
  () => scrollToBottom()
)

let channel: ReturnType<typeof supabase.channel> | null = null

onMounted(() => {
  scrollToBottom()
  const threadId = threadData.value.thread?.id
  if (!threadId) {
    return
  }

  channel = supabase
    .channel(`concierge-${threadId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'support_messages',
        filter: `thread_id=eq.${threadId}`
      },
      async () => {
        await refresh()
      }
    )
    .subscribe()
})

onBeforeUnmount(() => {
  if (channel) {
    supabase.removeChannel(channel)
  }
})

async function handleSend() {
  const text = messageInput.value.trim()
  const threadId = threadData.value.thread?.id
  if (!text || !threadId || !uid.value || sending.value) {
    return
  }

  sending.value = true
  try {
    const { error } = await supabase.from('support_messages').insert({
      thread_id: threadId,
      sender_id: uid.value,
      sender_role: 'user',
      body: text
    })

    if (error) {
      throw error
    }

    messageInput.value = ''
    await refresh()
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not send message',
      type: 'negative'
    })
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-4xl p-4 sm:p-6">
    <div
      class="flex min-h-[70dvh] flex-col overflow-hidden rounded-2xl border border-default bg-default"
    >
      <!-- Concierge Header -->
      <div
        class="flex flex-wrap items-center justify-between gap-3 border-b border-default bg-elevated/30 px-4 py-3.5"
      >
        <div class="flex items-center gap-3">
          <div class="grid size-10 place-items-center rounded-full bg-primary text-white">
            <UIcon name="i-mdi-headset" class="size-5" />
          </div>
          <div>
            <div class="flex items-center gap-1.5">
              <h2 class="text-sm font-extrabold text-highlighted">Trove Concierge & Support</h2>
              <UIcon name="i-mdi-check-decagram" class="size-4 text-primary" />
            </div>
            <p class="text-xs text-muted">
              {{
                portal === 'buyer'
                  ? 'Ask about product specs, rental dates, or delivery — our team verifies directly with the merchant.'
                  : 'Official Trove Merchant Support & Concierge desk.'
              }}
            </p>
          </div>
        </div>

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

      <!-- Active Inquiry Context Banner -->
      <div
        v-if="threadData.thread?.subject"
        class="flex items-center gap-2 border-b border-default bg-primary/10 px-4 py-2 text-xs text-primary"
      >
        <UIcon name="i-mdi-tag-outline" class="size-4 shrink-0" />
        <span class="truncate font-semibold">Inquiry Topic: {{ threadData.thread.subject }}</span>
      </div>

      <!-- Messages Feed -->
      <div class="flex-1 space-y-3 overflow-y-auto p-4" style="max-height: 54dvh">
        <div
          v-if="threadData.messages.length === 0"
          class="flex h-full flex-col items-center justify-center gap-2 py-12 text-center text-muted"
        >
          <UIcon name="i-mdi-shield-check-outline" class="size-11 text-primary" />
          <p class="text-sm font-bold text-highlighted">How can Trove Concierge help you today?</p>
          <p class="max-w-md text-xs">
            Send a message below. Our team will confirm availability, pricing, or order details for
            you safely.
          </p>
        </div>

        <div
          v-for="msg in threadData.messages"
          :key="msg.id"
          class="flex flex-col"
          :class="msg.sender_role === 'user' ? 'items-end' : 'items-start'"
        >
          <span
            v-if="msg.sender_role === 'admin'"
            class="mb-1 px-1 text-[10px] font-bold text-primary"
          >
            Trove Concierge
          </span>
          <div
            class="max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed"
            :class="
              msg.sender_role === 'user'
                ? 'bg-primary text-white'
                : 'border border-default bg-elevated text-highlighted'
            "
          >
            {{ msg.body }}
          </div>
          <span class="mt-1 px-1 text-[10px] text-dimmed">
            {{
              new Date(msg.created_at).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit'
              })
            }}
          </span>
        </div>
        <div ref="messagesEndRef" />
      </div>

      <!-- Composer -->
      <form
        class="flex items-center gap-2 border-t border-default p-3"
        @submit.prevent="handleSend"
      >
        <UInput
          v-model="messageInput"
          placeholder="Type your message to Trove Concierge..."
          class="flex-1"
          :disabled="sending"
        />
        <UButton
          type="submit"
          color="primary"
          variant="solid"
          icon="i-mdi-send"
          label="Send"
          class="rounded-full px-4 font-bold"
          :loading="sending"
          :disabled="!messageInput.trim()"
        />
      </form>
    </div>
  </div>
</template>
