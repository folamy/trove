<script setup lang="ts">
type ItemRow = Database['public']['Tables']['items']['Row']

definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

const { pageTitle, setPageTitle } = usePageTitle()
const { confirm } = useConfirmDialog()
const formatPrice = (price: number) => usePriceFormatter(price)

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
const viewMode = ref<'grid' | 'table'>('grid')
const updatingStockIds = reactive<Record<string, boolean>>({})
const togglingIds = reactive<Record<string, boolean>>({})

const stockDrafts = useState<Record<string, number>>('seller-stock-drafts', () => ({}))

function syncStockDrafts(list: ItemRow[]) {
  for (const item of list) {
    if (!updatingStockIds[item.item_id]) {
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

async function adjustStockBy(item: ItemRow, delta: number) {
  const current = Number(stockDrafts.value[item.item_id] ?? item.qty_in_store ?? 0)
  stockDrafts.value[item.item_id] = Math.max(0, current + delta)
  await handleStockCommit(item)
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

function getItemThumb(item: ItemRow): string {
  if (Array.isArray(item.images) && typeof item.images[0] === 'string' && item.images[0]) {
    return item.images[0]
  }
  return '/store/bg-1.jpg'
}
</script>
<template>
  <div class="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <!-- Dark Catalog Command Header -->
    <section
      class="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7"
    >
      <div class="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        <div class="space-y-1.5">
          <div class="flex items-center gap-2">
            <UBadge
              color="primary"
              variant="subtle"
              size="sm"
              icon="i-mdi-package-variant-closed"
              label="RETAIL CATALOG STUDIO"
              class="font-extrabold"
            />
          </div>
          <h2 class="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Products & Live Inventory
          </h2>
          <p class="max-w-xl text-xs text-slate-300 sm:text-sm">
            Adjust stock quantities in real time, toggle storefront visibility, or publish new
            variants.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <UButton
            size="lg"
            color="neutral"
            variant="solid"
            icon="i-mdi-refresh"
            label="Sync"
            class="min-h-11 rounded-2xl bg-white/15 px-4 font-bold text-white hover:bg-white/25"
            :loading="status === 'pending'"
            @click="refresh()"
          />
          <UButton
            to="/store/products/new"
            size="lg"
            color="primary"
            variant="solid"
            icon="i-mdi-plus"
            label="Add New Product"
            class="min-h-11 flex-1 justify-center rounded-2xl px-5 font-extrabold sm:flex-initial"
          />
        </div>
      </div>

      <!-- 3 Interactive KPI Tiles -->
      <div class="mt-5 grid grid-cols-3 gap-2.5 sm:gap-4">
        <button
          type="button"
          class="rounded-2xl border p-3.5 text-left transition sm:p-4"
          :class="
            filter === 'all'
              ? 'border-primary bg-primary/20'
              : 'border-white/15 bg-white/5 hover:bg-white/10'
          "
          @click="filter = 'all'"
        >
          <div class="text-[11px] font-semibold text-slate-300 sm:text-xs">Total SKU</div>
          <div class="mt-1 text-xl font-extrabold text-white sm:text-2xl">{{ stats.total }}</div>
        </button>

        <button
          type="button"
          class="rounded-2xl border p-3.5 text-left transition sm:p-4"
          :class="
            filter === 'published'
              ? 'border-emerald-400 bg-emerald-500/20'
              : 'border-white/15 bg-white/5 hover:bg-white/10'
          "
          @click="filter = 'published'"
        >
          <div class="text-[11px] font-semibold text-emerald-300 sm:text-xs">Live on Store</div>
          <div class="mt-1 text-xl font-extrabold text-emerald-400 sm:text-2xl">
            {{ stats.live }}
          </div>
        </button>

        <button
          type="button"
          class="rounded-2xl border p-3.5 text-left transition sm:p-4"
          :class="
            filter === 'out_of_stock'
              ? 'border-rose-400 bg-rose-500/20'
              : 'border-white/15 bg-white/5 hover:bg-white/10'
          "
          @click="filter = 'out_of_stock'"
        >
          <div class="text-[11px] font-semibold text-rose-300 sm:text-xs">Out of Stock</div>
          <div class="mt-1 text-xl font-extrabold text-rose-400 sm:text-2xl">
            {{ stats.outOfStock }}
          </div>
        </button>
      </div>
    </section>
    <!-- Search, Filter Chips & Grid/Table Switcher -->
    <section
      class="flex flex-col justify-between gap-3 rounded-3xl border border-default bg-default p-4 shadow-xs lg:flex-row lg:items-center"
    >
      <div class="flex flex-wrap gap-2">
        <UButton
          v-for="pill in [
            { label: 'All Items', value: 'all' },
            { label: 'Published', value: 'published' },
            { label: 'Drafts', value: 'draft' },
            { label: 'Out of Stock', value: 'out_of_stock' }
          ]"
          :key="pill.value"
          size="md"
          :color="filter === pill.value ? 'primary' : 'neutral'"
          :variant="filter === pill.value ? 'solid' : 'outline'"
          :label="pill.label"
          class="min-h-10 rounded-full px-4 font-bold"
          @click="filter = pill.value as typeof filter"
        />
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <UInput
          v-model="search"
          size="md"
          icon="i-mdi-magnify"
          placeholder="Search product name or SKU..."
          class="min-w-0 flex-1 sm:w-64 sm:flex-initial"
        >
          <template v-if="search" #trailing>
            <UButton
              round
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-mdi-close"
              aria-label="Clear search"
              @click="search = ''"
            />
          </template>
        </UInput>

        <!-- Grid vs Table Mode Switcher -->
        <div class="inline-flex rounded-2xl border border-default bg-elevated/50 p-1">
          <UButton
            size="sm"
            :color="viewMode === 'grid' ? 'primary' : 'neutral'"
            :variant="viewMode === 'grid' ? 'solid' : 'ghost'"
            icon="i-mdi-view-grid-outline"
            label="Cards"
            class="min-h-9 rounded-xl px-3 font-bold"
            @click="viewMode = 'grid'"
          />
          <UButton
            size="sm"
            :color="viewMode === 'table' ? 'primary' : 'neutral'"
            :variant="viewMode === 'table' ? 'solid' : 'ghost'"
            icon="i-mdi-table"
            label="Table"
            class="min-h-9 rounded-xl px-3 font-bold"
            @click="viewMode = 'table'"
          />
        </div>
      </div>
    </section>
    <!-- Visual Product Cards View -->
    <template v-if="viewMode === 'grid'">
      <div
        v-if="status === 'pending'"
        class="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4"
      >
        <USkeleton v-for="n in 8" :key="n" class="h-76 rounded-3xl" />
      </div>

      <div
        v-else-if="products.length === 0"
        class="flex flex-col items-center justify-center gap-3 rounded-3xl border border-default bg-default px-4 py-16 text-center"
      >
        <UIcon name="i-mdi-package-variant-plus" class="size-12 text-primary" />
        <h3 class="text-base font-extrabold text-highlighted">No products match this view</h3>
        <p class="max-w-sm text-xs text-muted">
          Add your first retail product or clear your active search and filter chips.
        </p>
        <UButton
          to="/store/products/new"
          size="lg"
          color="primary"
          icon="i-mdi-plus"
          label="Add First Product"
          class="mt-1 min-h-11 rounded-full px-6 font-bold"
        />
      </div>

      <div v-else class="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
        <article
          v-for="item in products"
          :key="item.item_id"
          class="flex flex-col justify-between overflow-hidden rounded-2xl border border-default bg-default shadow-xs transition hover:border-primary/40 hover:shadow-md sm:rounded-3xl"
        >
          <div>
            <!-- Image + Live Status Pill -->
            <div class="relative aspect-square w-full bg-white">
              <img
                :src="getItemThumb(item)"
                :alt="item.name"
                class="size-full object-contain p-2"
              />
              <UBadge
                :color="item.published ? 'success' : 'neutral'"
                variant="solid"
                size="xs"
                :label="item.published ? 'LIVE' : 'DRAFT'"
                class="absolute top-2.5 left-2.5 font-extrabold"
              />
              <UBadge
                v-if="(stockDrafts[item.item_id] ?? item.qty_in_store ?? 0) <= 0"
                color="error"
                variant="solid"
                size="xs"
                label="0 LEFT"
                class="absolute top-2.5 right-2.5 font-extrabold"
              />
            </div>

            <!-- Product Title & Price -->
            <div class="space-y-1 p-3 sm:p-4">
              <h3 class="line-clamp-2 text-xs font-extrabold text-highlighted sm:text-sm">
                {{ item.name }}
              </h3>
              <div class="flex flex-wrap items-center justify-between gap-1.5">
                <span class="text-sm font-extrabold text-primary sm:text-base">
                  {{ formatPrice(Number(item.price ?? 0)) }}
                </span>
                <UBadge
                  v-if="Array.isArray(item.variants) && item.variants.length > 0"
                  color="primary"
                  variant="subtle"
                  size="xs"
                  :label="`${item.variants.length} variants`"
                  class="rounded-full font-bold"
                />
              </div>
            </div>
          </div>

          <!-- Inline Touch Stock Stepper + Actions -->
          <div class="space-y-2.5 border-t border-default p-3 sm:p-4">
            <div
              class="flex items-center justify-between gap-1 rounded-2xl border border-default bg-elevated/40 p-1.5"
            >
              <UButton
                type="button"
                size="sm"
                color="neutral"
                variant="ghost"
                icon="i-mdi-minus"
                aria-label="Decrease stock"
                class="min-h-9 min-w-9 justify-center rounded-xl"
                :disabled="
                  updatingStockIds[item.item_id] ||
                  (stockDrafts[item.item_id] ?? item.qty_in_store ?? 0) <= 0
                "
                @click="adjustStockBy(item, -1)"
              />

              <div class="text-center">
                <div class="text-xs font-extrabold text-highlighted">
                  {{ stockDrafts[item.item_id] ?? item.qty_in_store ?? 0 }}
                </div>
                <div class="text-[10px] text-muted">in stock</div>
              </div>

              <UButton
                type="button"
                size="sm"
                color="primary"
                variant="soft"
                icon="i-mdi-plus"
                aria-label="Increase stock"
                class="min-h-9 min-w-9 justify-center rounded-xl"
                :disabled="updatingStockIds[item.item_id]"
                @click="adjustStockBy(item, 1)"
              />
            </div>

            <!-- Publish Toggle & Edit/Delete Row -->
            <div class="flex items-center justify-between gap-1.5">
              <UButton
                size="md"
                :color="item.published ? 'warning' : 'success'"
                variant="soft"
                :icon="item.published ? 'i-mdi-eye-off-outline' : 'i-mdi-eye-outline'"
                :label="item.published ? 'Hide' : 'Publish'"
                class="min-h-10 flex-1 justify-center rounded-xl font-bold"
                :loading="togglingIds[item.item_id]"
                @click="handleTogglePublish(item)"
                :ui="{ label: 'hidden sm:inline-flex' }"
              />
              <UButton
                :to="`/store/products/${item.item_id}`"
                size="md"
                color="primary"
                variant="solid"
                icon="i-mdi-pencil-outline"
                aria-label="Edit product"
                class="min-h-10 min-w-10 justify-center rounded-xl"
              />
              <UButton
                size="md"
                color="error"
                variant="outline"
                icon="i-mdi-delete-outline"
                aria-label="Delete product"
                class="min-h-10 min-w-10 justify-center rounded-xl"
                @click="confirmDelete(item)"
              />
            </div>
          </div>
        </article>
      </div>
      <div v-if="pagination.rowsNumber > pagination.rowsPerPage" class="flex justify-center pt-2">
        <UPagination
          :page="pagination.page"
          :total="pagination.rowsNumber"
          :items-per-page="pagination.rowsPerPage"
          @update:page="val => onTableRequest({ pagination: { ...pagination, page: val } })"
        />
      </div>
    </template>
    <!-- Classic Inventory Table View -->
    <ProductsInventoryTable
      v-else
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
