<script setup lang="ts">
definePageMeta({
  middleware: ['reset-page-title'],
  meta: {
    transition: 'zoomIn'
  }
})

const route = useRoute()
const slug = computed(() => String(route.params.slug ?? ''))
const client = useSupabaseClient()

const { triggerHaptic } = useNativeBridge()
const { setPageTitle } = usePageTitle()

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
      notify({
        message: error.message,
        type: 'negative',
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

watchEffect(() => {
  if (item.value?.name) {
    setPageTitle({ title: item.value.name })
  }
})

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

const firstInStockVariant =
  parsedVariants.value.find(v => v.qty > 0) ?? parsedVariants.value[0] ?? null
if (!selectedColor.value && firstInStockVariant?.color) {
  selectedColor.value = firstInStockVariant.color
}
if (!selectedSize.value && firstInStockVariant?.size) {
  selectedSize.value = firstInStockVariant.size
}

const activeVariant = computed<ItemVariant | null>(() => {
  if (parsedVariants.value.length === 0) {
    return null
  }
  return (
    parsedVariants.value.find(
      v =>
        (!v.color || v.color === selectedColor.value) && (!v.size || v.size === selectedSize.value)
    ) ?? null
  )
})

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

function updateFloatingBuyBar() {
  if (!buyButtonsRef.value || !import.meta.client) {
    return
  }
  const rect = buyButtonsRef.value.getBoundingClientRect()
  const headerBottom = 96
  const dockTop = globalThis.window.innerHeight - (globalThis.window.innerWidth < 768 ? 68 : 0)
  showBuyButtons.value = rect.bottom > headerBottom && rect.top < dockTop
}

onMounted(() => {
  nextTick(() => {
    updateFloatingBuyBar()
    setTimeout(updateFloatingBuyBar, 350)
  })
  globalThis.window.addEventListener('scroll', updateFloatingBuyBar, { passive: true })
  globalThis.window.addEventListener('resize', updateFloatingBuyBar, { passive: true })
})

onBeforeUnmount(() => {
  globalThis.window.removeEventListener('scroll', updateFloatingBuyBar)
  globalThis.window.removeEventListener('resize', updateFloatingBuyBar)
})

const breadcrumbs = computed(() => {
  const crumbs: { label: string; to: string | { path: string; query: Record<string, string> } }[] =
    [
      { label: 'Retail', to: '/retail' },
      { label: 'Catalog', to: '/shop' }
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
  await triggerHaptic('medium')
  addItemByKey(currentCartKey.value, localQty.value)
  localQty.value = 1
}

async function handleOrderNow() {
  if (!item.value || !canAddToCart.value) {
    return
  }
  if (!isCurrentVariantInCart.value) {
    await triggerHaptic('medium')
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
  <div class="mx-auto max-w-7xl space-y-5 px-3.5 py-3 pb-36 sm:px-6 sm:py-4 lg:pb-12">
    <!-- Top Navigation & Breadcrumb Strip (Desktop Only — Mobile uses Native Header Back Arrow) -->
    <div class="hidden flex-wrap items-center justify-between gap-3 md:flex">
      <UBreadcrumb :items="breadcrumbs" />

      <UButton
        to="/shop"
        size="md"
        color="neutral"
        variant="ghost"
        icon="i-mdi-arrow-left"
        label="Back to Catalog"
        class="min-h-10 rounded-full px-4 font-bold"
      />
    </div>

    <!-- Main Asymmetric 7 / 5 Product Stage -->
    <div class="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 lg:gap-8">
      <!-- LEFT COLUMN (7 cols): Gallery + Mobile Buying Card + Visible Story Sections -->
      <div class="space-y-5 lg:col-span-7 lg:space-y-8">
        <!-- Editorial Gallery Showcase -->
        <div class="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-start">
          <!-- Vertical Desktop / Horizontal Mobile Thumbnail Rail -->
          <div
            v-if="images.length > 1"
            class="no-scrollbar flex gap-2 overflow-x-auto pb-1 sm:w-20 sm:shrink-0 sm:flex-col sm:overflow-visible sm:pb-0 [scrollbar-width:none]"
          >
            <button
              v-for="(img, index) in images"
              :key="`${img}-${index}`"
              type="button"
              class="size-15 shrink-0 cursor-pointer overflow-hidden rounded-2xl border-2 bg-white transition sm:size-20"
              :class="
                activeImageIdx === index
                  ? 'border-primary shadow-sm ring-2 ring-primary/20'
                  : 'border-default opacity-65 hover:opacity-100'
              "
              @click="activeImageIdx = index"
            >
              <img
                :src="img"
                :alt="`${item?.name} thumbnail ${index + 1}`"
                class="size-full object-contain p-1"
              />
            </button>
          </div>

          <!-- Primary Framed Stage -->
          <div
            class="relative flex aspect-square max-h-96 flex-1 items-center justify-center overflow-hidden rounded-3xl border border-default bg-white shadow-xs sm:max-h-130"
          >
            <img
              :src="currentImage"
              :alt="`${item?.name} ${activeImageIdx + 1}`"
              class="size-full object-contain p-3 transition duration-300 sm:p-4"
            />

            <UBadge
              v-if="item"
              :color="itemCondition.color"
              variant="solid"
              size="sm"
              :icon="itemCondition.icon"
              :label="itemCondition.label"
              class="absolute top-3 left-3 rounded-full px-3 font-extrabold shadow-xs"
            />

            <span
              v-if="images.length > 1"
              class="absolute right-3 bottom-3 rounded-full bg-slate-950/75 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-xs"
            >
              {{ activeImageIdx + 1 }} / {{ images.length }}
            </span>

            <template v-if="images.length > 1">
              <UButton
                round
                size="md"
                color="neutral"
                variant="solid"
                icon="i-mdi-chevron-left"
                aria-label="Previous image"
                class="absolute top-1/2 left-2.5 min-h-10 min-w-10 -translate-y-1/2 justify-center bg-white/95 text-slate-800 shadow-md hover:bg-white"
                @click="prevImage"
              />
              <UButton
                round
                size="md"
                color="neutral"
                variant="solid"
                icon="i-mdi-chevron-right"
                aria-label="Next image"
                class="absolute top-1/2 right-2.5 min-h-10 min-w-10 -translate-y-1/2 justify-center bg-white/95 text-slate-800 shadow-md hover:bg-white"
                @click="nextImage"
              />
            </template>
          </div>
        </div>
        <!-- MOBILE FIRST-FOLD BUYING CARD (< lg): Title, Price, Variants & CTAs Right Under Photo -->
        <div class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-sm lg:hidden">
          <div class="flex items-start justify-between gap-2.5">
            <div class="min-w-0 space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span
                  v-if="item?.categories?.name"
                  class="text-[11px] font-extrabold tracking-wider text-primary uppercase"
                >
                  {{ item.categories.name }}
                </span>
                <span v-if="makerName" class="text-[11px] font-bold text-muted">
                  • {{ makerName }}
                </span>
              </div>

              <h1 class="text-xl leading-snug font-extrabold tracking-tight text-highlighted">
                {{ item?.name }}
              </h1>
            </div>

            <ClientOnly>
              <UButton
                v-if="item"
                round
                size="md"
                :color="inWishlist ? 'error' : 'neutral'"
                variant="soft"
                :icon="inWishlist ? 'i-mdi-heart' : 'i-mdi-heart-outline'"
                aria-label="Toggle wishlist"
                class="min-h-10 min-w-10 shrink-0 justify-center"
                @click="toggleWishlist(item.item_id)"
              />
            </ClientOnly>
          </div>

          <!-- Price & Rating Strip -->
          <div
            class="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-elevated/50 p-3"
          >
            <div>
              <div class="flex items-baseline gap-2">
                <span class="text-2xl font-extrabold text-primary">
                  {{ usePriceFormatter(discountedSelectedPrice) }}
                </span>
                <del v-if="hasDiscount" class="text-xs font-medium text-muted">
                  {{ usePriceFormatter(baseSelectedPrice) }}
                </del>
                <UBadge
                  v-if="hasDiscount"
                  color="error"
                  variant="solid"
                  size="xs"
                  class="rounded-full font-extrabold"
                >
                  -{{ Math.round(Number(item?.discount_percent)) }}%
                </UBadge>
              </div>
              <div class="text-[11px] font-semibold text-muted">
                {{ activeStock > 0 ? `${activeStock} in stock` : 'Out of stock' }}
              </div>
            </div>

            <a
              href="#section-reviews"
              class="inline-flex items-center gap-1 rounded-full border border-default bg-default px-3 py-1.5 text-xs font-bold"
            >
              <UIcon name="i-mdi-star" class="size-4 text-amber-500" />
              <span class="font-extrabold text-highlighted">
                {{ (item?.review_count ?? 0) > 0 ? Number(item?.rating ?? 0).toFixed(1) : 'New' }}
              </span>
              <span class="text-muted">({{ item?.review_count ?? 0 }})</span>
            </a>
          </div>

          <UAlert
            v-if="item && itemCondition.value !== 'new'"
            :color="itemCondition.color"
            variant="subtle"
            :icon="itemCondition.icon"
            :title="`Condition: ${itemCondition.label}`"
            :description="itemConditionNote || 'Pre-owned or refurbished item.'"
          />

          <ViewsVariantSelector
            v-if="parsedVariants.length > 0"
            v-model:color="selectedColor"
            v-model:size="selectedSize"
            :variants="parsedVariants"
          />

          <!-- Mobile Inline Quantity + Buy Buttons -->
          <ClientOnly>
            <div class="flex items-center gap-2 pt-1">
              <div
                class="inline-flex h-12 shrink-0 items-center rounded-full border border-default bg-elevated/60 p-0.5"
              >
                <UButton
                  icon="i-mdi-minus"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  class="min-h-10 min-w-10 justify-center rounded-full"
                  @click="handleStepperMinus"
                />
                <span class="min-w-7 text-center text-sm font-extrabold text-highlighted">
                  {{ displayedQty }}
                </span>
                <UButton
                  icon="i-mdi-plus"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  class="min-h-10 min-w-10 justify-center rounded-full"
                  @click="handleStepperPlus"
                />
              </div>

              <UButton
                block
                size="lg"
                color="primary"
                variant="solid"
                :icon="isCurrentVariantInCart ? 'i-mdi-cart-check' : 'i-mdi-cart-plus'"
                :label="isCurrentVariantInCart ? 'In Bag' : 'Add to Bag'"
                :disabled="!canAddToCart"
                class="min-h-12 flex-1 rounded-full font-extrabold"
                @click="handleAddToCart"
              />

              <UButton
                size="lg"
                color="accent"
                variant="outline"
                icon="i-mdi-lightning-bolt"
                label="Buy"
                :disabled="!canAddToCart"
                class="min-h-12 shrink-0 rounded-full px-4 font-extrabold"
                @click="handleOrderNow"
              />
            </div>

            <template #fallback>
              <div class="flex items-center gap-2 pt-1">
                <USkeleton class="h-12 w-28 rounded-full" />
                <USkeleton class="h-12 flex-1 rounded-full" />
                <USkeleton class="h-12 w-20 rounded-full" />
              </div>
            </template>
          </ClientOnly>
        </div>
        <!-- ALL-VISIBLE PRODUCT DETAILS: Description, Specifications & Reviews -->
        <div class="space-y-4">
          <!-- Quick Jump Pills so Users Instantly Spot Specs & Reviews -->
          <div
            class="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]"
          >
            <a
              href="#section-description"
              class="shrink-0 rounded-full border border-default bg-default px-4 py-2 text-xs font-extrabold text-highlighted shadow-2xs hover:border-primary"
            >
              Description
            </a>
            <a
              v-if="parsedSpecifications.length > 0"
              href="#section-specs"
              class="shrink-0 rounded-full border border-default bg-default px-4 py-2 text-xs font-extrabold text-highlighted shadow-2xs hover:border-primary"
            >
              Specifications ({{ parsedSpecifications.length }})
            </a>
            <a
              href="#section-reviews"
              class="shrink-0 rounded-full border border-default bg-default px-4 py-2 text-xs font-extrabold text-highlighted shadow-2xs hover:border-primary"
            >
              Reviews ({{ item?.review_count ?? 0 }})
            </a>
          </div>

          <!-- Section 1: Description & Buyer Protection -->
          <section
            id="section-description"
            class="scroll-mt-20 space-y-4 rounded-3xl border border-default bg-default p-5 shadow-2xs sm:p-7"
          >
            <h2 class="flex items-center gap-2 text-base font-extrabold text-highlighted">
              <UIcon name="i-mdi-text-box-outline" class="size-5 text-primary" />
              <span>Product Description</span>
            </h2>

            <div
              v-if="item?.description"
              class="prose prose-sm max-w-none leading-relaxed text-default dark:prose-invert"
              v-html="sanitizeRichTextHtml(item.description)"
            />
            <div
              v-else-if="item?.overview"
              class="prose prose-sm max-w-none leading-relaxed text-default dark:prose-invert"
              v-html="sanitizeRichTextHtml(item.overview)"
            />
            <p v-else class="text-sm text-muted">
              No detailed product description provided by the seller.
            </p>

            <!-- Delivery & Escrow Policy Strip -->
            <div
              class="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-default bg-elevated/40 p-4 text-xs sm:grid-cols-2"
            >
              <div class="flex items-start gap-2.5">
                <UIcon
                  name="i-mdi-shield-lock-outline"
                  class="mt-0.5 size-5 shrink-0 text-primary"
                />
                <div>
                  <div class="font-extrabold text-highlighted">6-Digit PIN Delivery Escrow</div>
                  <p class="mt-0.5 text-muted">
                    Your payment stays protected until you confirm receipt with your private PIN.
                  </p>
                </div>
              </div>
              <div class="flex items-start gap-2.5">
                <UIcon name="i-mdi-keyboard-return" class="mt-0.5 size-5 shrink-0 text-secondary" />
                <div>
                  <div class="font-extrabold text-highlighted">7-Day Buyer Protection</div>
                  <p class="mt-0.5 text-muted">
                    Eligible for return or dispute resolution if the item differs from its listing.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <!-- Section 2: Technical Specifications -->
          <section
            v-if="parsedSpecifications.length > 0"
            id="section-specs"
            class="scroll-mt-20 space-y-3 rounded-3xl border border-default bg-default p-5 shadow-2xs sm:p-7"
          >
            <h2 class="flex items-center gap-2 text-base font-extrabold text-highlighted">
              <UIcon name="i-mdi-tune-variant" class="size-5 text-primary" />
              <span>Specifications ({{ parsedSpecifications.length }})</span>
            </h2>

            <div class="overflow-hidden rounded-2xl border border-default">
              <table class="w-full divide-y divide-default text-left text-sm">
                <tbody class="divide-y divide-default">
                  <tr v-for="(spec, s) in parsedSpecifications" :key="`${spec.name}-${s}`">
                    <th class="w-2/5 bg-muted/40 px-4 py-3 font-bold text-highlighted">
                      {{ spec.name }}
                    </th>
                    <td class="px-4 py-3 text-muted">
                      {{ spec.value }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <!-- Section 3: Customer Reviews -->
          <section
            v-if="item?.item_id"
            id="section-reviews"
            class="scroll-mt-20 space-y-3 rounded-3xl border border-default bg-default p-5 shadow-2xs sm:p-7"
          >
            <h2 class="flex items-center gap-2 text-base font-extrabold text-highlighted">
              <UIcon name="i-mdi-star-outline" class="size-5 text-amber-500" />
              <span>Customer Reviews ({{ item?.review_count ?? 0 }})</span>
            </h2>

            <ViewsItemReviewsSection :item-id="item.item_id" />
          </section>
        </div>
      </div>
      <!-- RIGHT COLUMN (5 cols): Desktop Sticky Conversion Capsule + Shared Seller & Share Cards -->
      <div class="space-y-4 lg:sticky lg:top-22 lg:col-span-5">
        <!-- Desktop Conversion Card (Hidden on Mobile since Mobile Buying Card is Above) -->
        <div
          class="hidden space-y-5 rounded-3xl border border-default bg-default p-5 shadow-md sm:p-7 lg:block"
        >
          <!-- Category, Title & Wishlist Heart -->
          <div class="space-y-2">
            <div class="flex items-start justify-between gap-3">
              <div class="space-y-1">
                <p
                  v-if="item?.categories?.name"
                  class="text-xs font-extrabold tracking-widest text-primary uppercase"
                >
                  {{ item.categories.name }}
                </p>

                <h1 class="text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl">
                  {{ item?.name }}
                </h1>
              </div>

              <ClientOnly>
                <UButton
                  v-if="item"
                  round
                  size="lg"
                  :color="inWishlist ? 'error' : 'neutral'"
                  variant="soft"
                  :icon="inWishlist ? 'i-mdi-heart' : 'i-mdi-heart-outline'"
                  aria-label="Toggle wishlist"
                  class="min-h-11 min-w-11 shrink-0 justify-center"
                  @click="toggleWishlist(item.item_id)"
                />
              </ClientOnly>
            </div>

            <!-- Brand & Star Rating Row -->
            <div class="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
              <div v-if="makerName" class="text-muted">
                Brand: <strong class="text-highlighted">{{ makerName }}</strong>
              </div>

              <a
                v-if="(item?.review_count ?? 0) > 0"
                href="#section-reviews"
                class="inline-flex items-center gap-1 hover:underline"
              >
                <UIcon
                  v-for="star in 5"
                  :key="star"
                  name="i-mdi-star"
                  class="size-4"
                  :class="
                    star <= Math.round(Number(item?.rating ?? 0)) ? 'text-amber-500' : 'text-dimmed'
                  "
                />
                <span class="ml-1 font-extrabold text-highlighted">
                  {{ Number(item?.rating ?? 0).toFixed(1) }}
                </span>
                <span class="text-muted">({{ item?.review_count }})</span>
              </a>
              <UBadge
                v-else
                color="primary"
                variant="subtle"
                size="xs"
                label="New Arrival"
                class="rounded-full font-bold"
              />
            </div>
          </div>

          <!-- Highlighted Price Box -->
          <div class="rounded-2xl border border-default bg-elevated/40 p-4">
            <div class="flex flex-wrap items-baseline gap-2.5">
              <span class="text-3xl font-extrabold text-primary sm:text-4xl">
                {{ usePriceFormatter(discountedSelectedPrice) }}
              </span>
              <del v-if="hasDiscount" class="text-base font-medium text-muted">
                {{ usePriceFormatter(baseSelectedPrice) }}
              </del>
              <UBadge
                v-if="hasDiscount"
                color="error"
                variant="solid"
                size="sm"
                class="rounded-full font-extrabold"
              >
                -{{ Math.round(Number(item?.discount_percent)) }}% OFF
              </UBadge>
            </div>
            <div class="mt-1 text-xs font-semibold text-muted">
              {{
                activeStock > 0 ? `${activeStock} unit(s) ready to ship` : 'Currently out of stock'
              }}
            </div>
          </div>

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

          <!-- Color & Size Variant Selector -->
          <ViewsVariantSelector
            v-if="parsedVariants.length > 0"
            v-model:color="selectedColor"
            v-model:size="selectedSize"
            :variants="parsedVariants"
          />

          <!-- Short Overview -->
          <div
            v-if="item?.overview"
            class="prose prose-sm max-w-none text-muted dark:prose-invert"
            v-html="sanitizeRichTextHtml(item.overview)"
          />

          <!-- Quantity & Primary CTAs -->
          <ClientOnly>
            <div class="space-y-3 border-t border-default pt-4">
              <div class="flex items-center justify-between">
                <span class="text-sm font-extrabold text-highlighted">Quantity</span>
                <div
                  class="inline-flex items-center rounded-full border border-default bg-elevated/50 p-0.5"
                >
                  <UButton
                    icon="i-mdi-minus"
                    color="neutral"
                    variant="ghost"
                    size="md"
                    class="min-h-10 min-w-10 justify-center rounded-full"
                    @click="handleStepperMinus"
                  />
                  <span class="min-w-10 text-center text-sm font-extrabold text-highlighted">
                    {{ displayedQty }}
                  </span>
                  <UButton
                    icon="i-mdi-plus"
                    color="neutral"
                    variant="ghost"
                    size="md"
                    class="min-h-10 min-w-10 justify-center rounded-full"
                    @click="handleStepperPlus"
                  />
                </div>
              </div>

              <div ref="buyButtonsRef" class="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                <UButton
                  block
                  size="xl"
                  color="primary"
                  variant="solid"
                  :icon="isCurrentVariantInCart ? 'i-mdi-cart-check' : 'i-mdi-cart-plus'"
                  :label="isCurrentVariantInCart ? 'View in Bag' : 'Add to Bag'"
                  :disabled="!canAddToCart"
                  class="min-h-12 rounded-full font-extrabold shadow-sm"
                  @click="handleAddToCart"
                />

                <UButton
                  block
                  size="xl"
                  color="accent"
                  variant="outline"
                  icon="i-mdi-lightning-bolt"
                  :label="canAddToCart ? 'Buy Now' : 'Out of Stock'"
                  :disabled="!canAddToCart"
                  class="min-h-12 rounded-full font-extrabold"
                  @click="handleOrderNow"
                />
              </div>
            </div>

            <template #fallback>
              <div class="space-y-3 border-t border-default pt-4">
                <USkeleton class="h-10 rounded-full" />
                <div class="grid grid-cols-2 gap-2.5">
                  <USkeleton class="h-12 rounded-full" />
                  <USkeleton class="h-12 rounded-full" />
                </div>
              </div>
            </template>
          </ClientOnly>
        </div>
        <!-- Compact Seller Storefront Card (Visible on Both Mobile & Desktop) -->
        <div
          v-if="item?.sellers"
          class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-2xs sm:p-5"
        >
          <div class="flex items-center justify-between gap-3">
            <NuxtLink
              :to="`/stores/${item.sellers.slug}`"
              class="flex min-w-0 flex-1 items-center gap-3 hover:opacity-90"
            >
              <img
                :src="item.sellers.logo_url || '/icons/logo-light1.png'"
                :alt="item.sellers.business_name"
                class="size-12 shrink-0 rounded-2xl border border-default object-cover"
              />

              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1">
                  <span class="truncate text-sm font-extrabold text-highlighted">
                    {{ item.sellers.business_name }}
                  </span>
                  <UIcon
                    v-if="item.sellers.is_verified"
                    name="i-mdi-check-decagram"
                    class="size-4 shrink-0 text-primary"
                  />
                </div>
                <div class="truncate text-xs text-muted">
                  {{ item.sellers.state || 'Nigeria' }}
                  <template v-if="item.sellers.last_sign_in">
                    • Active {{ formatLastActive(item.sellers.last_sign_in) }}
                  </template>
                </div>
              </div>
            </NuxtLink>

            <UButton
              size="md"
              color="primary"
              variant="soft"
              label="Store"
              trailing-icon="i-mdi-arrow-right"
              :to="`/stores/${item.sellers.slug}`"
              class="min-h-10 shrink-0 rounded-full px-4 font-bold"
            />
          </div>

          <UButton
            block
            size="md"
            color="neutral"
            variant="outline"
            icon="i-mdi-headset"
            label="Ask Trove Concierge About This Item"
            :to="{
              path: '/users/messages',
              query: {
                item: item.item_id,
                seller: item.sellers.id,
                subject: item.name,
                q: `Hi Trove Concierge, I'd like to confirm availability/details for '${item.name}' from ${item.sellers.business_name}.`
              }
            }"
            class="min-h-10 rounded-full font-bold"
          />
        </div>

        <!-- Share Bar -->
        <ViewsShareBar
          v-if="item"
          :title="item.name"
          :path="`/${item.slug}`"
          :share-text="`Check out ${item.name} (${usePriceFormatter(discountedSelectedPrice)}) on Trove:`"
        />
      </div>
    </div>

    <!-- Sponsored Picks & Recently Viewed -->
    <div class="space-y-6 pt-2">
      <ViewsSponsoredStrip
        v-if="item?.item_id"
        title="Sponsored Picks You May Like"
        :exclude-item-ids="[item.item_id]"
      />
      <ViewsViewedItem :current-item-id="item?.item_id" />
    </div>

    <!-- Sticky Mobile Bottom Buy Bar -->
    <ClientOnly>
      <div
        v-if="!showBuyButtons"
        class="fixed inset-x-0 bottom-17 z-30 border-t border-default bg-default/95 px-3 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] shadow-lg backdrop-blur-md md:bottom-0 lg:hidden"
      >
        <div class="mx-auto flex max-w-2xl items-center gap-2">
          <!-- Quantity Stepper -->
          <div
            class="inline-flex h-12 shrink-0 items-center rounded-full border border-default bg-elevated/60 p-0.5"
          >
            <UButton
              icon="i-mdi-minus"
              color="neutral"
              variant="ghost"
              size="sm"
              aria-label="Decrease quantity"
              class="min-h-10 min-w-10 justify-center rounded-full"
              @click="handleStepperMinus"
            />
            <span class="min-w-7 text-center text-sm font-extrabold text-highlighted">
              {{ displayedQty }}
            </span>
            <UButton
              icon="i-mdi-plus"
              color="neutral"
              variant="ghost"
              size="sm"
              aria-label="Increase quantity"
              class="min-h-10 min-w-10 justify-center rounded-full"
              @click="handleStepperPlus"
            />
          </div>

          <!-- Action Buttons -->
          <div class="grid min-w-0 flex-1 grid-cols-2 gap-2">
            <UButton
              block
              size="md"
              color="primary"
              variant="solid"
              :icon="isCurrentVariantInCart ? 'i-mdi-cart-check' : 'i-mdi-cart-plus'"
              :label="isCurrentVariantInCart ? 'In Bag' : 'Add to Bag'"
              :disabled="!canAddToCart"
              class="min-h-12 rounded-full px-3 font-extrabold"
              @click="handleAddToCart"
            />
            <UButton
              block
              size="md"
              color="accent"
              variant="outline"
              icon="i-mdi-lightning-bolt"
              :label="canAddToCart ? 'Buy Now' : 'Sold Out'"
              :disabled="!canAddToCart"
              class="min-h-12 rounded-full px-3 font-extrabold"
              @click="handleOrderNow"
            />
          </div>
        </div>
      </div>
    </ClientOnly>
  </div>
</template>
