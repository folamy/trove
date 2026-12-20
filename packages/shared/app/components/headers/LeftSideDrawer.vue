<script setup lang="ts">
const model = defineModel({ type: Boolean, default: false })
const route = useRoute()

watch(
  () => route.fullPath,
  () => {
    model.value = false
    console.log(route.meta)
  }
)
</script>
<template>
  <!-- Mobile backdrop -->
  <div v-if="model" class="app-drawer-backdrop lt-md" @click="model = false" />

  <!-- SSR-safe Sidebar -->
  <aside class="app-sidebar bg-default" :class="{ 'app-sidebar--open': model }">
    <slot></slot>
  </aside>
</template>
