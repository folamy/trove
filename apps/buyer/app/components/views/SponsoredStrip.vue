<script setup lang="ts">
const { excludeItemIds = [], title = 'Sponsored Picks' } = defineProps<{
  excludeItemIds?: string[]
  title?: string
}>()

const { fetchActiveSponsoredAds, trackAdClick } = useSponsoredAds()

const { data: adsData } = await useAsyncData(
  () => `sponsored-strip-${excludeItemIds.join(',') || 'all'}`,
  () => fetchActiveSponsoredAds(),
  { default: () => ({ sponsoredItems: [], sponsoredRentals: [] }) }
)

const visibleAds = computed(() => {
  const excluded = new Set(excludeItemIds)
  return adsData.value.sponsoredItems.filter(ad => !excluded.has(ad.item.item_id)).slice(0, 4)
})
</script>

<template>
  <section
    v-if="visibleAds.length > 0"
    class="space-y-3 rounded-2xl border border-warning/30 bg-warning/5 p-4 sm:p-5"
  >
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <UIcon name="i-mdi-bullhorn-outline" class="size-4 text-warning" />
        <h2 class="text-sm font-extrabold tracking-wide text-highlighted uppercase">
          {{ title }}
        </h2>
      </div>
      <UBadge color="warning" variant="subtle" size="xs" label="Sponsored" />
    </div>

    <div class="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-4">
      <div
        v-for="ad in visibleAds"
        :key="ad.adId"
        class="relative"
        @click.capture="trackAdClick(ad.adId)"
      >
        <UBadge
          color="warning"
          variant="solid"
          size="xs"
          label="Sponsored"
          class="absolute top-3 right-3 z-10 font-bold"
        />
        <ViewsItemCard :item="ad.item" />
      </div>
    </div>
  </section>
</template>
