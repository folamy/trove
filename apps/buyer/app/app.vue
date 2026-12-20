<script setup lang="ts">
useHead({
  titleTemplate: titleChunk => (titleChunk ? `${titleChunk} | Trove e-Market` : 'Trove e-Market')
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
