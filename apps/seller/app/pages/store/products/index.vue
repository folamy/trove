<script setup lang="ts">
type ItemRow = Database['public']['Tables']['items']['Row']

definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

const { pageTitle, setPageTitle } = usePageTitle()
const { confirm } = useConfirmDialog()

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'Products & Inventory',
    caption: 'Manage your catalog, stock levels, and storefront visibility'
  })
})

const {
  products,
  status,
  refresh,
  isSaving,
  search,
  filter,
  pagination,
  stats,
  onTableRequest,
  togglePublished,
  updateStock,
  deleteItem
} = useSellerProducts()

const updatingStockIds = reactive<Record<string, boolean>>({})
const togglingIds = reactive<Record<string, boolean>>({})

const stockDrafts = useState<Record<string, number>>('seller-stock-drafts', () => ({}))

function syncStockDrafts(list: ItemRow[]) {
  for (const item of list) {
    if (stockDrafts.value[item.item_id] === undefined) {
      stockDrafts.value[item.item_id] = item.qty_in_store ?? 0
    }
  }
}

syncStockDrafts(products.value)
watch(products, syncStockDrafts)

async function handleStockCommit(item: ItemRow) {
  const raw = Number(stockDrafts.value[item.item_id])
  const nextQty = Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0
  stockDrafts.value[item.item_id] = nextQty

  if (nextQty === (item.qty_in_store ?? 0)) {
    return
  }

  updatingStockIds[item.item_id] = true
  const ok = await updateStock(item.item_id, nextQty)
  if (!ok) {
    stockDrafts.value[item.item_id] = item.qty_in_store ?? 0
  }
  updatingStockIds[item.item_id] = false
}

async function handleTogglePublish(item: ItemRow) {
  togglingIds[item.item_id] = true
  await togglePublished(item)
  togglingIds[item.item_id] = false
  await refresh()
}

async function confirmDelete(item: ItemRow) {
  const ok = await confirm({
    title: 'Delete Product',
    message: `Are you sure you want to delete "${item.name}"? This will also remove its images from storage.`,
    confirmLabel: 'Delete',
    confirmColor: 'error',
    icon: 'i-mdi-delete-outline'
  })

  if (ok) {
    await deleteItem(item)
  }
}
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <ProductsInventoryStats
      :total="stats.total"
      :live="stats.live"
      :out-of-stock="stats.outOfStock"
    />

    <ProductsInventoryToolbar v-model:search="search" v-model:filter="filter" @refresh="refresh" />

    <ProductsInventoryTable
      v-model:pagination="pagination"
      :rows="products"
      :loading="status === 'pending'"
      :is-saving="isSaving"
      :stock-drafts="stockDrafts"
      :updating-stock-ids="updatingStockIds"
      :toggling-ids="togglingIds"
      @request="onTableRequest"
      @commit-stock="handleStockCommit"
      @toggle-publish="handleTogglePublish"
      @delete-item="confirmDelete"
    />
  </div>
</template>
