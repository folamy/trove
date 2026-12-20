<script setup lang="ts">
const props = withDefaults(
  // oxlint-disable-next-line vue/define-props-destructuring
  defineProps<{
    portal?: 'buyer' | 'seller'
  }>(),
  {
    portal: 'buyer'
  }
)

interface NotificationRow {
  id: string
  user_id: string
  title: string
  body: string
  link: string | null
  category: string
  is_read: boolean
  created_at: string
}

const config = useRuntimeConfig()
const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)

const open = ref(false)
const notifications = ref<NotificationRow[]>([])
const loading = ref(false)

const unreadCount = computed(() => notifications.value.filter(n => !n.is_read).length)

const categoryIcons: Record<string, string> = {
  order: 'i-mdi-package-variant-closed',
  dispute: 'i-mdi-alert-circle-outline',
  job: 'i-mdi-briefcase-outline',
  rental: 'i-mdi-car-clock',
  system: 'i-mdi-bell-outline'
}

async function fetchNotifications() {
  if (!uid.value) {
    notifications.value = []
    return
  }
  loading.value = true
  try {
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', uid.value)
      .order('created_at', { ascending: false })
      .limit(25)

    notifications.value = (data as NotificationRow[]) ?? []
  } finally {
    loading.value = false
  }
}

function resolveNotificationTarget(rawLink: string): { isExternal: boolean; url: string } {
  // If a full URL was stored, navigate externally
  if (/^https?:\/\//i.test(rawLink)) {
    return { isExternal: true, url: rawLink }
  }

  const buyerBase = String(config.public.buyerUrl || 'http://localhost:3000').replace(/\/$/, '')
  const sellerBase = String(config.public.sellerUrl || 'http://localhost:3001').replace(/\/$/, '')

  const path = rawLink.startsWith('/') ? rawLink : `/${rawLink}`
  const isSellerRoute = path === '/store' || path.startsWith('/store/')

  // Seller app -> Buyer/Jobs/Rentals route
  if (props.portal === 'seller' && !isSellerRoute) {
    return { isExternal: true, url: `${buyerBase}${path}` }
  }

  // Buyer app -> Seller route
  if (props.portal === 'buyer' && isSellerRoute) {
    return { isExternal: true, url: `${sellerBase}${path}` }
  }

  return { isExternal: false, url: path }
}

async function markAsRead(item: NotificationRow) {
  if (!item.is_read) {
    item.is_read = true
    await supabase.from('notifications').update({ is_read: true }).eq('id', item.id)
  }
  open.value = false

  if (!item.link) {
    return
  }

  const target = resolveNotificationTarget(item.link)
  if (target.isExternal && import.meta.client) {
    globalThis.window.location.assign(target.url)
    return
  }

  await navigateTo(target.url)
}

async function markAllRead() {
  if (!uid.value || unreadCount.value === 0) {
    return
  }
  notifications.value = notifications.value.map(n => ({ ...n, is_read: true }))
  await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', uid.value)
    .eq('is_read', false)
}

function formatTimeAgo(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000)
  if (mins < 1) {
    return 'Just now'
  }
  if (mins < 60) {
    return `${mins}m ago`
  }
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) {
    return `${hrs}h ago`
  }
  return new Date(iso).toLocaleDateString('en-NG', { day: '2-digit', month: 'short' })
}

let channel: ReturnType<typeof supabase.channel> | null = null

function subscribeToNotifications(targetUid: string) {
  if (channel) {
    void supabase.removeChannel(channel)
    channel = null
  }

  channel = supabase
    .channel(`notifications-${props.portal}-${targetUid}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${targetUid}`
      },
      payload => {
        const incoming = payload.new as NotificationRow
        if (!notifications.value.some(n => n.id === incoming.id)) {
          notifications.value = [incoming, ...notifications.value].slice(0, 25)
        }
        notify({
          message: incoming.title,
          caption: incoming.body,
          type: 'info',
          icon: categoryIcons[incoming.category] ?? 'i-mdi-bell-ring-outline'
        })
      }
    )
    .subscribe((status, err) => {
      if (err) {
        console.error('[NotificationsBell] Realtime error:', err)
      }
    })
}

onMounted(() => {
  if (uid.value) {
    void fetchNotifications()
    subscribeToNotifications(uid.value)
  }

  watch(uid, newUid => {
    if (!newUid) {
      notifications.value = []
      if (channel) {
        void supabase.removeChannel(channel)
        channel = null
      }
      return
    }
    void fetchNotifications()
    subscribeToNotifications(newUid)
  })
})

onBeforeUnmount(() => {
  if (channel) {
    void supabase.removeChannel(channel)
  }
})
</script>

<template>
  <UPopover v-if="uid" v-model:open="open" :content="{ align: 'end', sideOffset: 8 }">
    <UChip
      :text="unreadCount > 99 ? '99+' : String(unreadCount)"
      :show="unreadCount > 0"
      color="error"
      size="md"
    >
      <UButton
        round
        color="neutral"
        variant="ghost"
        icon="i-mdi-bell-outline"
        aria-label="Notifications"
      />
    </UChip>

    <template #content>
      <div class="w-80 max-w-[92vw] overflow-hidden rounded-2xl bg-default shadow-xl sm:w-96">
        <div class="flex items-center justify-between border-b border-default px-4 py-3">
          <div class="flex items-center gap-2">
            <span class="text-sm font-bold text-highlighted">Notifications</span>
            <UBadge v-if="unreadCount > 0" color="primary" variant="subtle" size="xs">
              {{ unreadCount }} new
            </UBadge>
          </div>

          <UButton
            v-if="unreadCount > 0"
            size="xs"
            color="primary"
            variant="ghost"
            label="Mark all read"
            @click="markAllRead"
          />
        </div>

        <div class="max-h-96 divide-y divide-default overflow-y-auto">
          <div v-if="loading && notifications.length === 0" class="space-y-2 p-4">
            <USkeleton v-for="n in 3" :key="n" class="h-14 rounded-xl" />
          </div>

          <div
            v-else-if="notifications.length === 0"
            class="flex flex-col items-center justify-center gap-1.5 px-4 py-10 text-center"
          >
            <UIcon name="i-mdi-bell-sleep-outline" class="size-9 text-dimmed" />
            <p class="text-xs font-semibold text-highlighted">You're all caught up</p>
            <p class="text-[11px] text-muted">
              Order, delivery, and job alerts will appear here in real time.
            </p>
          </div>

          <button
            v-for="item in notifications"
            :key="item.id"
            type="button"
            class="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-elevated/60"
            :class="{ 'bg-primary/5': !item.is_read }"
            @click="markAsRead(item)"
          >
            <div
              class="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full"
              :class="!item.is_read ? 'bg-primary/15 text-primary' : 'bg-muted/40 text-muted'"
            >
              <UIcon :name="categoryIcons[item.category] ?? 'i-mdi-bell-outline'" class="size-4" />
            </div>

            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <span class="truncate text-xs font-bold text-highlighted">
                  {{ item.title }}
                </span>
                <span class="shrink-0 text-[10px] text-muted">
                  {{ formatTimeAgo(item.created_at) }}
                </span>
              </div>
              <p class="mt-0.5 line-clamp-2 text-xs text-muted">
                {{ item.body }}
              </p>
            </div>

            <span v-if="!item.is_read" class="mt-2 size-2 shrink-0 rounded-full bg-primary" />
          </button>
        </div>
      </div>
    </template>
  </UPopover>
</template>
