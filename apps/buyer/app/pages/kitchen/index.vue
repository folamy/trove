<script setup lang="ts">
import type {
  ModifierChoice,
  ModifierGroup,
  PackagingOption
} from '../../../../../packages/shared/shared/utils/kitchen'

definePageMeta({ layout: false })

interface KitchenSellerInfo {
  id: string
  business_name: string
  slug: string
  logo_url: string | null
  is_verified: boolean
  state: string | null
  city: string | null
  kitchen_is_open: boolean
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

export interface KitchenBagItem {
  bagKey: string
  dishId: string
  sellerId: string
  kitchenName: string
  kitchenState: string | null
  kitchenCity: string | null
  name: string
  image: string
  orderType: 'instant' | 'preorder'
  quantity: number
  unitPrice: number
  selectedModifiers: { groupTitle: string; name: string; price: number }[]
  selectedPackaging: PackagingOption | null
  packagingFee: number
  specialInstructions: string
}

const client = useSupabaseClient<Database>()
const toast = useToast()
const config = useRuntimeConfig()
const sellerUrl = computed(() => String(config.public.sellerUrl || '').replace(/\/$/, ''))
const { isLoggedIn } = storeToRefs(useUserStore())
const { cartLength } = storeToRefs(useUserCart())
const { profile } = useUserProfile()

const formatPrice = (price: number) => usePriceFormatter(price)

const kitchenBag = useState<KitchenBagItem[]>('trove-kitchen-bag', () => [])
const bagItemCount = computed(() => kitchenBag.value.reduce((sum, i) => sum + i.quantity, 0))
const bagTotalAmount = computed(() =>
  kitchenBag.value.reduce((sum, i) => sum + i.unitPrice * i.quantity + i.packagingFee, 0)
)

const { data: ngStates } = await useGetNgState()

const selectedState = ref(profile.value?.state ? String(profile.value.state) : '')
const selectedCity = ref(profile.value?.city ?? '')

const route = useRoute()
const searchQuery = ref(String(route.query.q ?? ''))

const activeOrderType = ref<'all' | 'instant' | 'preorder'>('all')
const activeCategory = ref<string>('all')
const mobileMenuOpen = ref(false)

const { data: ngLocations, status: locationsStatus } = await useGetNgLocations(selectedState)

watch(selectedState, (next, prev) => {
  if (prev && next !== prev) {
    selectedCity.value = ''
  }
})

const stateItems = computed(() => (ngStates.value ?? []).map((s: { state: string }) => s.state))

const { data: dishes, status } = await useAsyncData(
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
          is_verified,
          state,
          city,
          kitchen_is_open,
          packaging_options
        )
      `
      )
      .eq('published', true)
      .order('created_at', { ascending: false })
      .limit(60)

    if (error) {
      toast.add({ title: error.message, color: 'error', icon: 'i-mdi-alert-circle-outline' })
      return [] as KitchenDishWithSeller[]
    }

    return ((data as unknown as KitchenDishWithSeller[] | null) ?? []).filter(
      d => d.sellers !== null
    )
  },
  { default: () => [], watch: [selectedState, selectedCity] }
)

const norm = (val: string | null | undefined) =>
  String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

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
const selectedChoicesMap = ref<Record<string, ModifierChoice[]>>({})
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
  for (const choices of Object.values(selectedChoicesMap.value)) {
    for (const ch of choices) {
      sum += Number(ch.price ?? 0)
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
  selectedChoicesMap.value = {}

  const groups = Array.isArray(dish.modifier_groups) ? dish.modifier_groups : []
  for (const grp of groups) {
    // oxlint-disable-next-line unicorn/prefer-ternary
    if (grp.required && grp.choices.length > 0) {
      selectedChoicesMap.value[grp.id] = [grp.choices[0]!]
    } else {
      selectedChoicesMap.value[grp.id] = []
    }
  }

  const packs = activeDishPackagingOptions.value
  selectedPackId.value = packs[0]?.id ?? ''
  customizerOpen.value = true
}

function isChoiceSelected(groupId: string, choiceId: string): boolean {
  return (selectedChoicesMap.value[groupId] ?? []).some(c => c.id === choiceId)
}

function toggleModifierChoice(grp: ModifierGroup, choice: ModifierChoice) {
  const current = [...(selectedChoicesMap.value[grp.id] ?? [])]
  const existsIdx = current.findIndex(c => c.id === choice.id)

  if (existsIdx !== -1) {
    if (grp.required && current.length === 1) {
      return
    }
    current.splice(existsIdx, 1)
    selectedChoicesMap.value[grp.id] = current
    return
  }

  if (grp.maxSelect === 1) {
    selectedChoicesMap.value[grp.id] = [choice]
    return
  }

  if (current.length >= grp.maxSelect) {
    toast.add({
      title: `You can select up to ${grp.maxSelect} option(s) for ${grp.title}`,
      color: 'warning'
    })
    return
  }

  current.push(choice)
  selectedChoicesMap.value[grp.id] = current
}

function handleAddToKitchenBag() {
  const dish = activeDish.value
  if (!dish || !dish.sellers) {
    return
  }

  const groups = Array.isArray(dish.modifier_groups) ? dish.modifier_groups : []
  for (const grp of groups) {
    if (grp.required && (selectedChoicesMap.value[grp.id]?.length ?? 0) === 0) {
      toast.add({
        title: `Please select an option for "${grp.title}"`,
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

  const flatModifiers: { groupTitle: string; name: string; price: number }[] = []
  for (const grp of groups) {
    for (const ch of selectedChoicesMap.value[grp.id] ?? []) {
      flatModifiers.push({ groupTitle: grp.title, name: ch.name, price: Number(ch.price ?? 0) })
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
  title: 'Trove Kitchen — Fresh Meals & Event Catering Delivered Hot',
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
    <div class="min-h-dvh bg-default text-default">
      <div
        class="flex min-h-8 flex-wrap items-center justify-center gap-2 bg-slate-950 px-3 text-center text-[11px] font-medium text-white dark:border-b dark:border-default"
      >
        <span>Hot meals & event platters, delivered by Trove Riders.</span>
        <span class="text-primary">•</span>
        <span class="text-slate-300">Same-city hot dispatch</span>
      </div>

      <header class="sticky top-0 z-40 border-b border-default bg-default/90 backdrop-blur-md">
        <div class="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <NuxtLink to="/kitchen" class="inline-flex shrink-0 items-center">
            <img src="/icons/light-logo.png" alt="Trove" class="h-10 w-auto dark:hidden" />
            <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-10 w-auto dark:block" />
          </NuxtLink>

          <div class="hidden max-w-md flex-1 md:block">
            <UInput
              v-model="searchQuery"
              icon="i-mdi-magnify"
              size="lg"
              placeholder="Search jollof, pounded yam, shawarma, or kitchen..."
              class="w-full"
            />
          </div>

          <div class="hidden items-center gap-1.5 md:flex">
            <UButton
              color="primary"
              variant="soft"
              icon="i-mdi-silverware-fork-knife"
              label="Kitchen Bag"
              to="/kitchen/checkout"
            >
              <template v-if="bagItemCount > 0" #trailing>
                <UBadge color="primary" size="xs">{{ bagItemCount }}</UBadge>
              </template>
            </UButton>

            <UButton
              color="neutral"
              variant="ghost"
              icon="i-mdi-shopping-outline"
              label="Retail Bag"
              to="/cart"
            >
              <template v-if="cartLength" #trailing>
                <UBadge color="neutral" size="xs">{{ cartLength }}</UBadge>
              </template>
            </UButton>

            <NotificationsBell portal="buyer" />
            <DarkModeSwitch color="neutral" variant="ghost" />

            <UButton color="primary" variant="solid" to="/users" class="ml-1 rounded-full px-5">
              {{ isLoggedIn ? 'Account' : 'Sign in' }}
            </UButton>
          </div>

          <div class="flex items-center gap-1 md:hidden">
            <UButton
              color="primary"
              variant="soft"
              size="sm"
              icon="i-mdi-silverware-fork-knife"
              to="/kitchen/checkout"
            >
              <template v-if="bagItemCount > 0" #trailing>
                <UBadge color="primary" size="xs">{{ bagItemCount }}</UBadge>
              </template>
            </UButton>
            <DarkModeSwitch color="neutral" variant="ghost" />
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-mdi-menu"
              aria-label="Open menu"
              @click="mobileMenuOpen = !mobileMenuOpen"
            />
          </div>
        </div>

        <!-- Vertical Switcher Sub-nav -->
        <div class="hidden border-t border-default md:block">
          <div class="mx-auto flex h-12 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6">
            <div class="flex items-center gap-1 rounded-lg bg-muted p-1">
              <NuxtLink
                to="/retail"
                class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-muted transition hover:text-primary"
              >
                <UIcon name="i-mdi-shopping-outline" class="size-4" />
                Retail
              </NuxtLink>
              <NuxtLink
                to="/rentals"
                class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-muted transition hover:text-primary"
              >
                <UIcon name="i-mdi-car-key" class="size-4" />
                Rentals
              </NuxtLink>
              <NuxtLink
                to="/kitchen"
                class="inline-flex items-center gap-1.5 rounded-md bg-default px-3 py-1.5 text-xs font-bold text-primary shadow-xs"
              >
                <UIcon name="i-mdi-silverware-fork-knife" class="size-4" />
                Kitchen
              </NuxtLink>
              <NuxtLink
                to="/jobs"
                class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-muted transition hover:text-primary"
              >
                <UIcon name="i-mdi-briefcase-outline" class="size-4" />
                Jobs
              </NuxtLink>
            </div>

            <NuxtLink
              :to="sellerUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1.5 text-xs font-semibold text-primary transition hover:opacity-80"
            >
              <UIcon name="i-mdi-chef-hat" class="size-4" />
              <span>Open a Kitchen on Trove</span>
            </NuxtLink>
          </div>
        </div>

        <!-- Mobile Slide-down Menu -->
        <div
          v-if="mobileMenuOpen"
          class="space-y-3 border-t border-default bg-default px-4 py-4 md:hidden"
        >
          <UInput
            v-model="searchQuery"
            icon="i-mdi-magnify"
            placeholder="Search meals or kitchens..."
            class="w-full"
          />
          <div class="grid grid-cols-4 gap-1.5">
            <NuxtLink
              to="/retail"
              class="rounded-lg bg-muted py-2 text-center text-xs font-semibold text-muted"
              @click="mobileMenuOpen = false"
            >
              Retail
            </NuxtLink>
            <NuxtLink
              to="/rentals"
              class="rounded-lg bg-muted py-2 text-center text-xs font-semibold text-muted"
              @click="mobileMenuOpen = false"
            >
              Rentals
            </NuxtLink>
            <NuxtLink
              to="/kitchen"
              class="rounded-lg bg-primary/10 py-2 text-center text-xs font-bold text-primary"
              @click="mobileMenuOpen = false"
            >
              Kitchen
            </NuxtLink>
            <NuxtLink
              to="/jobs"
              class="rounded-lg bg-muted py-2 text-center text-xs font-semibold text-muted"
              @click="mobileMenuOpen = false"
            >
              Jobs
            </NuxtLink>
          </div>
        </div>
      </header>

      <main class="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        <!-- Hero & City/LGA Filter Bar -->
        <section class="rounded-3xl border border-default bg-muted/50 p-6 sm:p-8">
          <div class="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
            <div class="space-y-3 lg:col-span-6">
              <UBadge color="primary" variant="subtle" label="TROVE KITCHEN" class="font-bold" />
              <h1 class="text-3xl font-extrabold tracking-tight text-highlighted sm:text-4xl">
                Freshly cooked meals & <span class="text-primary">event catering.</span>
              </h1>
              <p class="text-sm text-muted">
                Choose your State & City/LGA to discover verified local kitchens and caterers
                delivering hot via Trove Riders.
              </p>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-6">
              <UFormField label="Your State">
                <USelect
                  v-model="selectedState"
                  :items="stateItems"
                  icon="i-mdi-map-outline"
                  placeholder="All States"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Your City / LGA">
                <USelectMenu
                  v-model="selectedCity"
                  :items="ngLocations.combined"
                  icon="i-mdi-map-marker-outline"
                  :placeholder="selectedState ? 'All Cities / LGAs' : 'Select state first'"
                  :disabled="!selectedState"
                  :loading="locationsStatus === 'pending'"
                  class="w-full"
                />
              </UFormField>
            </div>
          </div>
        </section>
        <!-- Mode & Category Filters -->
        <section class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap gap-1.5">
              <UButton
                size="xs"
                :color="activeOrderType === 'all' ? 'primary' : 'neutral'"
                :variant="activeOrderType === 'all' ? 'solid' : 'outline'"
                label="All Menus"
                class="rounded-full px-3.5"
                @click="activeOrderType = 'all'"
              />
              <UButton
                size="xs"
                :color="activeOrderType === 'instant' ? 'primary' : 'neutral'"
                :variant="activeOrderType === 'instant' ? 'solid' : 'outline'"
                icon="i-mdi-lightning-bolt-outline"
                label="Instant Meals"
                class="rounded-full px-3.5"
                @click="activeOrderType = 'instant'"
              />
              <UButton
                size="xs"
                :color="activeOrderType === 'preorder' ? 'primary' : 'neutral'"
                :variant="activeOrderType === 'preorder' ? 'solid' : 'outline'"
                icon="i-mdi-calendar-clock-outline"
                label="Pre-Order & Catering"
                class="rounded-full px-3.5"
                @click="activeOrderType = 'preorder'"
              />
            </div>

            <UButton
              v-if="selectedState || selectedCity || activeCategory !== 'all' || searchQuery"
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-mdi-close"
              label="Reset Filters"
              @click="
                () => {
                  selectedState = ''
                  selectedCity = ''
                  activeOrderType = 'all'
                  activeCategory = 'all'
                  searchQuery = ''
                }
              "
            />
          </div>

          <div class="flex gap-2 overflow-x-auto pb-1">
            <UButton
              size="xs"
              :color="activeCategory === 'all' ? 'secondary' : 'neutral'"
              :variant="activeCategory === 'all' ? 'soft' : 'ghost'"
              label="All Categories"
              class="shrink-0 rounded-full"
              @click="activeCategory = 'all'"
            />
            <UButton
              v-for="cat in KITCHEN_CATEGORIES"
              :key="cat.value"
              size="xs"
              :color="activeCategory === cat.value ? 'secondary' : 'neutral'"
              :variant="activeCategory === cat.value ? 'soft' : 'ghost'"
              :icon="cat.icon"
              :label="cat.label"
              class="shrink-0 rounded-full"
              @click="activeCategory = cat.value"
            />
          </div>
        </section>

        <!-- Dishes Grid -->
        <section class="pb-20">
          <div
            v-if="status === 'pending'"
            class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <USkeleton v-for="n in 8" :key="n" class="h-72 rounded-2xl" />
          </div>

          <div
            v-else-if="filteredDishes.length === 0"
            class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-default bg-elevated/40 px-4 py-16 text-center"
          >
            <UIcon name="i-mdi-silverware-clean" class="size-10 text-muted" />
            <h3 class="text-base font-bold text-highlighted">No dishes match your filters</h3>
            <p class="max-w-sm text-xs text-muted">
              Try selecting another City/LGA or clearing your search term to explore all kitchens.
            </p>
          </div>

          <div v-else class="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div
              v-for="dish in filteredDishes"
              :key="dish.id"
              class="flex flex-col justify-between overflow-hidden rounded-2xl border border-default bg-default transition hover:border-primary/50 hover:shadow-md"
            >
              <div>
                <div class="relative h-44 w-full bg-muted">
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
                        : `${dish.prep_minutes} mins`
                    "
                    class="absolute top-3 left-3 font-bold"
                  />
                  <UBadge
                    v-if="!dish.is_available || !dish.sellers?.kitchen_is_open"
                    color="error"
                    variant="solid"
                    size="xs"
                    :label="!dish.sellers?.kitchen_is_open ? 'Kitchen Busy' : 'Sold Out'"
                    class="absolute top-3 right-3 font-bold"
                  />
                </div>

                <div class="space-y-2 p-4">
                  <div class="flex items-center gap-1.5 text-[11px] text-muted">
                    <UIcon name="i-mdi-chef-hat" class="size-3.5 text-primary" />
                    <span class="truncate font-semibold">{{ dish.sellers?.business_name }}</span>
                    <UIcon
                      v-if="dish.sellers?.is_verified"
                      name="i-mdi-check-decagram"
                      class="size-3.5 shrink-0 text-primary"
                    />
                  </div>

                  <h3 class="line-clamp-1 text-sm font-bold text-highlighted">{{ dish.name }}</h3>
                  <p class="line-clamp-2 text-xs text-muted">
                    {{ dish.description || 'Freshly prepared to order.' }}
                  </p>
                </div>
              </div>

              <div class="flex items-center justify-between border-t border-default px-4 py-3">
                <div>
                  <span class="text-sm font-extrabold text-primary">
                    {{ formatPrice(effectiveBasePrice(dish)) }}
                  </span>
                  <span
                    v-if="dish.discount_percent > 0"
                    class="ml-1.5 text-[11px] text-dimmed line-through"
                  >
                    {{ formatPrice(Number(dish.price)) }}
                  </span>
                </div>

                <UButton
                  size="xs"
                  color="primary"
                  variant="solid"
                  icon="i-mdi-plus"
                  label="Customize"
                  class="rounded-full px-3.5 font-bold"
                  :disabled="!dish.is_available || !dish.sellers?.kitchen_is_open"
                  @click="openCustomizer(dish)"
                />
              </div>
            </div>
          </div>
        </section>
      </main>
      <!-- Floating Kitchen Bag Bar -->
      <div
        v-if="bagItemCount > 0"
        class="fixed right-4 bottom-4 left-4 z-40 mx-auto flex max-w-2xl items-center justify-between gap-4 rounded-2xl border border-primary/30 bg-slate-950 px-5 py-3.5 text-white shadow-2xl"
      >
        <div>
          <div class="text-xs text-slate-300">
            {{ kitchenBag[0]?.kitchenName }} • {{ bagItemCount }} item(s)
          </div>
          <div class="text-base font-extrabold text-white">
            {{ formatPrice(bagTotalAmount) }}
          </div>
        </div>
        <UButton
          to="/kitchen/checkout"
          color="primary"
          size="md"
          trailing-icon="i-mdi-arrow-right"
          label="Proceed to Kitchen Checkout"
          class="rounded-full px-5 font-bold"
        />
      </div>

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

            <!-- Modifier Groups -->
            <div
              v-for="grp in activeDish.modifier_groups || []"
              :key="grp.id"
              class="space-y-2 rounded-xl border border-default p-3.5"
            >
              <div class="flex items-center justify-between">
                <span class="text-xs font-bold text-highlighted">{{ grp.title }}</span>
                <UBadge
                  :color="grp.required ? 'warning' : 'neutral'"
                  variant="subtle"
                  size="xs"
                  :label="grp.required ? 'Required' : `Optional (Max ${grp.maxSelect})`"
                />
              </div>

              <div class="space-y-1.5">
                <button
                  v-for="ch in grp.choices"
                  :key="ch.id"
                  type="button"
                  class="flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition"
                  :class="
                    isChoiceSelected(grp.id, ch.id)
                      ? 'border-primary bg-primary/10 font-bold text-primary'
                      : 'border-default text-default hover:border-primary/40'
                  "
                  @click="toggleModifierChoice(grp, ch)"
                >
                  <span>{{ ch.name }}</span>
                  <span>{{ ch.price > 0 ? `+${formatPrice(ch.price)}` : 'Included' }}</span>
                </button>
              </div>
            </div>

            <!-- Takeaway Packaging Selection -->
            <div
              v-if="activeDish.requires_packaging"
              class="space-y-2 rounded-xl border border-default p-3.5"
            >
              <div class="text-xs font-bold text-highlighted">Choose Takeaway Packaging *</div>
              <div class="space-y-1.5">
                <button
                  v-for="pack in activeDishPackagingOptions"
                  :key="pack.id"
                  type="button"
                  class="flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition"
                  :class="
                    selectedPackId === pack.id
                      ? 'border-primary bg-primary/10 font-bold text-primary'
                      : 'border-default text-default hover:border-primary/40'
                  "
                  @click="selectedPackId = pack.id"
                >
                  <span>{{ pack.name }}</span>
                  <span>+{{ formatPrice(Number(pack.price)) }} / portion</span>
                </button>
              </div>
            </div>

            <!-- Special Kitchen Notes -->
            <UFormField label="Special Kitchen Notes (Optional)">
              <UTextarea
                v-model="specialNotes"
                :rows="2"
                placeholder="e.g., Extra pepper, less oil, separate soup..."
                class="w-full"
              />
            </UFormField>

            <!-- Quantity & Add to Bag -->
            <div class="flex items-center justify-between gap-3 pt-2">
              <div class="flex items-center gap-2">
                <UButton
                  type="button"
                  size="sm"
                  color="neutral"
                  variant="outline"
                  icon="i-mdi-minus"
                  :disabled="customQty <= Math.max(1, activeDish.min_order_qty || 1)"
                  @click="customQty--"
                />
                <span class="w-8 text-center text-sm font-bold">{{ customQty }}</span>
                <UButton
                  type="button"
                  size="sm"
                  color="neutral"
                  variant="outline"
                  icon="i-mdi-plus"
                  @click="customQty++"
                />
              </div>

              <UButton
                type="button"
                color="primary"
                size="lg"
                class="flex-1 justify-center rounded-full font-bold"
                @click="handleAddToKitchenBag"
              >
                Add to Bag • {{ formatPrice(customizerGrandTotal) }}
              </UButton>
            </div>
          </div>
        </template>
      </USlideover>
    </div>
  </UApp>
</template>
