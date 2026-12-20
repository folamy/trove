const MAX_VIEWED_ITEMS = 12

export const useItemStore = defineStore('item-store', () => {
  const viewedItemIds = ref<string[]>([])

  function saveNewItem(itemId: string) {
    if (!itemId) {
      return
    }

    // Remove existing entry so re-viewed items move to the front
    const existingIndex = viewedItemIds.value.indexOf(itemId)
    if (existingIndex !== -1) {
      viewedItemIds.value.splice(existingIndex, 1)
    }

    // Add newest item to the front
    viewedItemIds.value.unshift(itemId)

    // Cap list size to prevent cookie bloat
    if (viewedItemIds.value.length > MAX_VIEWED_ITEMS) {
      viewedItemIds.value.length = MAX_VIEWED_ITEMS
    }
  }

  function clearViewedHistory() {
    viewedItemIds.value = []
  }

  return {
    viewedItemIds,
    saveNewItem,
    clearViewedHistory
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useItemStore, import.meta.hot))
}
