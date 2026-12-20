<script setup lang="ts">
const leftDrawer = ref(false)
const openDrawer = (val: boolean) => {
  leftDrawer.value = val
}
</script>

<template>
  <UApp>
    <PwaInstallBanner app-name="Trove e-Market" />
    <div class="flex min-h-dvh flex-col bg-default text-default">
      <HeadersMainHeader :drawer="leftDrawer" @drawer-open="openDrawer" />
      <!-- <HeadersLeftDrawer v-model="leftDrawer" @drawer-open="openDrawer" /> -->

      <main class="flex-1">
        <slot />
      </main>

      <footer class="border-t border-default bg-elevated px-4 py-6 text-muted">
        <div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 text-xs">
          <div class="flex items-center gap-2">
            <img src="/icons/light-logo.png" alt="Trove" class="h-6 w-auto dark:hidden" />
            <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-6 w-auto dark:block" />
            <span>© {{ new Date().getFullYear() }} Trove. All rights reserved.</span>
          </div>

          <nav aria-label="Footer links" class="flex flex-wrap items-center gap-4">
            <NuxtLink to="/shop" class="hover:text-highlighted">Shop</NuxtLink>
            <NuxtLink to="/rentals" class="hover:text-highlighted">Rentals</NuxtLink>
            <NuxtLink to="/jobs" class="hover:text-highlighted">Jobs</NuxtLink>
            <NuxtLink to="/stores" class="hover:text-highlighted">Stores</NuxtLink>
          </nav>
        </div>
      </footer>
    </div>
  </UApp>
</template>
