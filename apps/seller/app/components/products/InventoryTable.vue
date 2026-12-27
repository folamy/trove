<script setup lang="ts">
import type { SellerTablePagination } from '~/composables/useSellerProducts'

type ItemRow = Database['public']['Tables']['items']['Row']

const pagination = defineModel<SellerTablePagination>('pagination', { required: true })

// oxlint-disable-next-line vue/define-props-destructuring
const props = defineProps<{
  rows: ItemRow[]
  loading: boolean
  isSaving: boolean
  stockDrafts: Record<string, number>
  updatingStockIds: Record<string, boolean>
  togglingIds: Record<string, boolean>
}>()

const emit = defineEmits<{
  request: [payload: { pagination: SellerTablePagination }]
  commitStock: [item: ItemRow]
  togglePublish: [item: ItemRow]
  deleteItem: [item: ItemRow]
}>()

const currentPage = computed({
  get: () => pagination.value.page,
  set: (val: number) => {
    emit('request', {
      pagination: {
        ...pagination.value,
        page: val
      }
    })
  }
})

function getThumbnail(item: ItemRow): string {
  if (Array.isArray(item.images) && typeof item.images[0] === 'string' && item.images[0]) {
    return item.images[0]
  }
  return '/store/bg-1.jpg'
}
</script>

<template>
  <div class="space-y-4">
    <div v-if="props.loading" class="space-y-3">
      <USkeleton v-for="n in 4" :key="n" class="h-24 rounded-3xl" />
    </div>

    <div
      v-else-if="props.rows.length === 0"
      class="flex flex-col items-center justify-center gap-3 rounded-3xl border border-default bg-default px-4 py-16 text-center"
    >
      <UIcon name="i-mdi-package-variant-closed" class="size-12 text-primary" />
      <h3 class="text-base font-extrabold text-highlighted">No products found</h3>
      <p class="text-xs text-muted">Add your first product to start selling on Trove.</p>
      <UButton
        size="lg"
        color="primary"
        variant="solid"
        icon="i-mdi-plus"
        label="Create First Product"
        to="/store/products/new"
        class="mt-1 min-h-11 rounded-full px-6 font-bold"
      />
    </div>

    <template v-else>
      <!-- Mobile Touch-Friendly Stacked Rows (< md) -->
      <div class="space-y-3 md:hidden">
        <div
          v-for="row in props.rows"
          :key="row.item_id"
          class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs"
        >
          <div class="flex items-start gap-3">
            <img
              :src="getThumbnail(row)"
              :alt="row.name"
              class="size-16 shrink-0 rounded-2xl border border-default bg-white object-contain p-1"
            />
            <div class="min-w-0 flex-1">
              <NuxtLink
                :to="`/store/products/${row.item_id}`"
                class="block truncate text-sm font-extrabold text-primary hover:underline"
              >
                {{ row.name }}
              </NuxtLink>
              <div class="mt-0.5 text-base font-extrabold text-highlighted">
                {{ usePriceFormatter(row.price) }}
              </div>
            </div>
            <div class="flex shrink-0 items-center gap-1">
              <UButton
                size="md"
                color="primary"
                variant="soft"
                icon="i-mdi-pencil-outline"
                aria-label="Edit product"
                :to="`/store/products/${row.item_id}`"
                class="min-h-10 min-w-10 justify-center rounded-xl"
              />
              <UButton
                size="md"
                color="error"
                variant="outline"
                icon="i-mdi-delete-outline"
                aria-label="Delete product"
                :disabled="props.isSaving"
                class="min-h-10 min-w-10 justify-center rounded-xl"
                @click="emit('deleteItem', row)"
              />
            </div>
          </div>

          <USeparator />

          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="text-xs font-semibold text-muted">Stock:</span>
              <UInput
                :model-value="props.stockDrafts[row.item_id] ?? row.qty_in_store ?? 0"
                type="number"
                min="0"
                size="md"
                class="w-24"
                :disabled="props.updatingStockIds[row.item_id]"
                @update:model-value="val => (props.stockDrafts[row.item_id] = Number(val ?? 0))"
                @blur="emit('commitStock', row)"
                @keyup.enter="emit('commitStock', row)"
              />
              <UBadge
                v-if="(row.qty_in_store ?? 0) <= 0"
                color="error"
                variant="solid"
                size="xs"
                label="Sold out"
              />
            </div>

            <div class="flex items-center gap-2">
              <span class="text-xs font-bold text-highlighted">
                {{ row.published ? 'Live' : 'Draft' }}
              </span>
              <USwitch
                :model-value="Boolean(row.published)"
                color="success"
                :disabled="props.togglingIds[row.item_id]"
                @update:model-value="emit('togglePublish', row)"
              />
            </div>
          </div>
        </div>
      </div>
      <!-- Desktop Table (>= md) -->
      <div
        class="hidden overflow-hidden rounded-3xl border border-default bg-default shadow-xs md:block"
      >
        <table class="w-full divide-y divide-default text-left text-sm">
          <thead class="bg-elevated/60 text-xs font-extrabold tracking-wider text-muted uppercase">
            <tr>
              <th class="px-5 py-3.5">Product</th>
              <th class="px-5 py-3.5 text-right">Price</th>
              <th class="px-5 py-3.5 text-center">Stock</th>
              <th class="px-5 py-3.5 text-center">Published</th>
              <th class="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr v-for="row in props.rows" :key="row.item_id" class="transition hover:bg-muted/20">
              <td class="px-5 py-3.5">
                <div class="flex items-center gap-3.5">
                  <img
                    :src="getThumbnail(row)"
                    :alt="row.name"
                    class="size-13 shrink-0 rounded-2xl border border-default bg-white object-contain p-1"
                  />
                  <div class="min-w-0 max-w-xs">
                    <NuxtLink
                      :to="`/store/products/${row.item_id}`"
                      class="block truncate font-extrabold text-primary hover:underline"
                    >
                      {{ row.name }}
                    </NuxtLink>
                    <div class="text-xs text-muted">
                      {{
                        (row as { categories?: { name?: string } | null }).categories?.name ||
                        'General'
                      }}
                    </div>
                  </div>
                </div>
              </td>

              <td class="px-5 py-3.5 text-right font-extrabold text-highlighted">
                {{ usePriceFormatter(row.price) }}
              </td>

              <td class="px-5 py-3.5">
                <div class="flex items-center justify-center gap-1.5">
                  <UInput
                    v-model.number="props.stockDrafts[row.item_id]"
                    type="number"
                    min="0"
                    size="md"
                    class="w-24"
                    :disabled="props.updatingStockIds[row.item_id]"
                    @blur="emit('commitStock', row)"
                    @keyup.enter="emit('commitStock', row)"
                  />
                  <UBadge
                    v-if="(row.qty_in_store ?? 0) <= 0"
                    color="error"
                    variant="solid"
                    size="xs"
                    label="Sold out"
                  />
                </div>
              </td>

              <td class="px-5 py-3.5 text-center">
                <div class="inline-flex justify-center">
                  <USwitch
                    :model-value="Boolean(row.published)"
                    color="success"
                    :disabled="props.togglingIds[row.item_id]"
                    @update:model-value="emit('togglePublish', row)"
                  />
                </div>
              </td>

              <td class="px-5 py-3.5 text-right">
                <div class="inline-flex items-center gap-1.5">
                  <UButton
                    size="md"
                    color="primary"
                    variant="soft"
                    icon="i-mdi-pencil-outline"
                    label="Edit"
                    :to="`/store/products/${row.item_id}`"
                    class="min-h-10 rounded-xl font-bold"
                  />
                  <UButton
                    size="md"
                    color="error"
                    variant="outline"
                    icon="i-mdi-delete-outline"
                    aria-label="Delete product"
                    :disabled="props.isSaving"
                    class="min-h-10 min-w-10 justify-center rounded-xl"
                    @click="emit('deleteItem', row)"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <!-- Pagination -->
    <div v-if="pagination.rowsNumber > pagination.rowsPerPage" class="flex justify-center pt-2">
      <UPagination
        v-model:page="currentPage"
        :total="pagination.rowsNumber"
        :items-per-page="pagination.rowsPerPage"
      />
    </div>
  </div>
</template>
