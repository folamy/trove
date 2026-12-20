<script setup lang="ts">
const emit = defineEmits<{
  (e: 'close'): void
}>()

const { clearCart } = useUserCart()
const { sellerGroups } = useGroupedCart()

function handleClearCart() {
  clearCart()
  emit('close')
}
</script>

<template>
  <div class="space-y-4">
    <div class="max-h-[60dvh] space-y-3 overflow-y-auto pr-1">
      <CartsCartSellerGroup v-for="group in sellerGroups" :key="group.sellerId" :group="group">
        <template #default="{ item }">
          <CartsCartItem :item="item" />
        </template>
      </CartsCartSellerGroup>
    </div>

    <div class="flex items-center justify-end gap-2 border-t border-default pt-3">
      <UButton
        color="error"
        variant="soft"
        icon="i-mdi-delete"
        label="Clear Cart"
        class="rounded-full"
        @click="handleClearCart"
      />
      <UButton
        color="secondary"
        variant="solid"
        icon="i-mdi-cart-arrow-right"
        label="Done"
        class="rounded-full px-5 font-semibold"
        @click="emit('close')"
      />
    </div>
  </div>
</template>
