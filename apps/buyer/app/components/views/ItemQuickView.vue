<script setup lang="ts">
const emit = defineEmits<{
  (e: 'close'): void
}>()

const { item } = defineProps<{
  item: ItemDetailWithSeller
}>()

const cartStore = useUserCart()
const { qtyByKey, cartItems } = storeToRefs(cartStore)
const { itemQty, addItemByKey, decreaseQty, increaseQty, isVariantInCart } = cartStore

const activeImageIdx = ref(0)
const selectedSize = ref('')
const selectedColor = ref('')
const activeVariant = ref<ItemVariant | null>(null)
const localQty = ref(1)

const hasDiscount = computed(() => Number(item?.discount_percent ?? 0) > 0)

const basePrice = computed(() =>
  activeVariant.value ? activeVariant.value.price : Number(item?.price ?? 0)
)

const images = computed(() =>
  Array.isArray(item?.images) && item.images.length > 0 ? item.images : ['/store/bg-1.jpg']
)

const currentImage = computed(() => images.value[activeImageIdx.value] || images.value[0])

const parsedVariants = computed(() => parseItemVariants(item?.variants))

const displayPrice = computed(() => {
  if (activeVariant.value) {
    return usePriceFormatter(applyItemDiscount(activeVariant.value.price, item?.discount_percent))
  }
  return item ? formatItemPriceRange(item) : ''
})

const activeStock = computed(() => {
  if (parsedVariants.value.length > 0) {
    return activeVariant.value?.qty ?? 0
  }
  return item?.qty_in_store ?? 0
})

const canAddToCart = computed(() => {
  if (!item) {
    return false
  }
  if (parsedVariants.value.length > 0) {
    return Boolean(activeVariant.value && activeVariant.value.qty > 0)
  }
  return (item.qty_in_store ?? 0) > 0
})

const currentCartKey = computed(() => {
  if (!item) {
    return ''
  }
  return makeCartEntryKey(item.item_id, selectedColor.value, selectedSize.value)
})

const isCurrentVariantInCart = computed(() => {
  if (!item) {
    return false
  }
  return isVariantInCart(item.item_id, selectedColor.value, selectedSize.value)
})

const displayedQty = computed(() => {
  const key = currentCartKey.value
  if (!key || !isCurrentVariantInCart.value) {
    return localQty.value
  }
  const found = cartItems.value.find(i => (i.cart_key ?? i.item_id) === key)
  if (found?.qty !== undefined) {
    return found.qty
  }
  return qtyByKey.value[key] ?? 1
})

watch(
  [currentCartKey, isCurrentVariantInCart, () => qtyByKey.value[currentCartKey.value]],
  ([key, inCart, syncedQty]) => {
    localQty.value = inCart && key ? (syncedQty ?? itemQty(key)) : 1
  },
  { immediate: true }
)

function prevImage() {
  activeImageIdx.value = (activeImageIdx.value - 1 + images.value.length) % images.value.length
}

function nextImage() {
  activeImageIdx.value = (activeImageIdx.value + 1) % images.value.length
}

function handleStepperPlus() {
  if (isCurrentVariantInCart.value) {
    increaseQty(currentCartKey.value, activeStock.value)
    return
  }
  increaseQty(currentCartKey.value, activeStock.value, localQty.value)
  if (localQty.value < activeStock.value) {
    localQty.value += 1
  }
}

function handleStepperMinus() {
  if (isCurrentVariantInCart.value) {
    decreaseQty(currentCartKey.value)
    return
  }
  decreaseQty(currentCartKey.value, localQty.value)
  if (localQty.value > 1) {
    localQty.value -= 1
  }
}

async function handleAddToCart() {
  if (!item || !canAddToCart.value) {
    return
  }

  if (isCurrentVariantInCart.value) {
    emit('close')
    await navigateTo('/cart')
    return
  }

  addItemByKey(currentCartKey.value, localQty.value)
  localQty.value = 1
}

const detailLink = computed(() => {
  const query: Record<string, string> = {}
  if (selectedColor.value) {
    query.color = selectedColor.value
  }
  if (selectedSize.value) {
    query.size = selectedSize.value
  }
  return {
    path: `/${item.slug}`,
    query
  }
})
</script>

<template>
  <div class="grid grid-cols-1 gap-5 bg-default sm:grid-cols-12">
    <!-- Left: Image Gallery -->
    <div class="space-y-2.5 sm:col-span-6">
      <div
        class="relative aspect-square overflow-hidden rounded-2xl border border-default bg-white"
      >
        <img
          :src="currentImage"
          :alt="item.name"
          class="size-full object-contain transition duration-300"
        />

        <template v-if="images.length > 1">
          <UButton
            round
            size="xs"
            color="neutral"
            variant="solid"
            icon="i-mdi-chevron-left"
            aria-label="Previous image"
            class="absolute top-1/2 left-2 -translate-y-1/2 bg-white/90 text-slate-800 shadow-sm hover:bg-white"
            @click="prevImage"
          />
          <UButton
            round
            size="xs"
            color="neutral"
            variant="solid"
            icon="i-mdi-chevron-right"
            aria-label="Next image"
            class="absolute top-1/2 right-2 -translate-y-1/2 bg-white/90 text-slate-800 shadow-sm hover:bg-white"
            @click="nextImage"
          />
        </template>
      </div>

      <!-- Thumbnails -->
      <div v-if="images.length > 1" class="flex gap-2 overflow-x-auto pb-1">
        <button
          v-for="(img, index) in images"
          :key="`${img}-${index}`"
          type="button"
          class="size-16 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 bg-white transition hover:scale-95"
          :class="
            activeImageIdx === index
              ? 'border-primary ring-2 ring-primary/25'
              : 'border-default opacity-75 hover:opacity-100'
          "
          @click="activeImageIdx = index"
        >
          <img :src="img" :alt="`${item.name} ${index + 1}`" class="size-full object-contain" />
        </button>
      </div>
    </div>

    <!-- Right: Details, Variants, Quantity & Actions -->
    <div class="flex flex-col justify-between gap-4 sm:col-span-6">
      <div class="space-y-4">
        <div>
          <h3 class="text-base font-bold leading-snug text-highlighted">{{ item.name }}</h3>
          <div class="mt-1.5 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-baseline gap-2">
              <span class="text-lg font-extrabold text-primary">{{ displayPrice }}</span>
              <del v-if="hasDiscount && activeVariant" class="text-xs text-muted">
                {{ usePriceFormatter(basePrice) }}
              </del>
            </div>
            <UBadge :color="activeStock > 0 ? 'success' : 'error'" variant="subtle" size="xs">
              {{ activeStock > 0 ? `${activeStock} in stock` : 'Out of stock' }}
            </UBadge>
          </div>
          <p class="mt-0.5 text-xs text-muted">Delivery is calculated at checkout</p>
        </div>

        <!-- Variant Selector -->
        <div v-if="parsedVariants.length > 0">
          <ViewsVariantSelector
            v-model:color="selectedColor"
            v-model:size="selectedSize"
            :variants="parsedVariants"
            @change="(v: ItemVariant | null) => (activeVariant = v)"
          />
        </div>

        <!-- Quantity Stepper -->
        <div class="space-y-1.5">
          <label class="block text-xs font-bold text-highlighted">Quantity</label>
          <div class="inline-flex items-center rounded-full border border-default bg-elevated/50">
            <UButton
              icon="i-mdi-minus"
              color="neutral"
              variant="ghost"
              size="sm"
              class="rounded-l-full"
              :disabled="displayedQty <= 1"
              @click="handleStepperMinus"
            />
            <span class="min-w-10 text-center text-sm font-bold text-highlighted">
              {{ displayedQty }}
            </span>
            <UButton
              icon="i-mdi-plus"
              color="neutral"
              variant="ghost"
              size="sm"
              class="rounded-r-full"
              :disabled="displayedQty >= activeStock"
              @click="handleStepperPlus"
            />
          </div>
        </div>
      </div>

      <!-- Action Buttons -->
      <div class="flex flex-col gap-2 pt-2">
        <UButton
          block
          size="lg"
          color="primary"
          variant="solid"
          :icon="isCurrentVariantInCart ? 'i-mdi-cart-check' : 'i-mdi-cart-plus'"
          :label="isCurrentVariantInCart ? 'View in Cart' : 'Add to Cart'"
          :disabled="!canAddToCart"
          class="rounded-full font-bold"
          @click="handleAddToCart"
        />

        <UButton
          block
          size="lg"
          color="neutral"
          variant="outline"
          label="View Full Details"
          trailing-icon="i-mdi-arrow-right"
          :to="detailLink"
          class="rounded-full"
          @click="emit('close')"
        />
      </div>
    </div>
  </div>
</template>
