<template>
  <div
    class="flex min-h-[55dvh] flex-col items-center justify-center gap-4 rounded-3xl border border-default bg-default p-6 text-center shadow-2xs sm:p-12"
  >
    <div class="grid size-24 place-items-center rounded-3xl bg-primary/10 p-4">
      <img
        src="/storefront/empty-cart.svg"
        alt="Empty shopping bag"
        class="size-16 object-contain"
      />
    </div>

    <div class="space-y-1.5">
      <h2 class="text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl">
        Your shopping bag is empty
      </h2>
      <p class="mx-auto max-w-md text-sm text-muted">
        Explore verified stores across electronics, fashion, beauty, and home essentials—all
        protected by 6-digit PIN escrow.
      </p>
    </div>

    <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
      <UButton
        size="xl"
        color="primary"
        variant="solid"
        icon="i-mdi-shopping-outline"
        label="Explore Catalog"
        to="/shop"
        class="min-h-12 rounded-full px-7 font-extrabold shadow-xs"
      />
      <UButton
        size="xl"
        color="neutral"
        variant="outline"
        icon="i-mdi-storefront-outline"
        label="Browse Stores"
        to="/stores"
        class="min-h-12 rounded-full px-6 font-bold"
      />
    </div>
  </div>
</template>
