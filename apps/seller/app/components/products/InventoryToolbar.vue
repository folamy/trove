<script setup lang="ts">
export type InventoryFilter = 'all' | 'published' | 'draft' | 'out_of_stock'

const emit = defineEmits<{
  (e: 'refresh'): void
}>()

const search = defineModel<string>('search', { required: true })
const filter = defineModel<InventoryFilter>('filter', { required: true })

const filterOptions: { label: string; value: InventoryFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Published', value: 'published' },
  { label: 'Drafts', value: 'draft' },
  { label: 'Out of Stock', value: 'out_of_stock' }
]
</script>

<template>
  <div class="space-y-3 rounded-2xl border border-default bg-default p-3.5 sm:p-4">
    <div class="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
      <div class="w-full lg:max-w-md">
        <UInput
          v-model="search"
          icon="i-mdi-magnify"
          placeholder="Search products by name..."
          class="w-full"
        />
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UButton
          size="md"
          color="primary"
          variant="outline"
          icon="i-mdi-refresh"
          label="Refresh"
          class="rounded-full"
          @click="emit('refresh')"
        />
        <UButton
          size="md"
          color="primary"
          variant="solid"
          icon="i-mdi-plus"
          label="Add Product"
          to="/store/products/new"
          class="rounded-full font-semibold"
        />
      </div>
    </div>

    <div class="flex flex-wrap gap-1.5 border-t border-default pt-3">
      <UButton
        v-for="opt in filterOptions"
        :key="opt.value"
        size="sm"
        :color="filter === opt.value ? 'primary' : 'neutral'"
        :variant="filter === opt.value ? 'solid' : 'outline'"
        class="rounded-full px-3.5 font-medium"
        @click="filter = opt.value"
      >
        {{ opt.label }}
      </UButton>
    </div>
  </div>
</template>
