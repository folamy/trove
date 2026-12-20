<script setup lang="ts">
useHead({
  titleTemplate: titleChunk => (titleChunk ? `${titleChunk} | Trove e-Seller` : 'Trove e-Seller')
})
</script>

<template>
  <UApp>
    <NuxtPwaManifest />
    <NetworkStatusBanner />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
