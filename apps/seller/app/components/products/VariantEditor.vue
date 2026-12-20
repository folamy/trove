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
  <div class="space-y-3 rounded-2xl border border-default bg-default p-4">
    <div class="flex items-start justify-between gap-2">
      <div>
        <h3 class="text-base font-bold text-highlighted">Color & Size Variants (Optional)</h3>
        <p class="text-xs text-muted">
          Add specific combinations with individual prices and stock counts.
        </p>
      </div>

      <UButton
        size="xs"
        color="primary"
        variant="outline"
        icon="i-mdi-plus"
        label="Add Variant"
        class="shrink-0 rounded-full px-3"
        @click="addVariantRow"
      />
    </div>

    <p v-if="variants.length === 0" class="py-1 text-xs text-muted">
      No variants added. Base price and stock quantity will be used.
    </p>

    <div v-else class="space-y-2.5 pt-1">
      <div
        v-for="(variant, idx) in variants"
        :key="idx"
        class="rounded-xl border border-default bg-muted/20 p-3"
      >
        <div class="flex items-start gap-2">
          <div class="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-12">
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
              <UInput v-model="variant.color" placeholder="e.g., Black" size="sm" class="w-full" />
            </UFormField>

            <UFormField label="Size" class="sm:col-span-3">
              <UInput
                v-model="variant.size"
                placeholder="e.g., M, L, 42"
                size="sm"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Price (CVE) *" class="sm:col-span-4">
              <UInput
                v-model.number="variant.price"
                type="number"
                min="0"
                step="1"
                size="sm"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Qty *" class="sm:col-span-2">
              <UInput
                v-model.number="variant.qty"
                type="number"
                min="0"
                step="1"
                size="sm"
                class="w-full"
              />
            </UFormField>
          </div>

          <UButton
            round
            size="xs"
            color="error"
            variant="ghost"
            icon="i-mdi-delete-outline"
            aria-label="Remove variant"
            class="mt-6 shrink-0"
            @click="removeVariantRow(idx)"
          />
        </div>
      </div>
    </div>
  </div>
</template>
