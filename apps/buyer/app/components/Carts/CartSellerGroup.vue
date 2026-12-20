<script setup lang="ts">
defineProps<{
  group: CartSellerGroup
}>()
</script>

<template>
  <div class="w-full overflow-hidden rounded-xl border border-default bg-default">
    <!-- Seller Store Header -->
    <div
      class="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-muted/30 px-4 py-2.5"
    >
      <NuxtLink
        v-if="group.seller?.slug"
        :to="`/stores/${group.seller.slug}`"
        class="flex min-w-0 items-center gap-2.5 hover:opacity-90"
      >
        <img
          :src="group.seller.logo_url || '/icons/logo-light1.png'"
          :alt="group.seller.business_name"
          class="size-8 shrink-0 rounded-full border border-default object-cover"
        />

        <div class="flex min-w-0 items-center gap-1">
          <span class="truncate text-sm font-bold text-highlighted">
            {{ group.seller.business_name }}
          </span>
          <UIcon
            v-if="group.seller.is_verified"
            name="i-mdi-check-decagram"
            class="size-4 shrink-0 text-primary"
          />
        </div>
      </NuxtLink>

      <div v-else class="flex items-center gap-1.5">
        <UIcon name="i-mdi-storefront-outline" class="size-5 text-muted" />
        <span class="text-sm font-bold text-highlighted">Trove Seller</span>
      </div>

      <UBadge v-if="group.seller?.state" color="primary" variant="outline" size="xs">
        Ships from {{ group.seller.state }}
      </UBadge>
    </div>

    <!-- Items Belonging to This Seller -->
    <div class="divide-y divide-default">
      <div v-for="item in group.entries" :key="item.cart_key || item.item_id" class="p-3 sm:p-4">
        <slot :item="item" />
      </div>
    </div>

    <!-- Per-Seller Subtotal Footer -->
    <div class="flex items-center justify-between border-t border-default bg-muted/20 px-4 py-2.5">
      <span class="text-xs text-muted">
        Store Subtotal ({{ group.itemCount }} {{ group.itemCount === 1 ? 'item' : 'items' }})
      </span>
      <span class="text-sm font-bold text-primary">
        {{ usePriceFormatter(group.subtotal) }}
      </span>
    </div>
  </div>
</template>
