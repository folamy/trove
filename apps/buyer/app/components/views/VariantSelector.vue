<script setup lang="ts">
const { variants } = defineProps<{
  variants: ItemVariant[]
}>()

const selectedColor = defineModel<string>('color', { default: '' })
const selectedSize = defineModel<string>('size', { default: '' })

const emit = defineEmits<{
  (e: 'change', variant: ItemVariant | null): void
}>()

const availableColors = computed(() => [...new Set(variants.map(v => v.color).filter(Boolean))])
const availableSizes = computed(() => [...new Set(variants.map(v => v.size).filter(Boolean))])

watch(selectedColor, newColor => {
  if (!availableSizes.value.length || !newColor) {
    return
  }

  const currentIsAvailable = variants.some(
    v => v.color === newColor && v.size === selectedSize.value && v.qty > 0
  )
  if (currentIsAvailable) {
    return
  }

  const firstAvailable =
    variants.find(v => v.color === newColor && v.qty > 0) ??
    variants.find(v => v.color === newColor)

  if (firstAvailable?.size) {
    selectedSize.value = firstAvailable.size
  }
})

function selectColor(color: string) {
  selectedColor.value = color
}

watch(
  () => variants,
  list => {
    if (!list.length) {
      return
    }
    const firstInStock = list.find(v => v.qty > 0) ?? list[0]!

    const hasValidColor = selectedColor.value && list.some(v => v.color === selectedColor.value)
    if (!hasValidColor && firstInStock.color) {
      selectedColor.value = firstInStock.color
    }

    const hasValidSize =
      selectedSize.value &&
      list.some(
        v =>
          v.size === selectedSize.value &&
          (!availableColors.value.length || v.color === selectedColor.value)
      )
    if (!hasValidSize) {
      const matchForColor = list.find(
        v => (!availableColors.value.length || v.color === selectedColor.value) && v.qty > 0
      )
      selectedSize.value = matchForColor?.size ?? firstInStock.size ?? ''
    }
  },
  { immediate: true }
)

const activeVariant = computed<ItemVariant | null>(() => {
  if (!variants.length) {
    return null
  }
  return (
    variants.find(
      v =>
        (!availableColors.value.length || v.color === selectedColor.value) &&
        (!availableSizes.value.length || v.size === selectedSize.value)
    ) ?? null
  )
})

watch(activeVariant, val => emit('change', val), { immediate: true })

function isColorAvailable(color: string): boolean {
  return variants.some(v => v.color === color && v.qty > 0)
}

function isSizeAvailable(size: string): boolean {
  return variants.some(
    v =>
      v.size === size &&
      (!availableColors.value.length || v.color === selectedColor.value) &&
      v.qty > 0
  )
}
</script>

<template>
  <div v-if="variants.length > 0" class="space-y-3">
    <!-- Color Pills -->
    <div v-if="availableColors.length > 0" class="space-y-1.5">
      <div class="text-xs font-bold text-highlighted">
        Color: <span class="text-primary">{{ selectedColor || 'Select' }}</span>
      </div>

      <div class="flex flex-wrap gap-1.5">
        <UButton
          v-for="color in availableColors"
          :key="color"
          size="xs"
          :color="selectedColor === color ? 'primary' : 'neutral'"
          :variant="selectedColor === color ? 'solid' : 'outline'"
          class="rounded-full px-3 font-medium"
          :class="!isColorAvailable(color) && selectedColor !== color ? 'opacity-50' : ''"
          @click="selectColor(color)"
        >
          {{ color }}
        </UButton>
      </div>
    </div>

    <!-- Size Pills -->
    <div v-if="availableSizes.length > 0" class="space-y-1.5">
      <div class="text-xs font-bold text-highlighted">
        Size: <span class="text-primary">{{ selectedSize || 'Select' }}</span>
      </div>

      <div class="flex flex-wrap gap-1.5">
        <UButton
          v-for="size in availableSizes"
          :key="size"
          size="xs"
          :color="selectedSize === size && isSizeAvailable(size) ? 'success' : 'neutral'"
          :variant="selectedSize === size ? 'solid' : 'outline'"
          class="rounded-full px-3 font-medium"
          :class="!isSizeAvailable(size) ? 'line-through opacity-55' : ''"
          @click="selectedSize = size"
        >
          {{ size }}
        </UButton>
      </div>
    </div>

    <!-- Selected Combination Stock Feedback -->
    <div class="text-xs">
      <span v-if="!activeVariant" class="font-medium text-error">
        This combination is unavailable
      </span>
      <span v-else-if="activeVariant.qty <= 0" class="font-medium text-error">
        Out of stock in {{ [selectedColor, selectedSize].filter(Boolean).join(' / ') }}
      </span>
      <span v-else-if="activeVariant.qty <= 5" class="font-bold text-warning">
        Only {{ activeVariant.qty }} left in stock!
      </span>
      <span v-else class="font-medium text-success">
        In stock ({{ activeVariant.qty }} available)
      </span>
    </div>
  </div>
</template>
