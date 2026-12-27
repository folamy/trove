<script setup lang="ts">
const sellerUrl = computed(() =>
  String(useRuntimeConfig().public.sellerUrl || '').replace(/\/$/, '')
)
const { isLoggedIn } = storeToRefs(useUserStore())
</script>

<template>
  <footer class="border-t border-default bg-default px-4 pt-10 pb-24 md:pb-10">
    <div class="mx-auto max-w-6xl">
      <div class="grid grid-cols-2 gap-8 md:grid-cols-12">
        <div class="col-span-2 space-y-3 md:col-span-4">
          <NuxtLink to="/" class="inline-flex items-center">
            <img src="/icons/light-logo.png" alt="Trove" class="h-10 w-auto dark:hidden" />
            <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-10 w-auto dark:block" />
          </NuxtLink>
          <p class="text-sm leading-relaxed text-muted">
            Your all-in-one marketplace for retail shopping, hot meals & catering, vehicle &
            equipment rentals, and career opportunities across Nigeria.
          </p>
        </div>

        <div class="space-y-2.5 text-sm md:col-span-3">
          <div class="font-bold text-highlighted">Marketplace</div>
          <div class="flex flex-col gap-2 text-muted">
            <NuxtLink to="/retail" class="hover:text-primary">Shop Retail</NuxtLink>
            <NuxtLink to="/kitchen" class="hover:text-primary">Trove Kitchen</NuxtLink>
            <NuxtLink to="/rentals" class="hover:text-primary">Rental Services</NuxtLink>
            <NuxtLink to="/jobs" class="hover:text-primary">Job Board</NuxtLink>
            <NuxtLink to="/stores" class="hover:text-primary">Verified Stores</NuxtLink>
          </div>
        </div>

        <div class="space-y-2.5 text-sm md:col-span-2">
          <div class="font-bold text-highlighted">My Account</div>
          <div class="flex flex-col gap-2 text-muted">
            <NuxtLink to="/users" class="hover:text-primary">
              {{ isLoggedIn ? 'Dashboard & Profile' : 'Sign In / Register' }}
            </NuxtLink>
            <NuxtLink to="/users/orders" class="hover:text-primary">Retail Orders</NuxtLink>
            <NuxtLink to="/users/orders/kitchen-orders" class="hover:text-primary">
              Kitchen Orders
            </NuxtLink>
            <NuxtLink to="/rentals" class="hover:text-primary">My Rentals</NuxtLink>
            <NuxtLink to="/wishlist" class="hover:text-primary">Saved Wishlist</NuxtLink>
          </div>
        </div>

        <div class="space-y-2.5 text-sm md:col-span-3">
          <div class="font-bold text-highlighted">For Merchants</div>
          <div class="flex flex-col gap-2 text-muted">
            <a
              :href="sellerUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="hover:text-primary"
            >
              Trove Seller & Kitchen Center
            </a>
            <a
              :href="`${sellerUrl}/login?tab=signup`"
              target="_blank"
              rel="noopener noreferrer"
              class="hover:text-primary"
            >
              Open a Store or Kitchen
            </a>
            <a href="mailto:support@trove.com" class="hover:text-primary">Contact Support</a>
          </div>
        </div>
      </div>

      <USeparator class="my-6" />

      <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <div>© {{ new Date().getFullYear() }} Trove Ecosystem. All rights reserved.</div>
        <div class="flex items-center gap-3">
          <NuxtLink to="/retail" class="hover:text-primary">Retail</NuxtLink>
          <span>•</span>
          <NuxtLink to="/kitchen" class="hover:text-primary">Kitchen</NuxtLink>
          <span>•</span>
          <NuxtLink to="/rentals" class="hover:text-primary">Rentals</NuxtLink>
          <span>•</span>
          <NuxtLink to="/jobs" class="hover:text-primary">Jobs</NuxtLink>
        </div>
      </div>
    </div>
  </footer>
</template>
