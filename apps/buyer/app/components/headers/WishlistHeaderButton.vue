<script setup lang="ts">
const wishlistStore = useUserWishlist()
const { wishlistCount } = storeToRefs(wishlistStore)
</script>

<template>
  <q-btn
    flat
    round
    dense
    to="/users/wishlist"
    :icon="wishlistCount > 0 ? 'mdi-heart' : 'mdi-heart-outline'"
    :color="wishlistCount > 0 ? 'negative' : undefined"
    aria-label="Wishlist"
  >
    <q-badge v-if="wishlistCount > 0" color="negative" text-color="white" floating rounded>
      {{ wishlistCount > 99 ? '99+' : wishlistCount }}
    </q-badge>

    <q-tooltip>Wishlist ({{ wishlistCount }})</q-tooltip>
  </q-btn>
</template>
