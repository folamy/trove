<script setup lang="ts">
definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

const { pageTitle, setPageTitle } = usePageTitle()
const supabase = useSupabaseClient<Database>()
const { sellerProfile, refresh: refreshSeller, updateSellerProfile } = useSellerProfile()

if (!sellerProfile.value) {
  await refreshSeller()
}

const sellerId = computed(() => sellerProfile.value?.id ?? null)
const formatPrice = (price: number) => usePriceFormatter(price)

const activeFilter = ref<'all' | 'instant' | 'preorder'>('all')

const {
  data: menuItems,
  status,
  refresh: refreshMenu
} = await useAsyncData(
  () => `seller-kitchen-menu-${sellerId.value ?? 'none'}`,
  async () => {
    if (!sellerId.value) {
      return []
    }
    const { data, error } = await supabase
      .from('kitchen_menu_items')
      .select('*')
      .eq('seller_id', sellerId.value)
      .order('created_at', { ascending: false })

    if (error) {
      notify({ message: error.message, type: 'negative' })
      return []
    }
    return data ?? []
  },
  { default: () => [], watch: [sellerId] }
)

const filteredItems = computed(() => {
  if (activeFilter.value === 'all') {
    return menuItems.value
  }
  return menuItems.value.filter(item => item.order_type === activeFilter.value)
})

async function toggleDishAvailability(item: (typeof menuItems.value)[number]) {
  const { error } = await supabase
    .from('kitchen_menu_items')
    .update({ is_available: !item.is_available })
    .eq('id', item.id)

  if (error) {
    notify({ message: error.message, type: 'negative' })
    return
  }
  await refreshMenu()
}

async function deleteDish(itemId: string) {
  const { error } = await supabase.from('kitchen_menu_items').delete().eq('id', itemId)

  if (error) {
    notify({ message: error.message, type: 'negative' })
    return
  }
  notify({ message: 'Dish removed from menu', type: 'positive' })
  await refreshMenu()
}

async function toggleKitchenOpen(next: boolean) {
  await updateSellerProfile({ kitchen_is_open: next })
}

useSeoMeta({ title: () => pageTitle.value.title })

watchEffect(() => {
  setPageTitle({
    title: 'Kitchen Menu',
    caption: 'Manage your dishes, prep times, and daily availability'
  })
})
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
    <!-- Top Kitchen Status & Action Bar -->
    <div
      class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-default bg-default p sm:p-5"
    >
      <div class="flex w-full sm:flex-1 items-center gap-3">
        <span class="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
          <UIcon name="i-mdi-silverware-fork-knife" class="size-6" />
        </span>
        <div>
          <div class="flex items-center gap-2">
            <h2 class="text-base font-bold text-highlighted">Kitchen Status</h2>
            <UBadge
              :color="sellerProfile?.kitchen_is_open ? 'success' : 'warning'"
              variant="subtle"
              size="sm"
              :label="sellerProfile?.kitchen_is_open ? 'Open for Orders' : 'Paused / Busy'"
            />
          </div>
          <p class="text-xs text-muted">
            Toggle off during rush hour to pause new orders while keeping your menu visible
          </p>
        </div>
      </div>

      <div
        class="flex w-full sm:flex-1 flex-wrap justify-around sm:justify-end items-center gap-2.5"
      >
        <USwitch
          :model-value="Boolean(sellerProfile?.kitchen_is_open)"
          color="success"
          @update:model-value="toggleKitchenOpen"
        />
        <UButton
          to="/store/kitchen/orders"
          color="neutral"
          variant="outline"
          icon="i-mdi-pot-steam-outline"
          label="Kitchen Orders"
          class="rounded-full px-4 font-semibold"
        />
        <UButton
          to="/store/kitchen/add"
          color="primary"
          variant="solid"
          icon="i-mdi-plus"
          label="Add Menu Dish"
          class="rounded-full px-5 font-bold"
        />
      </div>
    </div>

    <!-- Filter Tabs -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex gap-1.5">
        <UButton
          size="sm"
          :color="activeFilter === 'all' ? 'primary' : 'neutral'"
          :variant="activeFilter === 'all' ? 'solid' : 'outline'"
          class="rounded-full px-3.5"
          @click="activeFilter = 'all'"
        >
          All Dishes ({{ menuItems.length }})
        </UButton>
        <UButton
          size="sm"
          :color="activeFilter === 'instant' ? 'primary' : 'neutral'"
          :variant="activeFilter === 'instant' ? 'solid' : 'outline'"
          icon="i-mdi-lightning-bolt-outline"
          class="rounded-full px-3.5"
          @click="activeFilter = 'instant'"
        >
          Instant Meals
        </UButton>
        <UButton
          size="sm"
          :color="activeFilter === 'preorder' ? 'primary' : 'neutral'"
          :variant="activeFilter === 'preorder' ? 'solid' : 'outline'"
          icon="i-mdi-calendar-clock-outline"
          class="rounded-full px-3.5"
          @click="activeFilter = 'preorder'"
        >
          Pre-Order & Catering
        </UButton>
      </div>

      <UButton
        to="/store/settings"
        label="Configure Takeaway Packaging Tiers →"
        color="primary"
        variant="none   "
      />
    </div>

    <!-- Menu Grid -->
    <div v-if="status === 'pending'" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <USkeleton v-for="n in 6" :key="n" class="h-56 rounded-2xl" />
    </div>

    <div
      v-else-if="filteredItems.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-default bg-default px-4 py-16 text-center"
    >
      <UIcon name="i-mdi-food-outline" class="size-10 text-muted" />
      <h3 class="text-base font-bold text-highlighted">No dishes on your menu yet</h3>
      <p class="max-w-sm text-xs text-muted">
        Add your signature meals, swallows, grills, or event catering platters with custom add-ons.
      </p>
      <UButton
        to="/store/kitchen/add"
        color="primary"
        icon="i-mdi-plus"
        label="Create First Dish"
        class="mt-2 rounded-full font-bold"
      />
    </div>

    <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div
        v-for="item in filteredItems"
        :key="item.id"
        class="flex flex-col justify-between overflow-hidden rounded-2xl border border-default bg-default"
      >
        <div>
          <div class="relative h-40 w-full bg-muted">
            <img
              :src="item.images?.[0] || '/store/bg-1.jpg'"
              :alt="item.name"
              class="size-full object-cover"
            />
            <UBadge
              :color="item.order_type === 'preorder' ? 'secondary' : 'primary'"
              variant="solid"
              size="sm"
              :label="item.order_type === 'preorder' ? 'Pre-Order' : `${item.prep_minutes} mins`"
              class="absolute top-2.5 left-2.5"
            />
            <UBadge
              :color="item.is_available ? 'success' : 'error'"
              variant="solid"
              size="sm"
              :label="item.is_available ? 'Available' : 'Sold Out'"
              class="absolute top-2.5 right-2.5"
            />
          </div>

          <div class="space-y-1.5 p-4">
            <div class="flex items-start justify-between gap-2">
              <h3 class="line-clamp-1 text-sm font-bold text-highlighted">{{ item.name }}</h3>
              <span class="shrink-0 text-sm font-extrabold text-primary">
                {{ formatPrice(Number(item.price)) }}
              </span>
            </div>

            <p class="line-clamp-2 text-xs text-muted">
              {{ item.description || 'Freshly prepared to order.' }}
            </p>

            <div class="flex flex-wrap gap-1 pt-1">
              <UBadge
                v-if="Array.isArray(item.modifier_groups) && item.modifier_groups.length > 0"
                color="neutral"
                variant="subtle"
                size="sm"
                :label="`${item.modifier_groups.length} Add-On Group(s)`"
              />
              <UBadge
                v-if="item.requires_packaging"
                color="neutral"
                variant="subtle"
                size="sm"
                label="Takeaway Pack"
              />
            </div>
          </div>
        </div>

        <div class="flex items-center justify-between border-t border-default px-4 py-2.5">
          <UButton
            size="md"
            :color="item.is_available ? 'warning' : 'success'"
            variant="ghost"
            :label="item.is_available ? 'Mark Sold Out' : 'Mark Available'"
            @click="toggleDishAvailability(item)"
          />
          <div class="flex items-center gap-1">
            <UButton
              :to="`/store/kitchen/add?id=${item.id}`"
              size="md"
              color="primary"
              variant="soft"
              icon="i-mdi-pencil-outline"
              label="Edit"
              class="rounded-full"
            />
            <UButton
              size="xs"
              color="error"
              variant="ghost"
              icon="i-mdi-delete-outline"
              @click="deleteDish(item.id)"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
