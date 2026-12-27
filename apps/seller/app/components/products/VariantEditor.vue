<script setup lang="ts">
const variants = defineModel<ItemVariant[]>({ required: true })

const { defaultPrice } = defineProps<{
  defaultPrice: number
}>()

function addVariantRow() {
  variants.value.push({
    color: '',
    size: '',
    price: Number(defaultPrice) || 0,
    qty: 1
  })
}

function removeVariantRow(index: number) {
  variants.value.splice(index, 1)
}

function hasAttribute(row: ItemVariant): boolean {
  return Boolean(row.color?.trim() || row.size?.trim())
}

function isDuplicateCombo(index: number): boolean {
  const current = variants.value[index]
  if (!current || !hasAttribute(current)) {
    return false
  }

  const currColor = current.color.trim().toLowerCase()
  const currSize = current.size.trim().toLowerCase()

  return variants.value.some((other, otherIdx) => {
    if (otherIdx === index) {
      return false
    }
    return (
      other.color.trim().toLowerCase() === currColor && other.size.trim().toLowerCase() === currSize
    )
  })
}
</script>

<template>
  <div class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6">
    <div class="flex items-start justify-between gap-3">
      <div>
        <h3 class="text-base font-extrabold text-highlighted">Color & Size Variants</h3>
        <p class="text-xs text-muted">
          Set individual prices and stock quantities for each color or size option.
        </p>
      </div>

      <UButton
        size="md"
        color="primary"
        variant="soft"
        icon="i-mdi-plus"
        label="Add Variant"
        class="min-h-10 shrink-0 rounded-full px-4 font-bold"
        @click="addVariantRow"
      />
    </div>

    <div
      v-if="variants.length === 0"
      class="rounded-2xl border border-dashed border-default p-5 text-center text-xs text-muted"
    >
      No variants added. Your base price and stock quantity will apply to the whole product.
    </div>

    <div v-else class="space-y-3">
      <div
        v-for="(variant, idx) in variants"
        :key="idx"
        class="space-y-3 rounded-2xl border border-default bg-elevated/40 p-3.5 sm:p-4"
      >
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-extrabold tracking-wider text-muted uppercase">
            Option #{{ idx + 1 }}
          </span>
          <UButton
            size="sm"
            color="error"
            variant="ghost"
            icon="i-mdi-delete-outline"
            label="Remove"
            class="min-h-9 rounded-xl font-semibold"
            @click="removeVariantRow(idx)"
          />
        </div>

        <div class="grid grid-cols-2 gap-3 sm:grid-cols-12">
          <UFormField
            label="Color"
            class="sm:col-span-3"
            :error="
              !hasAttribute(variant)
                ? 'Enter color or size'
                : isDuplicateCombo(idx)
                  ? 'Duplicate variant'
                  : undefined
            "
          >
            <UInput v-model="variant.color" placeholder="e.g., Black" size="md" class="w-full" />
          </UFormField>

          <UFormField label="Size" class="sm:col-span-3">
            <UInput v-model="variant.size" placeholder="e.g., M, L, 42" size="md" class="w-full" />
          </UFormField>

          <UFormField label="Price (₦) *" class="sm:col-span-4">
            <UInput
              v-model.number="variant.price"
              type="number"
              min="0"
              step="50"
              size="md"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Stock Qty *" class="sm:col-span-2">
            <UInput
              v-model.number="variant.qty"
              type="number"
              min="0"
              step="1"
              size="md"
              class="w-full"
            />
          </UFormField>
        </div>
      </div>
    </div>
  </div>
</template>
