<script setup lang="ts">
const itemStore = useItemStore()
const { saveNewItem } = itemStore
const { viewedItemIds } = storeToRefs(itemStore)
const client = useSupabaseClient()

const { currentItemId = '' } = defineProps<{ currentItemId?: string }>()

onMounted(() => {
  if (currentItemId) {
    saveNewItem(currentItemId)
  }
})

watch(
  () => currentItemId,
  newId => {
    if (newId) {
      saveNewItem(newId)
    }
  }
)

const { data } = await useAsyncData(
  () => `get-viewed-items-${currentItemId ?? 'all'}`,
  async () => {
    const ids = currentItemId
      ? viewedItemIds.value.filter(id => id !== currentItemId)
      : viewedItemIds.value

    if (ids.length === 0) {
      return []
    }

    const { data, error } = await client
      .from('items')
      .select('*, categories ( name )')
      .in('item_id', ids)

    if (error) {
      throw createError({
        statusCode: 500,
        statusMessage: error.message
      })
    }

    const items = (data as unknown as ItemDetailWithSeller[]) ?? []
    return items.sort((a, b) => ids.indexOf(a.item_id) - ids.indexOf(b.item_id))
  },
  {
    watch: [viewedItemIds, () => currentItemId],
    deep: true,
    default: () => [] as ItemDetailWithSeller[]
  }
)

const displayItems = computed(() =>
  currentItemId ? data.value.filter(item => item.item_id !== currentItemId) : data.value
)
</script>

<template>
  <section
    v-if="displayItems.length > 0"
    class="rounded-2xl border border-default bg-default p-4 sm:p-6"
  >
    <h2 class="mb-3 border-b border-default pb-2 text-base font-bold text-highlighted">
      Recently Viewed Items
    </h2>

    <div class="flex gap-3 overflow-x-auto pb-2">
      <ViewsItemCard
        v-for="viewed in displayItems"
        :key="viewed.item_id"
        :item="viewed"
        class="w-48 shrink-0 sm:w-56"
      />
    </div>
  </section>
</template>
