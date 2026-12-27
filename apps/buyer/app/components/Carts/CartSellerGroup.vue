<script setup lang="ts">
defineProps<{
  group: CartSellerGroup
}>()
</script>

<template>
  <section class="overflow-hidden rounded-3xl border border-default bg-default shadow-2xs">
    <!-- Verified Merchant Shipment Header -->
    <div
      class="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-elevated/40 px-4 py-3.5 sm:px-6"
    >
      <NuxtLink
        v-if="group.seller?.slug"
        :to="`/stores/${group.seller.slug}`"
        class="group flex min-w-0 items-center gap-3 hover:opacity-90"
      >
        <img
          :src="group.seller.logo_url || '/icons/logo-light1.png'"
          :alt="group.seller.business_name"
          class="size-10 shrink-0 rounded-2xl border border-default bg-default object-cover"
        />

        <div class="min-w-0">
          <div class="flex items-center gap-1">
            <span class="truncate text-sm font-extrabold text-highlighted group-hover:text-primary">
              {{ group.seller.business_name }}
            </span>
            <UIcon
              v-if="group.seller.is_verified"
              name="i-mdi-check-decagram"
              class="size-4 shrink-0 text-primary"
            />
          </div>
          <div v-if="group.seller.state" class="text-[11px] text-muted">
            Ships from {{ group.seller.state }}
          </div>
        </div>
      </NuxtLink>

      <div v-else class="flex items-center gap-2">
        <span class="grid size-9 place-items-center rounded-xl bg-primary/10 text-primary">
          <UIcon name="i-mdi-storefront-outline" class="size-5" />
        </span>
        <span class="text-sm font-extrabold text-highlighted">Trove Merchant</span>
      </div>

      <UBadge color="primary" variant="subtle" size="sm" class="rounded-full font-bold">
        {{ group.itemCount }} {{ group.itemCount === 1 ? 'item' : 'items' }}
      </UBadge>
    </div>

    <!-- Store Items List -->
    <div class="divide-y divide-default">
      <div v-for="item in group.entries" :key="item.cart_key || item.item_id" class="p-4 sm:p-6">
        <slot :item="item" />
      </div>
    </div>

    <!-- Store Shipment Subtotal Footer -->
    <div
      class="flex items-center justify-between border-t border-default bg-elevated/25 px-4 py-3 sm:px-6"
    >
      <span class="text-xs font-semibold text-muted">Store Subtotal</span>
      <span class="text-base font-extrabold text-primary">
        {{ usePriceFormatter(group.subtotal) }}
      </span>
    </div>
  </section>
</template>
