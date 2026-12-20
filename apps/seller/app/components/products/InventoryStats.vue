<script setup lang="ts">
const { total, live, outOfStock } = defineProps<{
  total: number
  live: number
  outOfStock: number
}>()
</script>

<template>
  <div class="grid grid-cols-3 gap-3">
    <div class="rounded-2xl border border-default bg-default p-4">
      <div class="truncate text-xs text-muted">Total</div>
      <div class="mt-1 text-lg font-bold text-highlighted sm:text-xl">{{ total }}</div>
    </div>

    <div class="rounded-2xl border border-default bg-default p-4">
      <div class="truncate text-xs text-muted">Live</div>
      <div class="mt-1 text-lg font-bold text-success sm:text-xl">{{ live }}</div>
    </div>

    <div class="rounded-2xl border border-default bg-default p-4">
      <div class="truncate text-xs text-muted">Sold Out</div>
      <div
        class="mt-1 text-lg font-bold sm:text-xl"
        :class="outOfStock > 0 ? 'text-error' : 'text-highlighted'"
      >
        {{ outOfStock }}
      </div>
    </div>
  </div>
</template>
