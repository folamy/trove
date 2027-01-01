<script setup lang="ts">
const { isLoggedIn, profile, userEmail } = storeToRefs(useUserStore())
const supabase = useSupabaseClient()
const menuOpen = ref(false)

const displayName = computed(() => {
  const full = profile.value?.full_name?.trim()
  if (full) {
    return full
  }
  return userEmail.value?.split('@')[0] || 'My Account'
})

const shortName = computed(() => {
  const full = profile.value?.full_name?.trim()
  if (full) {
    return full.split(' ')[0]
  }
  return userEmail.value?.split('@')[0] || 'Account'
})

async function handleSignOut() {
  menuOpen.value = false
  await supabase.auth.signOut()
  await navigateTo('/')
}

const menuLinks = [
  {
    label: 'Dashboard & Profile',
    caption: 'Account settings & addresses',
    icon: 'i-mdi-account-circle-outline',
    to: '/users'
  },
  {
    label: 'Retail Orders',
    caption: 'Track packages & delivery PINs',
    icon: 'i-mdi-package-variant-closed',
    to: '/users/orders'
  },
  {
    label: 'Kitchen Orders',
    caption: 'Live meal prep & rider tracking',
    icon: 'i-mdi-pot-steam-outline',
    to: '/users/orders/kitchen-orders'
  },
  {
    label: 'My Rentals',
    caption: 'Active & upcoming bookings',
    icon: 'i-mdi-car-key',
    to: '/rentals/booking'
  },
  {
    label: 'Job Applications',
    caption: 'Submitted CVs & employer hub',
    icon: 'i-mdi-briefcase-check-outline',
    to: '/jobs'
  },
  {
    label: 'Saved Wishlist',
    caption: 'Items saved for later',
    icon: 'i-mdi-heart-outline',
    to: '/wishlist'
  }
]
</script>

<template>
  <ClientOnly>
    <UPopover v-if="isLoggedIn" v-model:open="menuOpen" :content="{ align: 'end', sideOffset: 8 }">
      <UButton
        size="md"
        color="primary"
        variant="soft"
        icon="i-mdi-account-circle-outline"
        trailing-icon="i-mdi-chevron-down"
        :label="shortName"
        class="min-h-10 rounded-full px-4 font-bold"
        :ui="{}"
      />

      <template #content>
        <div class="w-72 space-y-2 p-3 sm:w-80">
          <!-- Profile Header Card -->
          <div class="flex items-center gap-3 rounded-2xl bg-elevated/70 p-3">
            <UAvatar :alt="displayName" size="md" class="shrink-0 bg-primary/15 text-primary" />
            <div class="min-w-0 flex-1">
              <div class="truncate text-sm font-extrabold text-highlighted">{{ displayName }}</div>
              <div class="truncate text-xs text-muted">{{ userEmail }}</div>
            </div>
          </div>

          <!-- Spacious Visual Navigation Links -->
          <div class="space-y-1">
            <NuxtLink
              v-for="item in menuLinks"
              :key="item.to"
              :to="item.to"
              class="flex min-h-12 items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-muted active:scale-[0.99]"
              @click="menuOpen = false"
            >
              <span
                class="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
              >
                <UIcon :name="item.icon" class="size-5" />
              </span>
              <div class="min-w-0 flex-1">
                <div class="text-sm font-bold text-highlighted">{{ item.label }}</div>
                <div class="truncate text-[11px] text-muted">{{ item.caption }}</div>
              </div>
              <UIcon name="i-mdi-chevron-right" class="size-4 shrink-0 text-muted" />
            </NuxtLink>
          </div>

          <USeparator />

          <UButton
            block
            size="md"
            color="error"
            variant="soft"
            icon="i-mdi-logout"
            label="Sign Out"
            class="min-h-11 justify-center rounded-xl font-bold"
            @click="handleSignOut"
          />
        </div>
      </template>
    </UPopover>

    <UButton
      v-else
      size="md"
      color="primary"
      variant="soft"
      icon="i-mdi-account-outline"
      label="Sign in"
      to="/users"
      class="min-h-10 rounded-full px-4 font-bold"
    />

    <template #fallback>
      <UButton
        size="md"
        color="neutral"
        variant="ghost"
        icon="i-mdi-account-outline"
        label="Account"
        to="/users"
        class="min-h-10 rounded-full px-4 font-semibold"
      />
    </template>
  </ClientOnly>
</template>
