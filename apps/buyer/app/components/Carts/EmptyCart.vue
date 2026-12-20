<template>
  <div class="flex min-h-[55dvh] flex-col items-center justify-center gap-3 p-6 text-center">
    <img src="/storefront/empty-cart.svg" alt="Empty cart" class="size-24 object-contain" />
    <h2 class="text-xl font-extrabold text-accent sm:text-2xl">
      Uh oh! Your cart appears to be empty.
    </h2>
    <p class="max-w-sm text-sm text-muted">
      You can browse categories or search for specific item(s).
    </p>
    <UButton
      color="primary"
      variant="solid"
      icon="i-mdi-storefront-outline"
      label="Explore Retail"
      to="/retail"
      class="mt-1 rounded-full px-6 font-bold"
    />
  </div>
</template>
