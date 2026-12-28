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
const searchQuery = ref('')
const togglingDishId = ref<string | null>(null)
const deleteTarget = ref<{ id: string; name: string } | null>(null)
const isDeleting = ref(false)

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
  const term = searchQuery.value.trim().toLowerCase()
  return menuItems.value.filter(item => {
    if (activeFilter.value !== 'all' && item.order_type !== activeFilter.value) {
      return false
    }
    if (!term) {
      return true
    }
    return (
      item.name.toLowerCase().includes(term) ||
      (item.description ?? '').toLowerCase().includes(term)
    )
  })
})

const availableCount = computed(() => menuItems.value.filter(i => i.is_available).length)

async function toggleDishAvailability(item: (typeof menuItems.value)[number]) {
  togglingDishId.value = item.id
  try {
    const { error } = await supabase
      .from('kitchen_menu_items')
      .update({ is_available: !item.is_available })
      .eq('id', item.id)

    if (error) {
      notify({ message: error.message, type: 'negative' })
      return
    }
    notify({
      message: `${item.name} marked ${!item.is_available ? 'Available' : 'Sold Out'}`,
      type: 'positive'
    })
    await refreshMenu()
  } finally {
    togglingDishId.value = null
  }
}

async function confirmDeleteDish() {
  if (!deleteTarget.value) {
    return
  }
  isDeleting.value = true
  try {
    const { error } = await supabase
      .from('kitchen_menu_items')
      .delete()
      .eq('id', deleteTarget.value.id)

    if (error) {
      notify({ message: error.message, type: 'negative' })
      return
    }
    notify({ message: `"${deleteTarget.value.name}" removed from menu`, type: 'positive' })
    deleteTarget.value = null
    await refreshMenu()
  } finally {
    isDeleting.value = false
  }
}

const togglingKitchen = ref(false)

async function toggleKitchenOpen(next: boolean) {
  togglingKitchen.value = true
  try {
    await updateSellerProfile({ kitchen_is_open: next })
  } finally {
    togglingKitchen.value = false
  }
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
    <!-- Kitchen Status & Quick Actions Card -->
    <div
      class="flex flex-col justify-between gap-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6 lg:flex-row lg:items-center"
    >
      <div class="flex items-center gap-3.5">
        <span
          class="grid size-12 shrink-0 place-items-center rounded-2xl bg-warning/15 text-warning"
        >
          <UIcon name="i-mdi-silverware-fork-knife" class="size-6" />
        </span>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="text-base font-extrabold text-highlighted sm:text-lg">Kitchen Status</h2>
            <UBadge
              :color="sellerProfile?.kitchen_is_open ? 'success' : 'warning'"
              variant="subtle"
              size="sm"
              :label="sellerProfile?.kitchen_is_open ? 'Open for Orders' : 'Paused / Busy'"
            />
          </div>
          <p class="mt-0.5 text-xs text-muted">
            {{ availableCount }} of {{ menuItems.length }} dish(es) currently available • Toggle off
            during rush hour
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <div
          class="flex min-h-11 items-center gap-2.5 rounded-full border border-default bg-elevated/40 px-4"
        >
          <span class="text-xs font-bold text-highlighted">
            {{ sellerProfile?.kitchen_is_open ? 'Accepting' : 'Paused' }}
          </span>
          <USwitch
            :model-value="Boolean(sellerProfile?.kitchen_is_open)"
            color="success"
            :disabled="togglingKitchen"
            @update:model-value="toggleKitchenOpen"
          />
        </div>

        <UButton
          to="/store/kitchen/orders"
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-pot-steam-outline"
          label="Kitchen Orders"
          class="min-h-11 flex-1 justify-center rounded-full px-4 font-bold sm:flex-initial"
        />

        <UButton
          to="/store/kitchen/add"
          size="md"
          color="primary"
          variant="solid"
          icon="i-mdi-plus"
          label="Add Dish"
          class="min-h-11 flex-1 justify-center rounded-full px-5 font-extrabold sm:flex-initial"
        />
      </div>
    </div>

    <!-- Search & Large Touch-Friendly Filter Tabs -->
    <div class="flex flex-col justify-between gap-3 md:flex-row md:items-center">
      <div class="flex flex-wrap gap-2">
        <UButton
          size="md"
          :color="activeFilter === 'all' ? 'primary' : 'neutral'"
          :variant="activeFilter === 'all' ? 'solid' : 'outline'"
          class="min-h-10 rounded-full px-4 font-bold"
          @click="activeFilter = 'all'"
        >
          All ({{ menuItems.length }})
        </UButton>
        <UButton
          size="md"
          :color="activeFilter === 'instant' ? 'primary' : 'neutral'"
          :variant="activeFilter === 'instant' ? 'solid' : 'outline'"
          icon="i-mdi-lightning-bolt-outline"
          label="Instant Meals"
          class="min-h-10 rounded-full px-4 font-bold"
          @click="activeFilter = 'instant'"
        />
        <UButton
          size="md"
          :color="activeFilter === 'preorder' ? 'primary' : 'neutral'"
          :variant="activeFilter === 'preorder' ? 'solid' : 'outline'"
          icon="i-mdi-calendar-clock-outline"
          label="Catering / Pre-Order"
          class="min-h-10 rounded-full px-4 font-bold"
          @click="activeFilter = 'preorder'"
        />
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UInput
          v-model="searchQuery"
          size="md"
          icon="i-mdi-magnify"
          placeholder="Search menu dishes..."
          class="w-full sm:w-64"
        >
          <template v-if="searchQuery" #trailing>
            <UButton
              round
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-mdi-close"
              aria-label="Clear search"
              @click="searchQuery = ''"
            />
          </template>
        </UInput>

        <UButton
          to="/store/settings"
          size="md"
          color="primary"
          variant="soft"
          icon="i-mdi-package-variant"
          label="Packaging Tiers"
          class="min-h-10 rounded-full px-4 font-bold"
        />
      </div>
    </div>
    <!-- Menu Grid (2 Columns on Mobile, 3 on Desktop) -->
    <div v-if="status === 'pending'" class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
      <USkeleton v-for="n in 6" :key="n" class="h-64 rounded-2xl" />
    </div>

    <div
      v-else-if="filteredItems.length === 0"
      class="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-default bg-default px-4 py-16 text-center"
    >
      <UIcon name="i-mdi-food-outline" class="size-12 text-muted" />
      <h3 class="text-base font-extrabold text-highlighted">
        {{ menuItems.length > 0 ? 'No matching dishes found' : 'No dishes found' }}
      </h3>
      <p class="max-w-sm text-xs text-muted">
        {{
          menuItems.length > 0
            ? 'Try clearing your search or switching back to All dishes.'
            : 'Add your signature meals, swallows, grills, or event catering platters with custom add-ons.'
        }}
      </p>
      <UButton
        v-if="menuItems.length > 0"
        size="lg"
        color="neutral"
        variant="outline"
        label="Reset Filters"
        class="mt-2 min-h-11 rounded-full px-6 font-bold"
        @click="
          () => {
            searchQuery = ''
            activeFilter = 'all'
          }
        "
      />
      <UButton
        v-else
        to="/store/kitchen/add"
        size="lg"
        color="primary"
        icon="i-mdi-plus"
        label="Create First Dish"
        class="mt-2 min-h-11 rounded-full px-6 font-bold"
      />
    </div>

    <div v-else class="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
      <article
        v-for="item in filteredItems"
        :key="item.id"
        class="flex flex-col justify-between overflow-hidden rounded-2xl border border-default bg-default shadow-xs transition hover:border-primary/40 hover:shadow-md sm:rounded-3xl"
      >
        <div>
          <div class="relative aspect-4/3 w-full bg-muted">
            <img
              :src="item.images?.[0] || '/store/bg-1.jpg'"
              :alt="item.name"
              class="size-full object-cover"
            />
            <UBadge
              :color="item.order_type === 'preorder' ? 'secondary' : 'primary'"
              variant="solid"
              size="xs"
              :label="item.order_type === 'preorder' ? 'Pre-Order' : `${item.prep_minutes}m`"
              class="absolute top-2 left-2 font-bold"
            />
            <UBadge
              :color="item.is_available ? 'success' : 'error'"
              variant="solid"
              size="xs"
              :label="item.is_available ? 'In Stock' : 'Sold Out'"
              class="absolute top-2 right-2 font-bold"
            />
          </div>

          <div class="space-y-1.5 p-3 sm:p-4">
            <h3 class="line-clamp-1 text-xs font-extrabold text-highlighted sm:text-base">
              {{ item.name }}
            </h3>

            <div class="text-sm font-extrabold text-primary sm:text-base">
              {{ formatPrice(Number(item.price)) }}
            </div>

            <p class="hidden line-clamp-2 text-xs text-muted sm:block">
              {{ item.description || 'Freshly prepared to order.' }}
            </p>

            <div class="flex flex-wrap gap-1 pt-1">
              <UBadge
                v-if="Array.isArray(item.modifier_groups) && item.modifier_groups.length > 0"
                color="neutral"
                variant="subtle"
                size="xs"
                :label="`${item.modifier_groups.length} Add-On(s)`"
              />
              <UBadge
                v-if="item.requires_packaging"
                color="neutral"
                variant="subtle"
                size="xs"
                label="Pack"
              />
            </div>
          </div>
        </div>

        <!-- Touch-Friendly Action Footer -->
        <div class="space-y-2 border-t border-default p-3 sm:p-4">
          <UButton
            block
            size="md"
            :color="item.is_available ? 'warning' : 'success'"
            variant="soft"
            :icon="item.is_available ? 'i-mdi-pause-circle-outline' : 'i-mdi-play-circle-outline'"
            :label="item.is_available ? 'Mark Sold Out' : 'Mark Available'"
            class="min-h-10 rounded-xl font-bold"
            :loading="togglingDishId === item.id"
            @click="toggleDishAvailability(item)"
          />

          <div class="flex items-center gap-2">
            <UButton
              :to="`/store/kitchen/add?id=${item.id}`"
              size="md"
              color="primary"
              variant="solid"
              icon="i-mdi-pencil-outline"
              label="Edit"
              class="min-h-10 flex-1 justify-center rounded-xl font-bold"
            />
            <UButton
              size="md"
              color="error"
              variant="outline"
              icon="i-mdi-delete-outline"
              aria-label="Delete dish"
              class="min-h-10 min-w-10 justify-center rounded-xl"
              @click="deleteTarget = { id: item.id, name: item.name }"
            />
          </div>
        </div>
      </article>
    </div>

    <!-- Confirm Delete Dish Modal -->
    <UModal
      :open="deleteTarget !== null"
      title="Remove Menu Dish?"
      :description="`Are you sure you want to remove ${deleteTarget?.name || 'this dish'} from your kitchen menu?`"
      @update:open="
        val => {
          if (!val) deleteTarget = null
        }
      "
    >
      <template #body>
        <div class="flex justify-end gap-2 pt-2">
          <UButton
            size="md"
            color="neutral"
            variant="ghost"
            label="Cancel"
            class="min-h-10 rounded-full px-4"
            @click="deleteTarget = null"
          />
          <UButton
            size="md"
            color="error"
            variant="solid"
            icon="i-mdi-delete-outline"
            label="Yes, Remove Dish"
            class="min-h-10 rounded-full px-5 font-bold"
            :loading="isDeleting"
            @click="confirmDeleteDish"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>
