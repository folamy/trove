<script setup lang="ts">
interface ConciergeThreadRow {
  id: string
  user_id: string
  portal: 'buyer' | 'seller'
  subject?: string | null
  context_item_id?: string | null
  context_rental_id?: string | null
  context_seller_id?: string | null
  last_message_text?: string | null
  last_message_at: string
  admin_unread_count: number
  status: 'open' | 'resolved'
  user?: { full_name?: string | null; email?: string | null; avatar_url?: string | null } | null
  sellerProfile?: { id: string; business_name: string; is_verified?: boolean | null } | null
  contextItem?: { item_id: string; name: string; slug: string } | null
  contextRental?: { id: string; title: string; slug: string } | null
}

interface ConciergeMessageRow {
  id: string
  thread_id: string
  sender_id: string
  sender_role: 'user' | 'admin'
  body: string
  created_at: string
}

const emit = defineEmits<{
  mutated: []
}>()

const { openSellerInspector } = useSellerInspector()
const requestHeaders = useRequestHeaders(['cookie'])

const portalFilter = ref<'all' | 'buyer' | 'seller'>('all')
const activeThreadId = ref<string | null>(null)
const replyInput = ref('')
const sending = ref(false)
const messagesEndRef = ref<HTMLElement | null>(null)

// Quick-ping seller modal state (for relaying a buyer's question to the merchant)
const pingModalOpen = ref(false)
const pingMessage = ref('')
const pingingSeller = ref(false)

const {
  data: threads,
  status,
  refresh: refreshThreads
} = await useAsyncData<ConciergeThreadRow[]>(
  'admin-concierge-threads',
  () => $fetch<ConciergeThreadRow[]>('/api/admin/concierge', { headers: requestHeaders }),
  { default: () => [] }
)

const filteredThreads = computed(() =>
  threads.value.filter(t => portalFilter.value === 'all' || t.portal === portalFilter.value)
)

watch(
  filteredThreads,
  list => {
    if (!activeThreadId.value && list[0]) {
      activeThreadId.value = list[0].id
    }
  },
  { immediate: true }
)

const activeThread = computed(() => threads.value.find(t => t.id === activeThreadId.value) ?? null)

const { data: messages, refresh: refreshMessages } = await useAsyncData<ConciergeMessageRow[]>(
  () => `admin-concierge-msgs-${activeThreadId.value ?? 'none'}`,
  async () => {
    if (!activeThreadId.value) {
      return []
    }
    const list = await $fetch<ConciergeMessageRow[]>(
      `/api/admin/concierge/${activeThreadId.value}`,
      { headers: requestHeaders }
    )
    await refreshThreads()
    emit('mutated')
    return list
  },
  { default: () => [], watch: [activeThreadId] }
)

function scrollToBottom() {
  nextTick(() => {
    messagesEndRef.value?.scrollIntoView({ behavior: 'smooth' })
  })
}

watch(messages, () => scrollToBottom(), { deep: true })

async function handleSendReply() {
  const text = replyInput.value.trim()
  if (!text || !activeThreadId.value || sending.value) {
    return
  }
  sending.value = true
  try {
    await $fetch('/api/admin/concierge/reply', {
      method: 'POST',
      body: { threadId: activeThreadId.value, body: text }
    })
    replyInput.value = ''
    await Promise.all([refreshMessages(), refreshThreads()])
    emit('mutated')
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not send reply',
      type: 'negative'
    })
  } finally {
    sending.value = false
  }
}

async function toggleThreadResolved() {
  if (!activeThread.value) {
    return
  }
  const nextResolved = activeThread.value.status !== 'resolved'
  await $fetch('/api/admin/concierge/reply', {
    method: 'POST',
    body: { threadId: activeThread.value.id, markResolved: nextResolved }
  })
  await refreshThreads()
  emit('mutated')
}

function openPingSellerModal() {
  if (!activeThread.value?.sellerProfile) {
    return
  }
  const topic =
    activeThread.value.contextItem?.name ||
    activeThread.value.contextRental?.title ||
    activeThread.value.subject ||
    'your listing'

  pingMessage.value = `Hi ${activeThread.value.sellerProfile.business_name}, a verified Trove buyer is asking about "${topic}". Please confirm if it is currently available and ready for fulfillment.`
  pingModalOpen.value = true
}

async function handlePingSeller() {
  if (!activeThread.value?.sellerProfile || !pingMessage.value.trim()) {
    return
  }
  pingingSeller.value = true
  try {
    const res = await $fetch<{ ok: boolean; threadId: string }>('/api/admin/concierge/reply', {
      method: 'POST',
      body: {
        targetSellerId: activeThread.value.sellerProfile.id,
        subject: activeThread.value.subject || 'Buyer Inquiry Check',
        body: pingMessage.value.trim()
      }
    })
    pingModalOpen.value = false
    notify({ message: 'Inquiry sent to merchant!', type: 'positive' })
    await refreshThreads()
    activeThreadId.value = res.threadId
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not message seller',
      type: 'negative'
    })
  } finally {
    pingingSeller.value = false
  }
}
</script>
<template>
  <div class="space-y-3">
    <div
      class="grid min-h-[68dvh] grid-cols-1 overflow-hidden rounded-2xl border border-default bg-default md:grid-cols-12"
    >
      <!-- Left Sidebar: Buyer & Seller Threads (4 cols) -->
      <aside class="border-b border-default md:col-span-4 md:border-r md:border-b-0">
        <div class="space-y-2.5 border-b border-default p-3.5">
          <div class="flex items-center justify-between">
            <span class="text-xs font-extrabold tracking-wide text-highlighted uppercase">
              Concierge Inbox ({{ filteredThreads.length }})
            </span>
            <UButton
              round
              size="xs"
              color="neutral"
              variant="outline"
              icon="i-mdi-refresh"
              :loading="status === 'pending'"
              @click="refreshThreads()"
            />
          </div>

          <div class="flex gap-1.5">
            <UButton
              v-for="p in ['all', 'buyer', 'seller'] as const"
              :key="p"
              size="xs"
              :color="portalFilter === p ? 'primary' : 'neutral'"
              :variant="portalFilter === p ? 'solid' : 'outline'"
              :label="p.toUpperCase()"
              class="rounded-full"
              @click="portalFilter = p"
            />
          </div>
        </div>

        <div v-if="filteredThreads.length === 0" class="p-8 text-center text-xs text-muted">
          No concierge threads found.
        </div>

        <div v-else class="divide-y divide-default">
          <button
            v-for="t in filteredThreads"
            :key="t.id"
            type="button"
            class="flex w-full items-start gap-3 p-3.5 text-left transition"
            :class="activeThreadId === t.id ? 'bg-primary/10' : 'hover:bg-muted/40'"
            @click="activeThreadId = t.id"
          >
            <UAvatar
              :src="t.user?.avatar_url || undefined"
              :alt="t.user?.full_name || 'User'"
              size="sm"
            />

            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-1">
                <span class="truncate text-xs font-bold text-highlighted">
                  {{
                    t.portal === 'seller'
                      ? t.sellerProfile?.business_name || t.user?.full_name || 'Seller'
                      : t.user?.full_name || t.user?.email || 'Buyer'
                  }}
                </span>
                <UBadge
                  v-if="t.admin_unread_count > 0"
                  color="error"
                  variant="solid"
                  size="xs"
                  :label="String(t.admin_unread_count)"
                />
              </div>

              <div class="mt-0.5 flex items-center gap-1">
                <UBadge
                  :color="t.portal === 'buyer' ? 'info' : 'secondary'"
                  variant="subtle"
                  size="xs"
                  class="uppercase"
                >
                  {{ t.portal }}
                </UBadge>
                <span v-if="t.subject" class="truncate text-[11px] font-medium text-primary">
                  {{ t.subject }}
                </span>
              </div>

              <p class="mt-1 truncate text-xs text-muted">
                {{ t.last_message_text || 'New inquiry' }}
              </p>
            </div>
          </button>
        </div>
      </aside>

      <!-- Right Pane: Active Concierge Relay (8 cols) -->
      <section class="flex flex-col md:col-span-8">
        <template v-if="activeThread">
          <!-- Thread Header + 1-Click Seller Relay Controls -->
          <div
            class="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-elevated/20 px-4 py-3"
          >
            <div>
              <div class="flex items-center gap-2">
                <span class="text-sm font-bold text-highlighted">
                  {{
                    activeThread.portal === 'seller'
                      ? activeThread.sellerProfile?.business_name || activeThread.user?.full_name
                      : activeThread.user?.full_name || activeThread.user?.email
                  }}
                </span>
                <UBadge
                  :color="activeThread.status === 'resolved' ? 'success' : 'warning'"
                  variant="subtle"
                  size="xs"
                  class="uppercase"
                >
                  {{ activeThread.status }}
                </UBadge>
              </div>
              <div v-if="activeThread.sellerProfile" class="mt-0.5 text-xs text-muted">
                Linked Merchant:
                <button
                  type="button"
                  class="font-bold text-primary hover:underline"
                  @click="openSellerInspector(activeThread.sellerProfile.id)"
                >
                  {{ activeThread.sellerProfile.business_name }}
                </button>
                <span v-if="activeThread.contextItem">
                  • Item: <strong>{{ activeThread.contextItem.name }}</strong>
                </span>
                <span v-else-if="activeThread.contextRental">
                  • Rental: <strong>{{ activeThread.contextRental.title }}</strong>
                </span>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
              <UButton
                v-if="activeThread.portal === 'buyer' && activeThread.sellerProfile"
                size="xs"
                color="secondary"
                variant="solid"
                icon="i-mdi-storefront-outline"
                label="Ping Merchant"
                class="rounded-full font-bold"
                @click="openPingSellerModal"
              />

              <UButton
                size="xs"
                color="neutral"
                variant="outline"
                :label="activeThread.status === 'resolved' ? 'Reopen' : 'Mark Resolved'"
                class="rounded-full"
                @click="toggleThreadResolved"
              />
            </div>
          </div>

          <!-- Messages Feed -->
          <div class="flex-1 space-y-3 overflow-y-auto p-4" style="max-height: 48dvh">
            <div
              v-for="msg in messages"
              :key="msg.id"
              class="flex flex-col"
              :class="msg.sender_role === 'admin' ? 'items-end' : 'items-start'"
            >
              <div
                class="max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed"
                :class="
                  msg.sender_role === 'admin'
                    ? 'bg-primary text-white'
                    : 'border border-default bg-elevated text-highlighted'
                "
              >
                {{ msg.body }}
              </div>
              <span class="mt-1 px-1 text-[10px] text-dimmed">
                {{ msg.sender_role === 'admin' ? 'Trove Concierge' : activeThread.portal }} •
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

          <!-- Reply Composer -->
          <form
            class="flex items-center gap-2 border-t border-default p-3"
            @submit.prevent="handleSendReply"
          >
            <UInput
              v-model="replyInput"
              :placeholder="`Reply to ${activeThread.portal} as Trove Concierge...`"
              class="flex-1"
              :disabled="sending"
            />
            <UButton
              type="submit"
              color="primary"
              variant="solid"
              icon="i-mdi-send"
              label="Reply"
              class="rounded-full px-4 font-bold"
              :loading="sending"
              :disabled="!replyInput.trim()"
            />
          </form>
        </template>

        <div
          v-else
          class="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-muted"
        >
          <UIcon name="i-mdi-headset" class="size-12 text-dimmed" />
          <p class="text-sm font-bold text-highlighted">Select an inquiry thread</p>
          <p class="text-xs">Choose a buyer or seller thread on the left to reply.</p>
        </div>
      </section>
    </div>

    <!-- 1-Click Ping Seller Modal -->
    <UModal
      v-model:open="pingModalOpen"
      :title="`Message ${activeThread?.sellerProfile?.business_name || 'Merchant'}`"
    >
      <template #body>
        <form class="space-y-4" @submit.prevent="handlePingSeller">
          <p class="text-xs text-muted">
            This opens the merchant's Trove Support thread so you can verify availability without
            exposing the buyer's contact details.
          </p>

          <UFormField label="Message to Merchant *">
            <UTextarea v-model="pingMessage" :rows="3" class="w-full" />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton
              color="neutral"
              variant="ghost"
              label="Cancel"
              @click="pingModalOpen = false"
            />
            <UButton
              type="submit"
              color="secondary"
              variant="solid"
              icon="i-mdi-send"
              label="Send to Merchant"
              class="rounded-full font-bold"
              :loading="pingingSeller"
            />
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
