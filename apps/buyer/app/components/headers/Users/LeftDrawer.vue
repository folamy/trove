<script setup lang="ts">
const emit = defineEmits<{
  (e: 'navigate'): void
}>()

const route = useRoute()
const userStore = useUserStore()
const { user, profile, isLoading, userEmail } = storeToRefs(userStore)
const { logOut } = userStore

const fullName = computed(
  () =>
    profile.value?.full_name ||
    user.value?.user_metadata?.full_name ||
    user.value?.user_metadata?.name ||
    'Trove Customer'
)

const avatarUrl = computed(
  () =>
    (profile.value as { avatar_url?: string } | null)?.avatar_url ||
    user.value?.user_metadata?.avatar_url ||
    user.value?.user_metadata?.picture ||
    ''
)

const avatarFailed = ref(false)
watch(avatarUrl, () => {
  avatarFailed.value = false
})

const initials = computed(() => {
  const source = fullName.value || userEmail.value || 'U'
  return source
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part: string) => part.charAt(0).toUpperCase())
    .join('')
})

function normalizeIcon(icon?: string): string {
  if (!icon) {
    return 'i-mdi-circle-small'
  }
  return icon.startsWith('i-') ? icon : `i-${icon}`
}

const isLinkActive = (linkPath?: string) => {
  if (!linkPath) {
    return false
  }
  const current = route.path.replace(/\/$/, '') || '/'
  const target = linkPath.replace(/\/$/, '') || '/'

  if (
    target === '/store' ||
    target === '/' ||
    target === '/account' ||
    target === '/users/orders'
  ) {
    return current === target
  }
  return current === target || current.startsWith(`${target}/`)
}
</script>

<template>
  <div class="flex h-full flex-col justify-between gap-6 bg-default p-4">
    <div class="space-y-4">
      <!-- User Profile Header -->
      <ClientOnly>
        <div class="flex items-center gap-3 border-b border-default pb-4">
          <div
            class="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-primary text-white"
          >
            <img
              v-if="avatarUrl && !avatarFailed"
              :src="avatarUrl"
              alt="Avatar"
              referrerpolicy="no-referrer"
              class="size-full object-cover"
              @error="avatarFailed = true"
            />
            <span v-else class="text-sm font-bold">{{ initials }}</span>
          </div>

          <div class="min-w-0 flex-1">
            <div class="truncate text-sm font-bold text-highlighted">{{ fullName }}</div>
            <div class="truncate text-xs text-muted">{{ userEmail }}</div>
          </div>
        </div>
      </ClientOnly>

      <!-- Account Navigation Links -->
      <nav class="space-y-1">
        <NuxtLink
          v-for="item in buyerAuthenticatedNavs"
          :key="item.to"
          :to="item.to"
          class="flex items-center gap-3 rounded-xl px-3 py-1.5 transition"
          :class="
            isLinkActive(item.to)
              ? 'bg-primary text-white shadow-xs'
              : 'text-default hover:bg-muted/70'
          "
          @click="emit('navigate')"
        >
          <UIcon
            :name="item.icon"
            class="size-5 shrink-0"
            :class="isLinkActive(item.to) ? 'text-white' : 'text-primary'"
          />
          <div class="min-w-0 flex-1">
            <div class="truncate text-sm font-semibold">{{ item.label }}</div>
            <div
              class="truncate text-[11px]"
              :class="isLinkActive(item.to) ? 'text-white/85' : 'text-muted'"
            >
              {{ item.caption }}
            </div>
          </div>
        </NuxtLink>
      </nav>
    </div>

    <!-- Sign Out Button -->
    <UButton
      block
      color="error"
      variant="soft"
      icon="i-mdi-logout"
      label="Sign Out"
      class="rounded-xl font-semibold"
      :loading="isLoading"
      @click="logOut('/')"
    />
  </div>
</template>
