<script setup lang="ts">
definePageMeta({
  meta: {
    transition: 'zoomIn'
  }
})

const route = useRoute()
const slug = computed(() => String(route.params.slug ?? ''))
const client = useSupabaseClient()
const toast = useToast()

const ITEM_DETAIL_SELECT = `
  *,
  categories ( name ),
  sub_categories ( name ),
  group_categories ( name ),
  sellers!fk_items_seller_profile (
    id,
    business_name,
    slug,
    logo_url,
    is_verified,
    state,
    last_sign_in
  )
` as const

const { isWishlisted, toggleWishlist } = useUserWishlist()
const inWishlist = computed(() => (item.value ? isWishlisted(item.value.item_id) : false))

const cartStore = useUserCart()
const { cartItems, qtyByKey } = storeToRefs(cartStore)
const { itemQty, isVariantInCart, decreaseQty, increaseQty, addItemByKey } = cartStore

const { data: item } = await useAsyncData<ItemDetailWithSeller | null>(
  () => `item-${slug.value}`,
  async () => {
    if (!slug.value) {
      return null
    }

    const { data, error } = await client
      .from('items')
      .select(ITEM_DETAIL_SELECT)
      .eq('slug', slug.value)
      .eq('published', true)
      .maybeSingle()

    if (error) {
      console.error('Error fetching item details:', error.message)
      toast.add({
        title: error.message,
        color: 'error',
        icon: 'i-mdi-alert-circle-outline'
      })
      return null
    }

    return (data as ItemDetailWithSeller | null) ?? null
  },
  { watch: [slug] }
)

if (!item.value) {
  throw createError({
    statusCode: 404,
    statusMessage: 'Product or page not found',
    fatal: true
  })
}

const { data: makers } = await useItemMakers()

const makerName = computed(() => {
  const raw = item.value?.maker
  if (!raw) {
    return ''
  }
  const match = (makers.value ?? []).find(m => String(m.id) === String(raw))
  return match?.name || String(raw)
})

const itemCondition = computed(() =>
  getItemConditionBadge((item.value as { condition?: string | null } | null)?.condition)
)
const itemConditionNote = computed(
  () => (item.value as { condition_note?: string | null } | null)?.condition_note ?? ''
)

const queryColor = computed(() =>
  typeof route.query.color === 'string' ? route.query.color.trim() : ''
)
const querySize = computed(() =>
  typeof route.query.size === 'string' ? route.query.size.trim() : ''
)

const selectedColor = ref(queryColor.value)
const selectedSize = ref(querySize.value)
const activeVariant = ref<ItemVariant | null>(null)
const activeImageIdx = ref(0)
const buyButtonsRef = ref<HTMLElement | null>(null)
const showBuyButtons = ref(true)
const localQty = ref(1)

const images = computed(() =>
  Array.isArray(item.value?.images) && item.value.images.length > 0
    ? item.value.images
    : ['/store/bg-1.jpg']
)
const currentImage = computed(() => images.value[activeImageIdx.value] || images.value[0])

const parsedVariants = computed(() => parseItemVariants(item.value?.variants))

const parsedSpecifications = computed<ItemSpecification[]>(() => {
  const raw = item.value?.specifications
  if (!Array.isArray(raw)) {
    return []
  }
  return raw
    .filter((s): s is ItemSpecification => Boolean(s && typeof s === 'object'))
    .map(s => ({
      name: String(s.name ?? '').trim(),
      value: String(s.value ?? '').trim()
    }))
    .filter(s => s.name && s.value)
})

const baseSelectedPrice = computed(() =>
  activeVariant.value ? activeVariant.value.price : Number(item.value?.price ?? 0)
)
const hasDiscount = computed(() => Number(item.value?.discount_percent ?? 0) > 0)
const discountedSelectedPrice = computed(() =>
  applyItemDiscount(baseSelectedPrice.value, item.value?.discount_percent)
)

const activeStock = computed(() => {
  if (parsedVariants.value.length > 0) {
    return activeVariant.value?.qty ?? 0
  }
  return item.value?.qty_in_store ?? 0
})

const canAddToCart = computed(() => {
  if (!item.value) {
    return false
  }
  if (parsedVariants.value.length > 0) {
    return Boolean(activeVariant.value && activeVariant.value.qty > 0)
  }
  return (item.value.qty_in_store ?? 0) > 0
})

const currentCartKey = computed(() => {
  if (!item.value) {
    return ''
  }
  return makeCartEntryKey(item.value.item_id, selectedColor.value, selectedSize.value)
})

const isCurrentVariantInCart = computed(() => {
  if (!item.value) {
    return false
  }
  return isVariantInCart(item.value.item_id, selectedColor.value, selectedSize.value)
})

const displayedQty = computed(() => {
  const key = currentCartKey.value
  if (!key || !isCurrentVariantInCart.value) {
    return localQty.value
  }
  const found = cartItems.value.find(i => (i.cart_key ?? i.item_id) === key)
  if (found?.qty !== undefined) {
    return found.qty
  }
  return qtyByKey.value[key] ?? 1
})

watch(
  [currentCartKey, isCurrentVariantInCart, () => qtyByKey.value[currentCartKey.value]],
  ([key, inCart, syncedQty]) => {
    localQty.value = inCart && key ? (syncedQty ?? itemQty(key)) : 1
  },
  { immediate: true }
)

watch([queryColor, querySize], ([newColor, newSize]) => {
  if (newColor) {
    selectedColor.value = newColor
  }
  if (newSize) {
    selectedSize.value = newSize
  }
})

let observer: IntersectionObserver | null = null
onMounted(() => {
  if (buyButtonsRef.value && 'IntersectionObserver' in globalThis.window) {
    observer = new IntersectionObserver(
      entries => {
        showBuyButtons.value = entries[0]?.isIntersecting ?? true
      },
      { threshold: 0.1 }
    )
    observer.observe(buyButtonsRef.value)
  }
})
onBeforeUnmount(() => {
  observer?.disconnect()
})

const breadcrumbs = computed(() => {
  const crumbs: { label: string; to: string | { path: string; query: Record<string, string> } }[] =
    [
      { label: 'Home', to: '/' },
      { label: 'Shop', to: '/shop' }
    ]
  if (item.value?.categories?.name) {
    crumbs.push({
      label: item.value.categories.name,
      to: { path: '/shop', query: { category: String(item.value.category_id) } }
    })
  }
  if (item.value?.name) {
    crumbs.push({ label: item.value.name, to: `/${item.value.slug}` })
  }
  return crumbs
})

function prevImage() {
  activeImageIdx.value = (activeImageIdx.value - 1 + images.value.length) % images.value.length
}

function nextImage() {
  activeImageIdx.value = (activeImageIdx.value + 1) % images.value.length
}

function handleStepperPlus() {
  if (isCurrentVariantInCart.value) {
    increaseQty(currentCartKey.value, activeStock.value)
    return
  }
  increaseQty(currentCartKey.value, activeStock.value, localQty.value)
  if (localQty.value < activeStock.value) {
    localQty.value += 1
  }
}

function handleStepperMinus() {
  if (isCurrentVariantInCart.value) {
    decreaseQty(currentCartKey.value)
    return
  }
  decreaseQty(currentCartKey.value, localQty.value)
  if (localQty.value > 1) {
    localQty.value -= 1
  }
}

async function handleAddToCart() {
  if (!item.value || !canAddToCart.value) {
    return
  }
  if (isCurrentVariantInCart.value) {
    await navigateTo('/cart')
    return
  }
  addItemByKey(currentCartKey.value, localQty.value)
  localQty.value = 1
}

async function handleOrderNow() {
  if (!item.value || !canAddToCart.value) {
    return
  }
  if (!isCurrentVariantInCart.value) {
    addItemByKey(currentCartKey.value, localQty.value)
    localQty.value = 1
  }
  await navigateTo('/cart')
}
const config = useRuntimeConfig()
const buyerBaseUrl = computed(() => String(config.public.buyerUrl || '').replace(/\/$/, ''))

const shareImage = computed(() => {
  const firstImg = item.value?.images?.[0]
  if (firstImg && /^https?:\/\//i.test(firstImg)) {
    return firstImg
  }
  return `${buyerBaseUrl.value}/icons/favicon-512.png`
})

const shareTitle = computed(() => {
  if (!item.value) {
    return 'Trove e-Market'
  }
  const priceTag = usePriceFormatter(Number(item.value.price ?? 0))
  return `${item.value.name} (${priceTag}) | Trove`
})
if (slug.value === 'sw.js') {
  throw createError({ statusCode: 404 })
}
useSeoMeta({
  title: () => shareTitle.value,
  ogTitle: () => shareTitle.value,
  description: () =>
    item.value?.description?.slice(0, 160) || 'Shop & rent verified items on Trove.',
  ogDescription: () =>
    item.value?.description?.slice(0, 160) || 'Shop & rent verified items on Trove.',
  ogImage: () => shareImage.value,
  ogType: 'website',
  twitterCard: 'summary_large_image',
  twitterTitle: () => shareTitle.value,
  twitterDescription: () =>
    item.value?.description?.slice(0, 160) || 'Shop & rent verified items on Trove.',
  twitterImage: () => shareImage.value
})
</script>
<template>
  <div class="mx-auto max-w-7xl px-4 py-4 pb-24 sm:px-6 lg:pb-10">
    <UBreadcrumb :items="breadcrumbs" class="mb-4" />

    <!-- HERO CARD: Gallery + Buy Box -->
    <div class="rounded-2xl border border-default bg-default p-4 sm:p-6">
      <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <!-- Left: Image Gallery & Share (6 cols) -->
        <!-- Left: Image Gallery & Share (6 cols) -->
        <div class="space-y-3 lg:col-span-6">
          <div
            class="relative mx-auto flex aspect-square max-h-115 w-full items-center justify-center overflow-hidden rounded-2xl border border-default bg-white"
          >
            <img
              :src="currentImage"
              :alt="`${item?.name} ${activeImageIdx + 1}`"
              class="size-full object-contain transition duration-300"
            />

            <template v-if="images.length > 1">
              <UButton
                round
                size="sm"
                color="neutral"
                variant="solid"
                icon="i-mdi-chevron-left"
                aria-label="Previous image"
                class="absolute top-1/2 left-3 -translate-y-1/2 bg-white/90 text-slate-800 shadow-sm hover:bg-white"
                @click="prevImage"
              />
              <UButton
                round
                size="sm"
                color="neutral"
                variant="solid"
                icon="i-mdi-chevron-right"
                aria-label="Next image"
                class="absolute top-1/2 right-3 -translate-y-1/2 bg-white/90 text-slate-800 shadow-sm hover:bg-white"
                @click="nextImage"
              />
            </template>
          </div>

          <!-- Thumbnail Strip -->
          <div
            v-if="images.length > 1"
            class="flex justify-center gap-2 overflow-x-auto py-1 lg:justify-start"
          >
            <button
              v-for="(img, index) in images"
              :key="`${img}-${index}`"
              type="button"
              class="size-18 shrink-0 overflow-hidden rounded-xl border-2 bg-white transition hover:scale-95"
              :class="
                activeImageIdx === index
                  ? 'border-primary ring-2 ring-primary/25'
                  : 'border-default opacity-75 hover:opacity-100'
              "
              @click="activeImageIdx = index"
            >
              <img
                :src="img"
                :alt="`${item?.name} thumbnail ${index + 1}`"
                class="size-full object-contain"
              />
            </button>
          </div>
          <ViewsShareBar
            v-if="item"
            :title="item.name"
            :path="`/${item.slug}`"
            :share-text="`Check out ${item.name} (${usePriceFormatter(discountedSelectedPrice)}) on Trove:`"
          />
        </div>
        <!-- Right: Buy Box (6 cols) -->
        <div class="space-y-4 lg:col-span-6">
          <div class="space-y-1.5">
            <div class="flex items-start justify-between gap-3">
              <div>
                <p
                  v-if="item?.categories?.name"
                  class="text-xs font-extrabold tracking-wider text-primary uppercase"
                >
                  {{ item.categories.name }}
                </p>

                <h1 class="mt-0.5 text-2xl font-bold leading-snug text-highlighted sm:text-3xl">
                  {{ item?.name }}
                </h1>
              </div>

              <UButton
                v-if="item"
                round
                size="md"
                :color="inWishlist ? 'error' : 'neutral'"
                variant="soft"
                :icon="inWishlist ? 'i-mdi-heart' : 'i-mdi-heart-outline'"
                aria-label="Toggle wishlist"
                class="shrink-0"
                @click="toggleWishlist(item.item_id)"
              />
            </div>

            <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
              <UBadge
                v-if="item"
                :color="itemCondition.color"
                variant="subtle"
                size="sm"
                :icon="itemCondition.icon"
                :label="itemCondition.label"
              />

              <div v-if="makerName">
                <span class="text-muted">Brand: </span>
                <span class="font-medium text-highlighted">{{ makerName }}</span>
              </div>

              <div v-if="(item?.review_count ?? 0) > 0" class="inline-flex items-center gap-1">
                <UIcon
                  v-for="star in 5"
                  :key="star"
                  name="i-mdi-star"
                  class="size-4"
                  :class="
                    star <= Math.round(Number(item?.rating ?? 0)) ? 'text-amber-500' : 'text-dimmed'
                  "
                />
                <span class="ml-1 font-bold text-highlighted">
                  {{ Number(item?.rating ?? 0).toFixed(1) }}
                </span>
                <span class="text-xs text-muted">({{ item?.review_count }} reviews)</span>
              </div>
              <UBadge v-else color="primary" variant="subtle" size="xs" label="New Arrival" />
            </div>
          </div>

          <USeparator />

          <!-- Price & Discount -->
          <div class="flex flex-wrap items-baseline gap-2.5">
            <span class="text-3xl font-extrabold text-primary">
              {{ usePriceFormatter(discountedSelectedPrice) }}
            </span>
            <del v-if="hasDiscount" class="text-base text-muted">
              {{ usePriceFormatter(baseSelectedPrice) }}
            </del>
            <UBadge v-if="hasDiscount" color="error" variant="solid" class="font-bold">
              Save {{ Math.round(Number(item?.discount_percent)) }}%
            </UBadge>
          </div>

          <!-- Color & Size Variant Selector -->
          <ViewsVariantSelector
            v-if="parsedVariants.length > 0"
            v-model:color="selectedColor"
            v-model:size="selectedSize"
            :variants="parsedVariants"
            @change="(v: ItemVariant | null) => (activeVariant = v)"
          />

          <!-- Pre-owned / Refurbished Seller Condition Note -->
          <UAlert
            v-if="item && itemCondition.value !== 'new'"
            :color="itemCondition.color"
            variant="subtle"
            :icon="itemCondition.icon"
            :title="`Condition: ${itemCondition.label}`"
            :description="
              itemConditionNote ||
              'Pre-owned or refurbished item. Please review photos and specifications carefully before ordering.'
            "
          />

          <!-- Short Overview -->
          <div
            v-if="item?.overview"
            class="prose prose-sm max-w-none text-muted dark:prose-invert"
            v-html="sanitizeRichTextHtml(item.overview)"
          />

          <USeparator />

          <!-- Quantity Stepper & Action Buttons -->
          <div class="space-y-3">
            <div class="flex items-center gap-4">
              <span class="text-sm font-bold text-highlighted">Quantity</span>
              <div
                class="inline-flex items-center rounded-full border border-default bg-elevated/50"
              >
                <UButton
                  icon="i-mdi-minus"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  class="rounded-l-full"
                  @click="handleStepperMinus"
                />
                <span class="min-w-10 text-center text-sm font-bold text-highlighted">
                  {{ displayedQty }}
                </span>
                <UButton
                  icon="i-mdi-plus"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  class="rounded-r-full"
                  @click="handleStepperPlus"
                />
              </div>
            </div>

            <div ref="buyButtonsRef" class="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
              <UButton
                block
                size="lg"
                color="primary"
                variant="solid"
                :icon="isCurrentVariantInCart ? 'i-mdi-cart-check' : 'i-mdi-cart-plus'"
                :label="isCurrentVariantInCart ? 'View in Cart' : 'Add to Cart'"
                :disabled="!canAddToCart"
                class="rounded-full font-bold"
                @click="handleAddToCart"
              />

              <UButton
                block
                size="lg"
                color="accent"
                variant="outline"
                icon="i-mdi-lightning-bolt"
                :label="canAddToCart ? 'Order Now' : 'Out of Stock'"
                :disabled="!canAddToCart"
                class="rounded-full font-bold"
                @click="handleOrderNow"
              />
            </div>
          </div>

          <!-- Trust Badges -->
          <div class="grid grid-cols-3 gap-2 pt-1 text-xs text-muted">
            <div class="flex items-center gap-1.5">
              <UIcon name="i-mdi-shield-check-outline" class="size-4 shrink-0 text-success" />
              <span>Verified Seller</span>
            </div>
            <div class="flex items-center gap-1.5">
              <UIcon name="i-mdi-truck-fast-outline" class="size-4 shrink-0 text-primary" />
              <span>Fast Delivery</span>
            </div>
            <div class="flex items-center gap-1.5">
              <UIcon name="i-mdi-keyboard-return" class="size-4 shrink-0 text-secondary" />
              <span>7-Day Return</span>
            </div>
          </div>
        </div>
      </div>
    </div>
    <!-- BELOW THE FOLD: Description & Specs (8 cols) + Seller Card (4 cols) -->
    <div class="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <!-- Left: Description & Technical Specifications -->
      <div class="space-y-4 lg:col-span-8">
        <div
          v-if="item?.description"
          class="rounded-2xl border border-default bg-default p-4 sm:p-6"
        >
          <h2 class="mb-3 text-base font-bold text-highlighted">About This Product</h2>
          <div
            class="prose prose-sm max-w-none leading-relaxed text-default dark:prose-invert"
            v-html="sanitizeRichTextHtml(item.overview)"
          />
        </div>

        <div
          v-if="parsedSpecifications.length > 0"
          class="rounded-2xl border border-default bg-default p-4 sm:p-6"
        >
          <h2 class="mb-3 text-base font-bold text-highlighted">Technical Specifications</h2>
          <div class="overflow-hidden rounded-xl border border-default">
            <table class="w-full divide-y divide-default text-left text-sm">
              <tbody class="divide-y divide-default">
                <tr v-for="(spec, s) in parsedSpecifications" :key="`${spec.name}-${s}`">
                  <th class="w-2/5 bg-muted/40 px-4 py-2.5 font-semibold text-highlighted">
                    {{ spec.name }}
                  </th>
                  <td class="px-4 py-2.5 text-muted">
                    {{ spec.value }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Right: Seller Storefront Card & Delivery Policy -->
      <div class="space-y-4 lg:col-span-4">
        <div
          v-if="item?.sellers"
          class="space-y-3 rounded-2xl border border-default bg-default p-4 sm:p-5"
        >
          <p class="text-[11px] font-extrabold tracking-wider text-muted uppercase">Sold By</p>

          <NuxtLink
            :to="`/stores/${item.sellers.slug}`"
            class="flex items-center gap-3 text-inherit hover:opacity-90"
          >
            <img
              :src="item.sellers.logo_url || '/icons/logo-light1.png'"
              :alt="item.sellers.business_name"
              class="size-13 shrink-0 rounded-full border border-default object-cover"
            />

            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1">
                <span class="truncate text-base font-bold text-highlighted">
                  {{ item.sellers.business_name }}
                </span>
                <UIcon
                  v-if="item.sellers.is_verified"
                  name="i-mdi-check-decagram"
                  class="size-4 shrink-0 text-primary"
                />
              </div>

              <div
                v-if="item.sellers.state"
                class="mt-0.5 flex items-center gap-1 text-xs text-muted"
              >
                <UIcon name="i-mdi-map-marker" class="size-3.5 text-secondary" />
                <span>{{ item.sellers.state }}</span>
              </div>
            </div>
          </NuxtLink>

          <USeparator />

          <div class="space-y-1.5 text-sm">
            <div v-if="item.sellers.last_sign_in" class="flex justify-between">
              <span class="text-muted">Last Active</span>
              <span class="font-medium text-highlighted">
                {{ formatLastActive(item.sellers.last_sign_in) }}
              </span>
            </div>
            <div class="flex justify-between">
              <span class="text-muted">Response Rate</span>
              <span class="font-medium text-highlighted">100%</span>
            </div>
            <div class="flex justify-between">
              <span class="text-muted">Avg. Shipping Time</span>
              <span class="font-medium text-highlighted">1–2 days</span>
            </div>
          </div>

          <UButton
            block
            color="primary"
            variant="outline"
            label="Visit Storefront"
            trailing-icon="i-mdi-storefront-outline"
            :to="`/stores/${item.sellers.slug}`"
            class="mt-1 rounded-full"
          />
          <UButton
            block
            color="neutral"
            variant="soft"
            icon="i-mdi-headset"
            label="Ask Trove Concierge"
            :to="{
              path: '/users/messages',
              query: {
                item: item.item_id,
                seller: item.sellers.id,
                subject: item.name,
                q: `Hi Trove Concierge, I'd like to confirm availability/details for '${item.name}' from ${item.sellers.business_name}.`
              }
            }"
            class="rounded-full"
          />
        </div>

        <!-- Delivery & Returns Card -->
        <div class="space-y-1.5 rounded-2xl border border-default bg-default p-4 sm:p-5">
          <h3 class="text-sm font-bold text-highlighted">Delivery & Returns</h3>
          <p class="text-xs text-muted">
            • Estimated delivery within 24–72 hours after seller confirmation.
          </p>
          <p class="text-xs text-muted">
            • 7-day return policy if the item differs from its description.
          </p>
        </div>
      </div>
    </div>

    <!-- Customer Reviews, Sponsored Picks & Recently Viewed -->
    <div class="mt-4 space-y-4">
      <ViewsItemReviewsSection v-if="item?.item_id" :item-id="item?.item_id as string" />
      <ViewsSponsoredStrip
        v-if="item?.item_id"
        title="Sponsored Picks You May Like"
        :exclude-item-ids="[item.item_id]"
      />
      <ViewsViewedItem :current-item-id="item?.item_id" />
    </div>

    <!-- Sticky Mobile Bottom Buy Bar -->
    <div
      v-if="!showBuyButtons"
      class="fixed inset-x-0 bottom-0 z-30 border-t border-default bg-default/95 p-2.5 backdrop-blur-md lg:hidden"
    >
      <div class="grid grid-cols-2 gap-2">
        <UButton
          block
          size="md"
          color="primary"
          variant="solid"
          :icon="isCurrentVariantInCart ? 'i-mdi-cart-check' : 'i-mdi-cart-plus'"
          :label="isCurrentVariantInCart ? 'View in Cart' : 'Add to Cart'"
          :disabled="!canAddToCart"
          class="rounded-full font-bold"
          @click="handleAddToCart"
        />
        <UButton
          block
          size="md"
          color="accent"
          variant="outline"
          icon="i-mdi-lightning-bolt"
          :label="canAddToCart ? 'Order Now' : 'Out of Stock'"
          :disabled="!canAddToCart"
          class="rounded-full font-bold"
          @click="handleOrderNow"
        />
      </div>
    </div>
  </div>
</template>
