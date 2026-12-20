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
    <!-- Loading Skeletons -->
    <div v-if="props.loading" class="space-y-3">
      <USkeleton v-for="n in 4" :key="n" class="h-20 rounded-2xl" />
    </div>

    <!-- Empty State -->
    <div
      v-else-if="props.rows.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-default bg-default px-4 py-16 text-center"
    >
      <UIcon name="i-mdi-package-variant-closed" class="size-12 text-dimmed" />
      <h3 class="text-base font-bold text-highlighted">No products found</h3>
      <p class="text-xs text-muted">Add your first product to start selling on Trove.</p>
      <UButton
        color="primary"
        variant="solid"
        icon="i-mdi-plus"
        label="Create First Product"
        to="/store/products/new"
        class="mt-2 rounded-full px-5 font-semibold"
      />
    </div>

    <template v-else>
      <!-- Mobile Stacked Cards (< md) -->
      <div class="space-y-3 md:hidden">
        <div
          v-for="row in props.rows"
          :key="row.item_id"
          class="space-y-3 rounded-2xl border border-default bg-default p-3.5"
        >
          <div class="flex items-start gap-3">
            <img
              :src="getThumbnail(row)"
              :alt="row.name"
              class="size-14 shrink-0 rounded-xl border border-default object-cover"
            />
            <div class="min-w-0 flex-1">
              <NuxtLink
                :to="`/store/products/${row.item_id}`"
                class="block truncate text-sm font-bold text-primary hover:underline"
              >
                {{ row.name }}
              </NuxtLink>
              <div class="mt-0.5 text-sm font-bold text-highlighted">
                {{ usePriceFormatter(row.price) }}
              </div>
            </div>
            <div class="flex shrink-0 items-center">
              <UButton
                round
                size="xs"
                color="primary"
                variant="ghost"
                icon="i-mdi-pencil-outline"
                :to="`/store/products/${row.item_id}`"
              />
              <UButton
                round
                size="xs"
                color="error"
                variant="ghost"
                icon="i-mdi-delete-outline"
                :disabled="props.isSaving"
                @click="emit('deleteItem', row)"
              />
            </div>
          </div>

          <USeparator />

          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="text-xs text-muted">Stock:</span>
              <UInput
                :model-value="props.stockDrafts[row.item_id] ?? row.qty_in_store ?? 0"
                type="number"
                min="0"
                size="xs"
                class="w-20"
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
              <span class="text-xs text-muted">{{ row.published ? 'Live' : 'Draft' }}</span>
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
      <div class="hidden overflow-hidden rounded-2xl border border-default bg-default md:block">
        <table class="w-full divide-y divide-default text-left text-sm">
          <thead class="bg-muted/30 text-xs font-bold tracking-wider text-muted uppercase">
            <tr>
              <th class="px-4 py-3">Product</th>
              <th class="px-4 py-3 text-right">Price</th>
              <th class="px-4 py-3 text-center">Stock</th>
              <th class="px-4 py-3 text-center">Published</th>
              <th class="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr v-for="row in props.rows" :key="row.item_id" class="hover:bg-muted/20">
              <td class="px-4 py-3">
                <div class="flex items-center gap-3">
                  <img
                    :src="getThumbnail(row)"
                    :alt="row.name"
                    class="size-12 shrink-0 rounded-xl border border-default object-cover"
                  />
                  <div class="min-w-0 max-w-xs">
                    <NuxtLink
                      :to="`/store/products/${row.item_id}`"
                      class="block truncate font-bold text-primary hover:underline"
                    >
                      {{ row.name }}
                    </NuxtLink>
                    <div class="text-xs text-muted">
                      Category:
                      <span class="ml-1">
                        {{
                          (row as { categories?: { name?: string } | null }).categories?.name ||
                          'General'
                        }}
                      </span>
                    </div>
                  </div>
                </div>
              </td>

              <td class="px-4 py-3 text-right font-semibold text-highlighted">
                {{ usePriceFormatter(row.price) }}
              </td>

              <td class="px-4 py-3">
                <div class="flex items-center justify-center gap-1.5">
                  <UInput
                    v-model.number="props.stockDrafts[row.item_id]"
                    type="number"
                    min="0"
                    size="xs"
                    class="w-20"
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

              <td class="px-4 py-3 text-center">
                <div class="inline-flex justify-center">
                  <USwitch
                    :model-value="Boolean(row.published)"
                    color="success"
                    :disabled="props.togglingIds[row.item_id]"
                    @update:model-value="emit('togglePublish', row)"
                  />
                </div>
              </td>

              <td class="px-4 py-3 text-right">
                <div class="inline-flex items-center gap-1">
                  <UButton
                    round
                    size="xs"
                    color="primary"
                    variant="ghost"
                    icon="i-mdi-pencil-outline"
                    :to="`/store/products/${row.item_id}`"
                  />
                  <UButton
                    round
                    size="xs"
                    color="error"
                    variant="ghost"
                    icon="i-mdi-delete-outline"
                    :disabled="props.isSaving"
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
