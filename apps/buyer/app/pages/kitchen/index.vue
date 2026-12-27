<script setup lang="ts">
definePageMeta({ layout: false })

interface KitchenSellerInfo {
  id: string
  business_name: string
  slug: string
  logo_url: string | null
  banner_url?: string | null
  is_verified: boolean
  state: string | null
  city: string | null
  kitchen_is_open: boolean
  max_delivery_km?: number | null
  packaging_options: PackagingOption[] | null
}

interface KitchenDishWithSeller {
  id: string
  seller_id: string
  name: string
  slug: string
  description: string | null
  category: string
  order_type: string
  price: number
  discount_percent: number
  prep_minutes: number
  preorder_notice_hours: number
  min_order_qty: number
  requires_packaging: boolean
  modifier_groups: ModifierGroup[] | null
  images: string[] | null
  is_available: boolean
  sellers: KitchenSellerInfo | null
}

const mobileDrawerOpen = ref(false)

const route = useRoute()
const client = useSupabaseClient<Database>()
const toast = useToast()
const config = useRuntimeConfig()
const sellerUrl = computed(() => String(config.public.sellerUrl || '').replace(/\/$/, ''))
const { cartLength } = storeToRefs(useUserCart())
const { profile } = useUserProfile()

const formatPrice = (price: number) => usePriceFormatter(price)

const { kitchenBag, bagItemCount, bagTotalAmount, removeBagItem, clearBag } = useKitchenBag()
const { fetchActiveSponsoredAds, trackAdClick } = useSponsoredAds()
const { data: ngStates } = await useGetNgState()

const selectedState = ref('')
const selectedCity = ref('')
const selectedKitchenId = ref<string>('all')
const searchQuery = ref(String(route.query.q ?? ''))
const activeOrderType = ref<'all' | 'instant' | 'preorder'>('all')
const activeCategory = ref<string>('all')
const bagDrawerOpen = ref(false)

const navigation = [
  { label: 'Shop Retail', to: '/retail', icon: 'i-mdi-shopping-outline' },
  { label: 'Trove Kitchen', to: '/kitchen', icon: 'i-mdi-silverware-fork-knife' },
  { label: 'Rentals', to: '/rentals', icon: 'i-mdi-car-key' },
  { label: 'Job Board', to: '/jobs', icon: 'i-mdi-briefcase-outline' },
  { label: 'Verified Stores', to: '/stores', icon: 'i-mdi-storefront-outline' }
]

onMounted(() => {
  if (!selectedState.value && profile.value?.state) {
    selectedState.value = String(profile.value.state)
  }
  if (!selectedCity.value && profile.value?.city) {
    selectedCity.value = String(profile.value.city)
  }
})

const { data: ngLocations, status: locationsStatus } = await useGetNgLocations(selectedState)

watch(selectedState, (next, prev) => {
  if (prev && next !== prev) {
    selectedCity.value = ''
    selectedKitchenId.value = 'all'
  }
})

const stateItems = computed(() => (ngStates.value ?? []).map((s: { state: string }) => s.state))

const [{ data: dishes, status }, { data: sponsoredAds }] = await Promise.all([
  useAsyncData(
    () => `kitchen-dishes-${selectedState.value || 'all'}-${selectedCity.value || 'all'}`,
    async () => {
      const { data, error } = await client
        .from('kitchen_menu_items')
        .select(
          `
          *,
          sellers (
            id,
            business_name,
            slug,
            logo_url,
            banner_url,
            is_verified,
            state,
            city,
            kitchen_is_open,
            max_delivery_km,
            packaging_options
          )
        `
        )
        .eq('published', true)
        .order('created_at', { ascending: false })
        .limit(80)

      if (error) {
        toast.add({ title: error.message, color: 'error', icon: 'i-mdi-alert-circle-outline' })
        return [] as KitchenDishWithSeller[]
      }

      return ((data as unknown as KitchenDishWithSeller[] | null) ?? []).filter(
        d => d.sellers !== null
      )
    },
    { default: () => [], watch: [selectedState, selectedCity] }
  ),
  useAsyncData('kitchen-sponsored-ads', () => fetchActiveSponsoredAds(), {
    default: () => ({ sponsoredItems: [], sponsoredRentals: [], sponsoredDishes: [] })
  })
])
const norm = (val: string | null | undefined) =>
  String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

const featuredKitchens = computed(() => {
  const st = norm(selectedState.value)
  const ct = norm(selectedCity.value)
  const map = new Map<string, KitchenSellerInfo & { dishCount: number }>()

  for (const d of dishes.value) {
    const s = d.sellers
    if (s && (!st || norm(s.state) === st) && (!ct || norm(s.city) === ct)) {
      const existing = map.get(s.id)
      if (existing) {
        existing.dishCount += 1
      } else {
        map.set(s.id, { ...s, dishCount: 1 })
      }
    }
  }

  return [...map.values()]
})

const filteredSponsoredDishes = computed(() => {
  const st = norm(selectedState.value)
  const ct = norm(selectedCity.value)
  return (sponsoredAds.value?.sponsoredDishes ?? []).filter(entry => {
    if (st && norm(entry.dish.sellers?.state) !== st) {
      return false
    }
    if (ct && norm(entry.dish.sellers?.city) !== ct) {
      return false
    }
    if (selectedKitchenId.value !== 'all' && entry.dish.seller_id !== selectedKitchenId.value) {
      return false
    }
    return true
  })
})

const filteredDishes = computed(() => {
  const term = searchQuery.value.trim().toLowerCase()
  const st = norm(selectedState.value)
  const ct = norm(selectedCity.value)

  return dishes.value.filter(dish => {
    if (st && norm(dish.sellers?.state) !== st) {
      return false
    }
    if (ct && norm(dish.sellers?.city) !== ct) {
      return false
    }
    if (selectedKitchenId.value !== 'all' && dish.seller_id !== selectedKitchenId.value) {
      return false
    }
    if (activeOrderType.value !== 'all' && dish.order_type !== activeOrderType.value) {
      return false
    }
    if (activeCategory.value !== 'all' && dish.category !== activeCategory.value) {
      return false
    }
    if (!term) {
      return true
    }
    const kitchenName = (dish.sellers?.business_name ?? '').toLowerCase()
    return (
      dish.name.toLowerCase().includes(term) ||
      (dish.description ?? '').toLowerCase().includes(term) ||
      kitchenName.includes(term)
    )
  })
})

function effectiveBasePrice(dish: KitchenDishWithSeller): number {
  const base = Number(dish.price ?? 0)
  const disc = Number(dish.discount_percent ?? 0)
  if (disc > 0 && disc < 100) {
    return Math.round(base * (1 - disc / 100))
  }
  return base
}

const customizerOpen = ref(false)
const activeDish = ref<KitchenDishWithSeller | null>(null)
const customQty = ref(1)
const selectedChoiceQtys = ref<Record<string, Record<string, number>>>({})
const selectedPackId = ref<string>('')
const specialNotes = ref('')

const activeDishPackagingOptions = computed<PackagingOption[]>(() => {
  const raw = activeDish.value?.sellers?.packaging_options
  if (Array.isArray(raw) && raw.length > 0) {
    return raw
  }
  return [{ id: 'std-pack', name: 'Standard Takeaway Pack', price: 200 }]
})

const selectedPackagingObj = computed<PackagingOption | null>(() => {
  if (!activeDish.value?.requires_packaging) {
    return null
  }
  return (
    activeDishPackagingOptions.value.find(p => p.id === selectedPackId.value) ??
    activeDishPackagingOptions.value[0] ??
    null
  )
})

const customizerUnitTotal = computed(() => {
  if (!activeDish.value) {
    return 0
  }
  let sum = effectiveBasePrice(activeDish.value)
  const groups = Array.isArray(activeDish.value.modifier_groups)
    ? activeDish.value.modifier_groups
    : []

  for (const grp of groups) {
    const qtyMap = selectedChoiceQtys.value[grp.id] ?? {}
    for (const ch of grp.choices) {
      const qty = qtyMap[ch.id] ?? 0
      if (qty > 0) {
        sum += Number(ch.price ?? 0) * qty
      }
    }
  }
  return sum
})

const customizerGrandTotal = computed(() => {
  const packFee = selectedPackagingObj.value
    ? Number(selectedPackagingObj.value.price ?? 0) * customQty.value
    : 0
  return customizerUnitTotal.value * customQty.value + packFee
})

function getChoiceQty(groupId: string, choiceId: string): number {
  return selectedChoiceQtys.value[groupId]?.[choiceId] ?? 0
}

function getGroupTotalSelected(groupId: string): number {
  const map = selectedChoiceQtys.value[groupId] ?? {}
  return Object.values(map).reduce((sum, q) => sum + q, 0)
}

function openCustomizer(dish: KitchenDishWithSeller) {
  if (!dish.is_available || !dish.sellers?.kitchen_is_open) {
    toast.add({
      title: 'This kitchen or dish is currently paused',
      color: 'warning',
      icon: 'i-mdi-clock-alert-outline'
    })
    return
  }

  activeDish.value = dish
  customQty.value = Math.max(1, Number(dish.min_order_qty ?? 1))
  specialNotes.value = ''
  selectedChoiceQtys.value = {}

  const groups = Array.isArray(dish.modifier_groups) ? dish.modifier_groups : []
  for (const grp of groups) {
    const [firstChoice] = grp.choices
    selectedChoiceQtys.value[grp.id] = grp.required && firstChoice ? { [firstChoice.id]: 1 } : {}
  }

  const packs = activeDishPackagingOptions.value
  selectedPackId.value = packs[0]?.id ?? ''
  customizerOpen.value = true
}

function handleSponsoredDishClick(entry: (typeof filteredSponsoredDishes.value)[number]) {
  trackAdClick(entry.adId)
  openCustomizer(entry.dish)
}

function incrementChoice(grp: ModifierGroup, choice: ModifierChoice) {
  const groupMap = { ...selectedChoiceQtys.value[grp.id] }
  const currentGroupTotal = getGroupTotalSelected(grp.id)

  if (grp.maxSelect === 1) {
    selectedChoiceQtys.value[grp.id] = { [choice.id]: 1 }
    return
  }

  if (grp.maxSelect > 1 && currentGroupTotal >= grp.maxSelect) {
    toast.add({
      title: `Maximum ${grp.maxSelect} total portion(s) allowed for ${grp.title}`,
      color: 'warning'
    })
    return
  }

  groupMap[choice.id] = (groupMap[choice.id] ?? 0) + 1
  selectedChoiceQtys.value[grp.id] = groupMap
}

function decrementChoice(grp: ModifierGroup, choice: ModifierChoice) {
  const groupMap = { ...(selectedChoiceQtys.value[grp.id] ?? {}) }
  const currentQty = groupMap[choice.id] ?? 0
  if (currentQty <= 0) {
    return
  }

  const currentGroupTotal = getGroupTotalSelected(grp.id)
  if (grp.required && currentGroupTotal <= 1) {
    return
  }

  if (currentQty === 1) {
    delete groupMap[choice.id]
  } else {
    groupMap[choice.id] = currentQty - 1
  }
  selectedChoiceQtys.value[grp.id] = groupMap
}

function handleAddToKitchenBag() {
  const dish = activeDish.value
  if (!dish || !dish.sellers) {
    return
  }

  const groups = Array.isArray(dish.modifier_groups) ? dish.modifier_groups : []
  for (const grp of groups) {
    if (grp.required && getGroupTotalSelected(grp.id) === 0) {
      toast.add({
        title: `Please select at least 1 option for "${grp.title}"`,
        color: 'warning',
        icon: 'i-mdi-alert-circle-outline'
      })
      return
    }
  }

  const existingKitchenId = kitchenBag.value[0]?.sellerId
  if (existingKitchenId && existingKitchenId !== dish.seller_id) {
    kitchenBag.value = []
    toast.add({
      title: `Started a fresh bag for ${dish.sellers.business_name} (1 kitchen per order)`,
      color: 'info',
      icon: 'i-mdi-silverware-fork-knife'
    })
  }

  const flatModifiers: {
    groupId: string
    groupTitle: string
    choiceId: string
    name: string
    unitPrice: number
    quantity: number
  }[] = []

  for (const grp of groups) {
    const qtyMap = selectedChoiceQtys.value[grp.id] ?? {}
    for (const ch of grp.choices) {
      const qty = qtyMap[ch.id] ?? 0
      if (qty > 0) {
        flatModifiers.push({
          groupId: grp.id,
          groupTitle: grp.title,
          choiceId: ch.id,
          name: ch.name,
          unitPrice: Number(ch.price ?? 0),
          quantity: qty
        })
      }
    }
  }

  const packObj = selectedPackagingObj.value
  const packagingFee = packObj ? Number(packObj.price ?? 0) * customQty.value : 0

  kitchenBag.value.push({
    bagKey: `${dish.id}-${Date.now().toString(36)}`,
    dishId: dish.id,
    sellerId: dish.seller_id,
    kitchenName: dish.sellers.business_name,
    kitchenState: dish.sellers.state,
    kitchenCity: dish.sellers.city,
    name: dish.name,
    image: dish.images?.[0] || '/store/bg-1.jpg',
    orderType: dish.order_type === 'preorder' ? 'preorder' : 'instant',
    quantity: customQty.value,
    unitPrice: customizerUnitTotal.value,
    selectedModifiers: flatModifiers,
    selectedPackaging: packObj,
    packagingFee,
    specialInstructions: specialNotes.value.trim()
  })

  customizerOpen.value = false
  toast.add({
    title: `${dish.name} added to your Kitchen Bag!`,
    color: 'success',
    icon: 'i-mdi-check-circle-outline'
  })
}

useHead({
  title: 'Trove Kitchen — Hot Meals & Event Catering Delivered Fast',
  meta: [
    {
      name: 'description',
      content:
        'Order freshly cooked meals, swallows, grills, and catering platters delivered by Trove Riders.'
    }
  ]
})
</script>
<template>
  <UApp>
    <div class="min-h-dvh bg-default pb-24 text-default md:pb-0">
      <div
        class="flex h-8 items-center justify-center gap-2 bg-amber-950 px-3 text-center text-[11px] font-medium text-amber-100"
      >
        <span>Hot meals & event platters • Road-distance Trove Rider dispatch</span>
        <span class="hidden text-amber-400 sm:inline">•</span>
        <a
          :href="sellerUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="hidden font-bold text-amber-400 hover:underline sm:inline"
        >
          List Your Kitchen →
        </a>
      </div>

      <header class="sticky top-0 z-40 border-b border-default bg-default/95 backdrop-blur-md">
        <div class="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div class="flex items-center gap-3">
            <NuxtLink to="/" class="inline-flex shrink-0 items-center">
              <img src="/icons/light-logo.png" alt="Trove" class="h-9 w-auto dark:hidden" />
              <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-9 w-auto dark:block" />
            </NuxtLink>

            <nav class="hidden items-center gap-1 rounded-full bg-muted p-1 lg:flex">
              <NuxtLink
                to="/retail"
                class="rounded-full px-3.5 py-1.5 text-xs font-semibold text-muted transition hover:text-primary"
              >
                Retail
              </NuxtLink>
              <NuxtLink
                to="/kitchen"
                class="rounded-full bg-warning px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs"
              >
                Kitchen
              </NuxtLink>
              <NuxtLink
                to="/rentals"
                class="rounded-full px-3.5 py-1.5 text-xs font-semibold text-muted transition hover:text-primary"
              >
                Rentals
              </NuxtLink>
              <NuxtLink
                to="/jobs"
                class="rounded-full px-3.5 py-1.5 text-xs font-semibold text-muted transition hover:text-primary"
              >
                Jobs
              </NuxtLink>
            </nav>
          </div>

          <div class="hidden max-w-md flex-1 md:block">
            <UInput
              v-model="searchQuery"
              icon="i-mdi-magnify"
              size="lg"
              placeholder="Craving jollof, amala, suya, or a kitchen?"
              class="w-full"
            />
          </div>

          <div class="flex items-center gap-2">
            <UButton
              size="md"
              color="warning"
              variant="solid"
              icon="i-mdi-shopping-outline"
              class="min-h-10 rounded-full px-4 font-bold"
              @click="bagDrawerOpen = true"
            >
              <span class="hidden md:inline">Meal Bag</span>
              <UBadge
                v-if="bagItemCount > 0"
                color="neutral"
                variant="solid"
                size="xs"
                class="ml-1 font-extrabold"
              >
                {{ bagItemCount }}
              </UBadge>
            </UButton>

            <UButton
              v-if="cartLength"
              size="md"
              color="neutral"
              variant="outline"
              icon="i-mdi-cart-outline"
              to="/cart"
              class="hidden min-h-10 rounded-full md:inline-flex"
            >
              <UBadge color="primary" size="xs">{{ cartLength }}</UBadge>
            </UButton>

            <DarkModeSwitch color="neutral" variant="ghost" size="md" />
            <BuyerAccountMenu />
            <UButton
              size="md"
              color="neutral"
              variant="outline"
              icon="i-mdi-menu"
              aria-label="Open menu"
              class="min-h-10 rounded-xl lg:hidden"
              @click="mobileDrawerOpen = true"
            />
          </div>
        </div>
        <!-- Mobile Navigation Slideover -->
        <USlideover v-model:open="mobileDrawerOpen" title="Explore Trove" side="right">
          <template #body>
            <div class="flex h-full flex-col justify-between gap-6">
              <nav class="flex flex-col gap-2">
                <NuxtLink
                  v-for="item in navigation"
                  :key="item.to"
                  :to="item.to"
                  class="flex min-h-12 items-center gap-3.5 rounded-2xl border border-default bg-elevated/40 px-4 py-3 text-base font-bold text-highlighted transition active:scale-[0.99]"
                  @click="mobileDrawerOpen = false"
                >
                  <UIcon :name="item.icon" class="size-6 text-warning" />
                  <span>{{ item.label }}</span>
                </NuxtLink>

                <NuxtLink
                  v-if="cartLength > 0"
                  to="/cart"
                  class="flex min-h-12 items-center justify-between rounded-2xl border border-default bg-elevated/40 px-4 py-3 text-base font-bold text-highlighted transition"
                  @click="mobileDrawerOpen = false"
                >
                  <div class="flex items-center gap-3.5">
                    <UIcon name="i-mdi-cart-outline" class="size-6 text-primary" />
                    <span>Retail Cart</span>
                  </div>
                  <UBadge color="primary" size="sm" :label="String(cartLength)" />
                </NuxtLink>
              </nav>

              <div class="flex flex-col gap-3 border-t border-default pt-4">
                <UButton
                  block
                  size="lg"
                  color="warning"
                  variant="outline"
                  icon="i-mdi-pot-steam-outline"
                  label="My Kitchen Orders"
                  to="/users/orders/kitchen-orders"
                  class="rounded-full font-bold"
                  @click="mobileDrawerOpen = false"
                />
                <UButton
                  block
                  size="lg"
                  color="primary"
                  variant="solid"
                  icon="i-mdi-storefront-outline"
                  label="List Your Kitchen on Trove"
                  :href="`${sellerUrl}/login?tab=signup`"
                  class="rounded-full font-bold"
                />
              </div>
            </div>
          </template>
        </USlideover>
      </header>

      <section
        class="border-b border-default bg-linear-to-br from-amber-500/12 via-orange-500/8 to-default px-4 py-7 sm:px-6 sm:py-10"
      >
        <div class="mx-auto max-w-7xl space-y-5">
          <div class="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
            <div class="space-y-2.5 lg:col-span-6">
              <div class="flex flex-wrap items-center gap-2">
                <UBadge
                  color="warning"
                  variant="solid"
                  size="md"
                  icon="i-mdi-fire"
                  label="TROVE KITCHEN"
                  class="rounded-full px-3.5 font-extrabold"
                />
                <span class="text-xs font-semibold text-muted">
                  {{ featuredKitchens.length }} active kitchen(s) • {{ filteredDishes.length }}
                  dish(es)
                </span>
              </div>

              <h1
                class="font-display text-3xl font-extrabold tracking-tight text-highlighted sm:text-4xl lg:text-5xl"
              >
                Hot meals & catering, <span class="text-warning">straight to your door.</span>
              </h1>
              <p class="max-w-xl text-sm leading-relaxed text-muted">
                Customize your swallows, proteins, and takeaway packaging—with transparent road-km
                delivery by Trove Riders.
              </p>
            </div>

            <div
              class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-md sm:p-5 lg:col-span-6"
            >
              <UInput
                v-model="searchQuery"
                size="lg"
                icon="i-mdi-magnify"
                placeholder="Search dishes, swallows, grills, or kitchens..."
                class="w-full md:hidden"
              />

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <UFormField label="Delivery State">
                  <USelectMenu
                    v-model="selectedState"
                    :items="stateItems"
                    size="lg"
                    icon="i-mdi-map-outline"
                    placeholder="All States"
                    class="w-full"
                  />
                </UFormField>

                <UFormField label="Delivery City / LGA">
                  <USelectMenu
                    v-model="selectedCity"
                    :items="ngLocations.combined"
                    size="lg"
                    icon="i-mdi-map-marker-outline"
                    :placeholder="selectedState ? 'All Cities / LGAs' : 'Select state first'"
                    :disabled="!selectedState"
                    :loading="locationsStatus === 'pending'"
                    class="w-full"
                  />
                </UFormField>
              </div>
            </div>
          </div>
        </div>
      </section>
      <main class="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
        <!-- Featured Kitchens & Caterers Horizontal Rail -->
        <section v-if="featuredKitchens.length > 0" class="space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="text-base font-extrabold text-highlighted sm:text-lg">
              Kitchens & Caterers Near You
            </h2>
            <UButton
              v-if="selectedKitchenId !== 'all'"
              size="md"
              color="warning"
              variant="soft"
              icon="i-mdi-close"
              label="Show All Kitchens"
              class="rounded-full font-bold"
              @click="selectedKitchenId = 'all'"
            />
          </div>

          <div class="flex gap-3 overflow-x-auto pb-2">
            <button
              v-for="k in featuredKitchens"
              :key="k.id"
              type="button"
              class="flex min-w-64 shrink-0 items-center gap-3 rounded-2xl border p-3.5 text-left transition active:scale-[0.99] sm:min-w-72"
              :class="
                selectedKitchenId === k.id
                  ? 'border-warning bg-warning/10 shadow-sm'
                  : 'border-default bg-default hover:border-warning/50'
              "
              @click="selectedKitchenId = selectedKitchenId === k.id ? 'all' : k.id"
            >
              <img
                :src="k.logo_url || '/store/bg-1.jpg'"
                :alt="k.business_name"
                class="size-14 shrink-0 rounded-2xl border border-default object-cover"
              />
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1">
                  <span class="truncate text-sm font-extrabold text-highlighted">
                    {{ k.business_name }}
                  </span>
                  <UIcon
                    v-if="k.is_verified"
                    name="i-mdi-check-decagram"
                    class="size-4 shrink-0 text-warning"
                  />
                </div>
                <div class="truncate text-xs text-muted">
                  {{ [k.city, k.state].filter(Boolean).join(', ') || 'Local Kitchen' }}
                </div>
                <div class="mt-1 flex items-center gap-2 text-[11px] font-bold">
                  <span :class="k.kitchen_is_open ? 'text-success' : 'text-error'">
                    {{ k.kitchen_is_open ? '● Open Now' : '● Busy' }}
                  </span>
                  <span class="text-muted">• {{ k.dishCount }} dishes</span>
                </div>
              </div>
            </button>
          </div>
        </section>

        <!-- Large Touch-Friendly Mode & Category Chips -->
        <section class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap gap-2">
              <UButton
                size="md"
                :color="activeOrderType === 'all' ? 'warning' : 'neutral'"
                :variant="activeOrderType === 'all' ? 'solid' : 'outline'"
                label="All Menus"
                class="min-h-10 rounded-full px-4 font-bold"
                @click="activeOrderType = 'all'"
              />
              <UButton
                size="md"
                :color="activeOrderType === 'instant' ? 'warning' : 'neutral'"
                :variant="activeOrderType === 'instant' ? 'solid' : 'outline'"
                icon="i-mdi-lightning-bolt-outline"
                label="Instant Meals"
                class="min-h-10 rounded-full px-4 font-bold"
                @click="activeOrderType = 'instant'"
              />
              <UButton
                size="md"
                :color="activeOrderType === 'preorder' ? 'warning' : 'neutral'"
                :variant="activeOrderType === 'preorder' ? 'solid' : 'outline'"
                icon="i-mdi-calendar-clock-outline"
                label="Event Catering"
                class="min-h-10 rounded-full px-4 font-bold"
                @click="activeOrderType = 'preorder'"
              />
            </div>

            <UButton
              v-if="
                selectedState ||
                selectedCity ||
                selectedKitchenId !== 'all' ||
                activeCategory !== 'all' ||
                searchQuery
              "
              size="md"
              color="neutral"
              variant="ghost"
              icon="i-mdi-refresh"
              label="Reset Filters"
              class="min-h-10 rounded-full"
              @click="
                () => {
                  selectedState = ''
                  selectedCity = ''
                  selectedKitchenId = 'all'
                  activeOrderType = 'all'
                  activeCategory = 'all'
                  searchQuery = ''
                }
              "
            />
          </div>

          <div class="flex gap-2 overflow-x-auto pb-1">
            <UButton
              size="md"
              :color="activeCategory === 'all' ? 'primary' : 'neutral'"
              :variant="activeCategory === 'all' ? 'soft' : 'outline'"
              label="All Categories"
              class="min-h-10 shrink-0 rounded-full px-4 font-bold"
              @click="activeCategory = 'all'"
            />
            <UButton
              v-for="cat in KITCHEN_CATEGORIES"
              :key="cat.value"
              size="md"
              :color="activeCategory === cat.value ? 'primary' : 'neutral'"
              :variant="activeCategory === cat.value ? 'soft' : 'outline'"
              :icon="cat.icon"
              :label="cat.label"
              class="min-h-10 shrink-0 rounded-full px-4 font-semibold"
              @click="activeCategory = cat.value"
            />
          </div>
        </section>

        <!-- Sponsored Kitchen Picks -->
        <section v-if="filteredSponsoredDishes.length > 0" class="space-y-3">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <UIcon name="i-mdi-bullhorn-outline" class="size-5 text-warning" />
              <h2 class="text-base font-extrabold text-highlighted sm:text-lg">
                Sponsored Kitchen Picks
              </h2>
            </div>
            <UBadge color="warning" variant="subtle" size="sm" label="Promoted" />
          </div>

          <div class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <article
              v-for="entry in filteredSponsoredDishes"
              :key="entry.adId"
              class="flex flex-col justify-between overflow-hidden rounded-2xl border border-warning/50 bg-warning/5 transition hover:shadow-md"
            >
              <div>
                <div class="relative aspect-[4/3] w-full bg-muted">
                  <img
                    :src="entry.dish.images?.[0] || '/store/bg-1.jpg'"
                    :alt="entry.dish.name"
                    class="size-full object-cover"
                  />
                  <UBadge
                    color="warning"
                    variant="solid"
                    size="xs"
                    label="SPONSORED"
                    class="absolute top-2 left-2 font-extrabold"
                  />
                </div>
                <div class="space-y-1 p-3">
                  <div class="truncate text-[11px] font-semibold text-muted">
                    {{ entry.dish.sellers?.business_name }}
                  </div>
                  <h3 class="line-clamp-1 text-xs font-bold text-highlighted sm:text-sm">
                    {{ entry.dish.name }}
                  </h3>
                  <div class="text-sm font-extrabold text-primary sm:text-base">
                    {{ formatPrice(effectiveBasePrice(entry.dish)) }}
                  </div>
                </div>
              </div>

              <div class="p-3 pt-0">
                <UButton
                  block
                  size="md"
                  color="warning"
                  variant="solid"
                  icon="i-mdi-plus"
                  label="Customize"
                  class="min-h-10 rounded-xl font-bold"
                  :disabled="!entry.dish.is_available || !entry.dish.sellers?.kitchen_is_open"
                  @click="handleSponsoredDishClick(entry)"
                />
              </div>
            </article>
          </div>
        </section>
        <!-- Main Dishes Grid -->
        <section class="pb-8">
          <div v-if="status === 'pending'" class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <USkeleton v-for="n in 8" :key="n" class="h-68 rounded-2xl" />
          </div>

          <div
            v-else-if="filteredDishes.length === 0"
            class="flex flex-col items-center justify-center gap-3 rounded-3xl border border-default bg-elevated/40 px-4 py-16 text-center"
          >
            <UIcon name="i-mdi-silverware-clean" class="size-12 text-muted" />
            <h3 class="text-base font-extrabold text-highlighted">No dishes match your filters</h3>
            <p class="max-w-sm text-xs text-muted">
              Try selecting another City/LGA or clearing your search term to explore all kitchens.
            </p>
          </div>

          <div v-else class="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            <article
              v-for="dish in filteredDishes"
              :key="dish.id"
              class="flex flex-col justify-between overflow-hidden rounded-2xl border border-default bg-default shadow-xs transition hover:border-warning/60 hover:shadow-md"
            >
              <div>
                <div class="relative aspect-[4/3] w-full bg-muted">
                  <img
                    :src="dish.images?.[0] || '/store/bg-1.jpg'"
                    :alt="dish.name"
                    class="size-full object-cover"
                  />
                  <UBadge
                    :color="dish.order_type === 'preorder' ? 'secondary' : 'primary'"
                    variant="solid"
                    size="xs"
                    :label="
                      dish.order_type === 'preorder'
                        ? `${dish.preorder_notice_hours}h Pre-Order`
                        : `${dish.prep_minutes}m`
                    "
                    class="absolute top-2 left-2 font-bold"
                  />
                  <UBadge
                    v-if="!dish.is_available || !dish.sellers?.kitchen_is_open"
                    color="error"
                    variant="solid"
                    size="xs"
                    :label="!dish.sellers?.kitchen_is_open ? 'Busy' : 'Sold Out'"
                    class="absolute top-2 right-2 font-bold"
                  />
                </div>

                <div class="space-y-1 p-3">
                  <div class="flex items-center gap-1 text-[11px] text-muted">
                    <span class="truncate font-semibold">{{ dish.sellers?.business_name }}</span>
                    <UIcon
                      v-if="dish.sellers?.is_verified"
                      name="i-mdi-check-decagram"
                      class="size-3.5 shrink-0 text-warning"
                    />
                  </div>

                  <h3 class="line-clamp-1 text-xs font-extrabold text-highlighted sm:text-sm">
                    {{ dish.name }}
                  </h3>
                  <p class="line-clamp-2 text-[11px] text-muted sm:text-xs">
                    {{ dish.description || 'Freshly prepared to order.' }}
                  </p>

                  <div class="pt-1">
                    <span class="text-sm font-extrabold text-primary sm:text-base">
                      {{ formatPrice(effectiveBasePrice(dish)) }}
                    </span>
                    <span
                      v-if="dish.discount_percent > 0"
                      class="ml-1 text-[11px] text-dimmed line-through"
                    >
                      {{ formatPrice(Number(dish.price)) }}
                    </span>
                  </div>
                </div>
              </div>

              <div class="p-3 pt-0">
                <UButton
                  block
                  size="md"
                  color="primary"
                  variant="solid"
                  icon="i-mdi-plus"
                  label="Customize"
                  class="min-h-10 rounded-xl font-bold"
                  :disabled="!dish.is_available || !dish.sellers?.kitchen_is_open"
                  @click="openCustomizer(dish)"
                />
              </div>
            </article>
          </div>
        </section>
      </main>

      <AppFooter />

      <!-- Floating Bag Summary Pill -->
      <div
        v-if="bagItemCount > 0"
        class="fixed right-4 bottom-18 left-4 z-30 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-2xl border border-warning/40 bg-slate-950 px-4 py-3 text-white shadow-2xl md:bottom-5"
      >
        <button type="button" class="text-left" @click="bagDrawerOpen = true">
          <div class="text-[11px] text-slate-300">
            {{ kitchenBag[0]?.kitchenName }} • {{ bagItemCount }} item(s)
          </div>
          <div class="text-base font-extrabold text-white">
            {{ formatPrice(bagTotalAmount) }}
          </div>
        </button>

        <div class="flex items-center gap-2">
          <UButton
            size="md"
            color="neutral"
            variant="soft"
            label="Review"
            class="min-h-10 rounded-xl font-bold"
            @click="bagDrawerOpen = true"
          />
          <UButton
            to="/kitchen/checkout"
            size="md"
            color="warning"
            variant="solid"
            trailing-icon="i-mdi-arrow-right"
            label="Checkout"
            class="min-h-10 rounded-xl px-4 font-extrabold"
          />
        </div>
      </div>

      <!-- Slide-Over Kitchen Bag Drawer -->
      <USlideover
        v-model:open="bagDrawerOpen"
        title="Your Kitchen Bag"
        :description="kitchenBag[0]?.kitchenName || 'Ready for Trove Rider dispatch'"
      >
        <template #body>
          <div v-if="kitchenBag.length === 0" class="py-16 text-center text-sm text-muted">
            Your meal bag is empty. Pick a dish to start customizing!
          </div>

          <div v-else class="space-y-4">
            <div
              v-for="item in kitchenBag"
              :key="item.bagKey"
              class="flex items-start justify-between gap-3 rounded-2xl border border-default p-3.5"
            >
              <div class="min-w-0 flex-1 space-y-1">
                <div class="text-sm font-extrabold text-highlighted">
                  {{ item.quantity }}× {{ item.name }}
                </div>
                <div v-if="item.selectedModifiers.length > 0" class="text-xs text-muted">
                  {{
                    item.selectedModifiers
                      .map(m => `${m.quantity > 1 ? `${m.quantity}× ` : ''}${m.name}`)
                      .join(', ')
                  }}
                </div>
                <div v-if="item.selectedPackaging" class="text-xs text-muted">
                  Pack: {{ item.selectedPackaging.name }} (+{{ formatPrice(item.packagingFee) }})
                </div>
                <div class="text-sm font-bold text-primary">
                  {{ formatPrice(item.unitPrice * item.quantity + item.packagingFee) }}
                </div>
              </div>

              <UButton
                size="md"
                color="error"
                variant="soft"
                icon="i-mdi-delete-outline"
                aria-label="Remove meal"
                class="min-h-10 rounded-xl"
                @click="removeBagItem(item.bagKey)"
              />
            </div>

            <div class="flex items-center justify-between border-t border-default pt-4">
              <span class="text-sm font-semibold text-muted">Meals & Packaging Subtotal</span>
              <span class="text-lg font-extrabold text-highlighted">
                {{ formatPrice(bagTotalAmount) }}
              </span>
            </div>

            <div class="flex gap-2.5 pt-2">
              <UButton
                size="lg"
                color="neutral"
                variant="outline"
                label="Clear"
                class="min-h-12 rounded-2xl px-4 font-bold"
                @click="clearBag"
              />
              <UButton
                to="/kitchen/checkout"
                size="lg"
                color="warning"
                variant="solid"
                trailing-icon="i-mdi-arrow-right"
                label="Proceed to Checkout"
                class="min-h-12 flex-1 justify-center rounded-2xl font-extrabold"
                @click="bagDrawerOpen = false"
              />
            </div>
          </div>
        </template>
      </USlideover>
      <!-- Dish Customizer Slideover -->
      <USlideover
        v-model:open="customizerOpen"
        :title="activeDish?.name || 'Customize Meal'"
        :description="activeDish?.sellers?.business_name || ''"
      >
        <template #body>
          <div v-if="activeDish" class="space-y-5">
            <img
              :src="activeDish.images?.[0] || '/store/bg-1.jpg'"
              :alt="activeDish.name"
              class="h-44 w-full rounded-2xl object-cover"
            />

            <p class="text-xs leading-relaxed text-muted">
              {{ activeDish.description || 'Prepared fresh on order.' }}
            </p>

            <div
              v-for="grp in activeDish.modifier_groups || []"
              :key="grp.id"
              class="space-y-2.5 rounded-2xl border border-default p-4"
            >
              <div class="flex items-center justify-between">
                <span class="text-sm font-bold text-highlighted">{{ grp.title }}</span>
                <UBadge
                  :color="grp.required ? 'warning' : 'neutral'"
                  variant="subtle"
                  size="xs"
                  :label="grp.required ? 'Required' : `Optional (Max ${grp.maxSelect})`"
                />
              </div>

              <div class="space-y-2">
                <div
                  v-for="ch in grp.choices"
                  :key="ch.id"
                  class="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition"
                  :class="
                    getChoiceQty(grp.id, ch.id) > 0
                      ? 'border-warning bg-warning/10 text-highlighted'
                      : 'border-default text-default'
                  "
                >
                  <div class="min-w-0 flex-1">
                    <div class="text-xs font-bold sm:text-sm">{{ ch.name }}</div>
                    <div class="text-[11px] text-muted">
                      {{ ch.price > 0 ? `+${formatPrice(ch.price)} each` : 'Included' }}
                    </div>
                  </div>

                  <div class="flex items-center gap-2">
                    <UButton
                      type="button"
                      size="md"
                      color="neutral"
                      variant="outline"
                      icon="i-mdi-minus"
                      class="min-h-9 min-w-9 justify-center rounded-xl"
                      :disabled="
                        getChoiceQty(grp.id, ch.id) === 0 ||
                        (grp.required && getGroupTotalSelected(grp.id) <= 1)
                      "
                      @click="decrementChoice(grp, ch)"
                    />
                    <span class="w-6 text-center text-sm font-extrabold">
                      {{ getChoiceQty(grp.id, ch.id) }}
                    </span>
                    <UButton
                      type="button"
                      size="md"
                      color="warning"
                      variant="soft"
                      icon="i-mdi-plus"
                      class="min-h-9 min-w-9 justify-center rounded-xl"
                      @click="incrementChoice(grp, ch)"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div
              v-if="activeDish.requires_packaging"
              class="space-y-2.5 rounded-2xl border border-default p-4"
            >
              <div class="text-sm font-bold text-highlighted">Choose Takeaway Packaging *</div>
              <div class="space-y-2">
                <button
                  v-for="pack in activeDishPackagingOptions"
                  :key="pack.id"
                  type="button"
                  class="flex min-h-11 w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition"
                  :class="
                    selectedPackId === pack.id
                      ? 'border-warning bg-warning/10 font-bold text-warning'
                      : 'border-default text-default hover:border-warning/40'
                  "
                  @click="selectedPackId = pack.id"
                >
                  <span>{{ pack.name }}</span>
                  <span>+{{ formatPrice(Number(pack.price)) }} / plate</span>
                </button>
              </div>
            </div>

            <UFormField label="Special Kitchen Notes (Optional)">
              <UTextarea
                v-model="specialNotes"
                :rows="2"
                placeholder="e.g., Extra pepper, less oil, separate soup..."
                class="w-full"
              />
            </UFormField>

            <div class="flex items-center justify-between gap-3 pt-2">
              <div class="flex items-center gap-2">
                <UButton
                  type="button"
                  size="md"
                  color="neutral"
                  variant="outline"
                  icon="i-mdi-minus"
                  class="min-h-11 min-w-11 justify-center rounded-xl"
                  :disabled="customQty <= Math.max(1, activeDish.min_order_qty || 1)"
                  @click="customQty--"
                />
                <span class="w-8 text-center text-base font-extrabold">{{ customQty }}</span>
                <UButton
                  type="button"
                  size="md"
                  color="neutral"
                  variant="outline"
                  icon="i-mdi-plus"
                  class="min-h-11 min-w-11 justify-center rounded-xl"
                  @click="customQty++"
                />
              </div>

              <UButton
                type="button"
                color="warning"
                size="lg"
                class="min-h-12 flex-1 justify-center rounded-2xl font-extrabold"
                @click="handleAddToKitchenBag"
              >
                Add • {{ formatPrice(customizerGrandTotal) }}
              </UButton>
            </div>
          </div>
        </template>
      </USlideover>

      <!-- Fixed Thumb-Friendly Mobile Bottom Dock -->
      <nav
        aria-label="Mobile primary navigation"
        class="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-default bg-default/95 backdrop-blur-md md:hidden"
      >
        <NuxtLink
          to="/"
          class="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-muted hover:text-primary"
        >
          <UIcon name="i-mdi-home-outline" class="size-5" />
          <span>Home</span>
        </NuxtLink>
        <NuxtLink
          to="/retail"
          class="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-muted hover:text-primary"
        >
          <UIcon name="i-mdi-shopping-outline" class="size-5" />
          <span>Shop</span>
        </NuxtLink>
        <NuxtLink
          to="/kitchen"
          class="flex flex-col items-center justify-center gap-0.5 text-[11px] font-extrabold text-warning"
        >
          <UIcon name="i-mdi-silverware-fork-knife" class="size-5" />
          <span>Kitchen</span>
        </NuxtLink>
        <NuxtLink
          to="/rentals"
          class="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-muted hover:text-primary"
        >
          <UIcon name="i-mdi-car-key" class="size-5" />
          <span>Rentals</span>
        </NuxtLink>
        <NuxtLink
          to="/jobs"
          class="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-muted hover:text-primary"
        >
          <UIcon name="i-mdi-briefcase-outline" class="size-5" />
          <span>Jobs</span>
        </NuxtLink>
      </nav>
    </div>
  </UApp>
</template>
