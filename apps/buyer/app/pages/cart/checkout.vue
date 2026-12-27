<script setup lang="ts">
type ExpressQuoteMap = Record<string, { standardFee: number; distanceKm: number | null }>
type DeliveryType = 'standard' | 'express'
type SellerLocationMap = Record<string, { state: string | null; city: string | null }>

definePageMeta({
  middleware: 'auth'
})

const client = useSupabaseClient<Database>()
const nuxtApp = useNuxtApp()
const toast = useToast()

const { cartLength, isLoading, cartTotal, cartItems, savedItemsIds } = storeToRefs(useUserCart())
const { profile, userEmail, userId } = storeToRefs(useUserStore())
const { pay, closeModal } = useFlutterwave()

const isProcessingPayment = ref(false)
const showOrderItems = ref(false)

const dropoffLat = ref<number | null>(null)
const dropoffLng = ref<number | null>(null)
const isLocatingGps = ref(false)

function captureDropoffGps() {
  if (!import.meta.client || !('geolocation' in navigator)) {
    toast.add({ title: 'GPS location is not supported in this browser', color: 'warning' })
    return
  }
  isLocatingGps.value = true
  navigator.geolocation.getCurrentPosition(
    pos => {
      dropoffLat.value = Number(pos.coords.latitude.toFixed(6))
      dropoffLng.value = Number(pos.coords.longitude.toFixed(6))
      isLocatingGps.value = false
      toast.add({
        title: 'Exact delivery GPS pin captured!',
        color: 'success',
        icon: 'i-mdi-crosshairs-gps'
      })
    },
    () => {
      isLocatingGps.value = false
      toast.add({
        title: 'Could not read GPS location—please allow location permission',
        color: 'warning'
      })
    },
    { enableHighAccuracy: true, timeout: 10_000 }
  )
}

const [, { data: ngStates, status: statesStatus }, { data: logisticsSettings }] = await Promise.all(
  [
    useCartItems(),
    useGetNgState(),
    useAsyncData(
      'checkout-logistics-settings',
      async () => {
        const { data } = await client
          .from('platform_settings')
          .select(
            'delivery_same_city_ngn, delivery_same_state_ngn, delivery_interstate_ngn, delivery_express_surcharge_ngn, free_delivery_threshold_ngn'
          )
          .eq('id', 1)
          .maybeSingle()

        return {
          sameCityNgn: Number(data?.delivery_same_city_ngn ?? 1500),
          sameStateNgn: Number(data?.delivery_same_state_ngn ?? 2500),
          interstateNgn: Number(data?.delivery_interstate_ngn ?? 4000),
          expressSurchargeNgn: Number(data?.delivery_express_surcharge_ngn ?? 2000),
          freeThresholdNgn: Number(data?.free_delivery_threshold_ngn ?? 0)
        }
      },
      {
        default: () => ({
          sameCityNgn: 1500,
          sameStateNgn: 2500,
          interstateNgn: 4000,
          expressSurchargeNgn: 2000,
          freeThresholdNgn: 0
        })
      }
    )
  ]
)

const deliveryDetails = reactive({
  fullName: '',
  email: '',
  phoneNumber: '',
  state: '',
  city: '',
  address: '',
  notes: ''
})

const { data: ngLocations, status: locationsStatus } = await useGetNgLocations(
  () => deliveryDetails.state
)

watch(
  () => deliveryDetails.state,
  (next, prev) => {
    if (prev && next !== prev) {
      deliveryDetails.city = ''
      dropoffLat.value = null
      dropoffLng.value = null
    }
  }
)

const uniqueSellerIds = computed(
  () => [...new Set(cartItems.value.map(item => item.seller_id).filter(Boolean))] as string[]
)

const { data: sellerLocations } = await useAsyncData<SellerLocationMap>(
  () => `checkout-sellers-${uniqueSellerIds.value.join(',')}`,
  async () => {
    if (uniqueSellerIds.value.length === 0) {
      return {}
    }
    const { data } = await client
      .from('sellers')
      .select('id, state, city')
      .in('id', uniqueSellerIds.value)

    const map: SellerLocationMap = {}
    for (const s of data ?? []) {
      map[s.id] = { state: s.state, city: s.city }
    }
    return map
  },
  { default: () => ({}), watch: [uniqueSellerIds] }
)

useSeoMeta({
  title: () => `Checkout (${cartLength.value}) | Trove`,
  ogTitle: () => 'Secure Checkout | Trove'
})

watch(
  profile,
  p => {
    if (!p) {
      return
    }
    if (!deliveryDetails.fullName && p.full_name) {
      deliveryDetails.fullName = p.full_name
    }
    if (!deliveryDetails.address && p.address) {
      deliveryDetails.address = p.address
    }
    if (!deliveryDetails.city && p.city) {
      deliveryDetails.city = p.city
    }
    if (!deliveryDetails.email && (p.email || userEmail.value)) {
      deliveryDetails.email = p.email || userEmail.value
    }
    if (!deliveryDetails.phoneNumber && p.phone_number) {
      deliveryDetails.phoneNumber = p.phone_number
    }
    if (!deliveryDetails.state && p.state) {
      deliveryDetails.state = p.state
    }
  },
  { immediate: true }
)
const sellerPackages = computed<SellerPackageInput[]>(() => {
  const grouped = new Map<string, SellerPackageInput>()

  for (const item of cartItems.value) {
    const sid = item.seller_id || 'unknown'
    const lineTotal = Number(item.price ?? 0) * Number(item.qty ?? 1)
    const loc = sellerLocations.value[sid]
    const existing = grouped.get(sid)

    if (existing) {
      existing.subtotal += lineTotal
    } else {
      grouped.set(sid, {
        sellerId: sid,
        sellerState: loc?.state ?? null,
        sellerCity: loc?.city ?? null,
        subtotal: lineTotal
      })
    }
  }

  return [...grouped.values()]
})

const { data: expressDistanceQuotes } = await useAsyncData<ExpressQuoteMap>(
  () =>
    `retail-express-quotes-${uniqueSellerIds.value.join(',')}-${deliveryDetails.state}-${deliveryDetails.city}-${dropoffLat.value ?? ''}-${dropoffLng.value ?? ''}`,
  async () => {
    const result: Record<string, { standardFee: number; distanceKm: number | null }> = {}
    if (!deliveryDetails.state || sellerPackages.value.length === 0) {
      return result
    }

    const buyerStateNorm = deliveryDetails.state.trim().toLowerCase()
    const sameStateSellers = sellerPackages.value.filter(
      pkg =>
        pkg.sellerId !== 'unknown' &&
        (pkg.sellerState ?? '').trim().toLowerCase() === buyerStateNorm
    )

    await Promise.all(
      sameStateSellers.map(async pkg => {
        try {
          const quote = await $fetch<{ standardFee: number; distanceKm: number | null }>(
            '/api/logistics/quote',
            {
              method: 'POST',
              body: {
                vertical: 'retail_express',
                sellerId: pkg.sellerId,
                dropoffLat: dropoffLat.value,
                dropoffLng: dropoffLng.value,
                dropoffCity: deliveryDetails.city,
                dropoffState: deliveryDetails.state
              }
            }
          )
          result[pkg.sellerId] = {
            standardFee: quote.standardFee,
            distanceKm: quote.distanceKm
          }
        } catch {
          // Fall back to zone express calculation
        }
      })
    )

    return result
  },
  {
    default: () => ({}) as ExpressQuoteMap,
    watch: [
      uniqueSellerIds,
      () => deliveryDetails.state,
      () => deliveryDetails.city,
      dropoffLat,
      dropoffLng
    ]
  }
)

const standardQuote = computed(() =>
  calculateTroveDeliveryFee(
    sellerPackages.value,
    { state: deliveryDetails.state, city: deliveryDetails.city },
    logisticsSettings.value,
    'standard'
  )
)

const expressQuote = computed(() => {
  const baseZoneQuote = calculateTroveDeliveryFee(
    sellerPackages.value,
    { state: deliveryDetails.state, city: deliveryDetails.city },
    logisticsSettings.value,
    'express'
  )

  let total = 0
  for (const item of baseZoneQuote.perSeller) {
    const distQuote = expressDistanceQuotes.value[item.sellerId]
    total += distQuote ? distQuote.standardFee : item.fee
  }

  return {
    ...baseZoneQuote,
    totalDeliveryFee: total
  }
})

const totalExpressDistanceKm = computed(() => {
  const kms = Object.values(expressDistanceQuotes.value)
    .map(q => q.distanceKm)
    .filter((v): v is number => v != null)
  if (kms.length === 0) {
    return null
  }
  return Math.round(kms.reduce((sum, v) => sum + v, 0) * 10) / 10
})

const deliveryOpts = computed(() => [
  {
    value: 'standard' as DeliveryType,
    label: 'Standard Trove Delivery',
    caption:
      sellerPackages.value.length > 1
        ? `2–3 Business Days (${sellerPackages.value.length} store pickups)`
        : '2–3 Business Days',
    charge: standardQuote.value.totalDeliveryFee,
    icon: 'i-mdi-truck-delivery-outline'
  },
  {
    value: 'express' as DeliveryType,
    label: 'Urgent Express Delivery',
    caption:
      totalExpressDistanceKm.value != null
        ? `Same-Day Road Dispatch (~${totalExpressDistanceKm.value} km)`
        : 'Same-Day / Priority Dispatch',
    charge: expressQuote.value.totalDeliveryFee,
    icon: 'i-mdi-moped-outline'
  }
])

const paymentOpts = [
  {
    value: 'flutterwave',
    label: 'Online Payment',
    caption: 'Cards, Bank Transfer & Mobile Money via Flutterwave',
    icon: 'i-mdi-credit-card-check-outline',
    disable: false
  },
  {
    value: 'ondelivery',
    label: 'Pay on Delivery',
    caption: 'Available on eligible local orders soon',
    icon: 'i-mdi-cash-fast',
    disable: true
  }
]

const deliveryMethod = ref<DeliveryType>('standard')
const paymentMethod = ref('flutterwave')

const formatPrice = (price: number) => usePriceFormatter(price)
const deliveryCharge = computed(() =>
  deliveryMethod.value === 'express'
    ? expressQuote.value.totalDeliveryFee
    : standardQuote.value.totalDeliveryFee
)
const totalAmountToPay = computed(() => Math.max(0, cartTotal.value + deliveryCharge.value))

const stateItems = computed(() => (ngStates.value ?? []).map((s: { state: string }) => s.state))

const breadcrumbs = [
  { label: 'Retail', to: '/retail' },
  { label: 'Shopping Bag', to: '/cart' },
  { label: 'Checkout', to: '/cart/checkout' }
]
async function handleCheckoutSubmit() {
  if (cartItems.value.length === 0) {
    toast.add({ title: 'Your shopping bag is empty', color: 'warning', icon: 'i-mdi-cart-outline' })
    return
  }

  const outOfStockItem = cartItems.value.find(item => (item.qty ?? 1) > item.qty_in_store)
  if (outOfStockItem) {
    toast.add({
      title: `Insufficient stock for "${outOfStockItem.name}". Only ${outOfStockItem.qty_in_store} left.`,
      color: 'error',
      icon: 'i-mdi-alert-circle-outline'
    })
    return
  }

  isProcessingPayment.value = true
  const txRef = createFlutterwaveTxRef()

  try {
    const shippingPayload = {
      fullName: deliveryDetails.fullName.trim(),
      email: deliveryDetails.email || userEmail.value,
      phone: deliveryDetails.phoneNumber.trim(),
      state: deliveryDetails.state,
      city: deliveryDetails.city.trim(),
      streetAddress: deliveryDetails.address.trim(),
      notes: deliveryDetails.notes.trim(),
      dropoffLat: dropoffLat.value,
      dropoffLng: dropoffLng.value,
      distanceKm: deliveryMethod.value === 'express' ? totalExpressDistanceKm.value : null
    }

    const pItems = cartItems.value.map(cartItem => {
      const parsed = cartItem.cart_key
        ? parseCartEntryKey(cartItem.cart_key)
        : { color: '', size: '' }

      return {
        item: cartItem.item_id,
        qty: cartItem.qty ?? 1,
        price: cartItem.price ?? 0,
        selected_color: cartItem.selected_color || parsed.color || null,
        selected_size: cartItem.selected_size || parsed.size || null
      }
    })

    const { data, error } = await client.rpc('create_pending_order', {
      p_tx_ref: txRef,
      p_total_paid: totalAmountToPay.value,
      p_items: pItems,
      p_shipping: shippingPayload,
      p_delivery_speed: deliveryMethod.value
    })

    if (error) {
      toast.add({
        title: 'Order Error',
        description: error.message,
        color: 'error',
        icon: 'i-mdi-alert-circle-outline'
      })
      isProcessingPayment.value = false
      return
    }

    const orderId = (data as { order_id?: string } | null)?.order_id ?? ''

    if (orderId && (dropoffLat.value != null || totalExpressDistanceKm.value != null)) {
      await client
        .from('orders')
        .update({
          dropoff_lat: dropoffLat.value,
          dropoff_lng: dropoffLng.value,
          distance_km: deliveryMethod.value === 'express' ? totalExpressDistanceKm.value : null
        })
        .eq('order_id', orderId)
    }

    await pay({
      amount: totalAmountToPay.value,
      customerEmail: deliveryDetails.email || userEmail.value,
      customerPhone: deliveryDetails.phoneNumber.trim(),
      customerName: deliveryDetails.fullName.trim(),
      tx_ref: txRef,
      meta: {
        order_id: orderId,
        user_id: userId.value ?? '',
        state: deliveryDetails.state ?? '',
        city: deliveryDetails.city.trim(),
        delivery_speed: deliveryMethod.value
      },
      onSuccess: async response => {
        try {
          await $fetch('/api/orders/verify-payment', {
            method: 'POST',
            body: {
              orderId,
              transactionId: response.transaction_id,
              txRef: response.tx_ref,
              expectedAmount: totalAmountToPay.value,
              shipping: shippingPayload,
              items: pItems
            }
          })

          nuxtApp.runWithContext(() => {
            cartItems.value.forEach(item => {
              useCookie<number | undefined>(`qty_${item.item_id}`).value = undefined
            })
          })
          cartItems.value = []
          savedItemsIds.value = []

          toast.add({
            title: 'Payment verified! Your order has been placed.',
            color: 'success',
            icon: 'i-mdi-check-circle-outline'
          })

          await navigateTo(`/users/orders?ref=${encodeURIComponent(response.tx_ref)}`, {
            replace: true
          })
        } catch {
          toast.add({
            title: `Payment received, but verification failed. Ref: ${response.tx_ref}`,
            color: 'error',
            icon: 'i-mdi-alert-circle-outline'
          })
        } finally {
          isProcessingPayment.value = false
          closeModal()
        }
      },
      onClose: async cancelled => {
        isProcessingPayment.value = false
        if (cancelled) {
          await client
            .from('orders')
            .update({ status: 'cancelled' })
            .eq('order_id', orderId)
            .eq('status', 'pending')

          toast.add({
            title: 'Payment was cancelled',
            color: 'info',
            icon: 'i-mdi-information-outline'
          })
        }
      }
    })
  } catch (error) {
    isProcessingPayment.value = false
    const message = error instanceof Error ? error.message : 'Unable to start payment'
    toast.add({ title: message, color: 'error', icon: 'i-mdi-alert-circle-outline' })
  }
}
</script>
<template>
  <div class="mx-auto max-w-7xl space-y-6 px-4 py-5 pb-32 sm:px-6 lg:pb-12">
    <!-- Top Header & Back to Bag Strip -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="space-y-1">
        <UBreadcrumb :items="breadcrumbs" />
        <h1
          class="font-display text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl"
        >
          Secure Checkout
        </h1>
      </div>

      <UButton
        to="/cart"
        size="md"
        color="neutral"
        variant="outline"
        icon="i-mdi-arrow-left"
        label="Edit Bag"
        class="min-h-10 rounded-full px-4 font-bold"
      />
    </div>

    <!-- Loading Skeletons -->
    <div v-if="isLoading" class="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div class="space-y-4 lg:col-span-8">
        <USkeleton class="h-84 rounded-3xl" />
        <USkeleton class="h-52 rounded-3xl" />
      </div>
      <div class="lg:col-span-4">
        <USkeleton class="h-96 rounded-3xl" />
      </div>
    </div>

    <!-- Active Checkout Form -->
    <UForm
      v-else-if="cartLength"
      :schema="checkoutFormSchema"
      :state="deliveryDetails"
      class="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8"
      @submit="handleCheckoutSubmit"
    >
      <!-- LEFT COLUMN (8 cols): Shipping Address + Delivery & Payment Selectors -->
      <div class="space-y-5 lg:col-span-8">
        <!-- Step 1: Shipping Destination Card -->
        <section
          class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-2xs sm:p-7"
        >
          <div class="flex items-center gap-3 border-b border-default pb-4">
            <span
              class="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-xs font-extrabold text-white"
            >
              1
            </span>
            <div>
              <h2 class="text-base font-extrabold text-highlighted sm:text-lg">
                Delivery Destination
              </h2>
              <p class="text-xs text-muted">Where should Trove Riders deliver your order?</p>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <UFormField label="Recipient Full Name *" name="fullName">
              <UInput
                v-model="deliveryDetails.fullName"
                size="lg"
                placeholder="Enter full name"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Phone Number *" name="phoneNumber">
              <UInput
                v-model="deliveryDetails.phoneNumber"
                size="lg"
                type="tel"
                placeholder="+238..."
                class="w-full"
              />
            </UFormField>

            <UFormField label="Island / State *" name="state">
              <USelectMenu
                v-model="deliveryDetails.state"
                size="lg"
                :items="stateItems"
                placeholder="Select island / state"
                :loading="statesStatus === 'pending'"
                class="w-full"
              />
            </UFormField>

            <UFormField label="City / Area *" name="city">
              <USelectMenu
                v-model="deliveryDetails.city"
                size="lg"
                :items="ngLocations.combined"
                icon="i-mdi-map-marker-outline"
                :placeholder="
                  deliveryDetails.state ? 'Search or select city / area' : 'Select state first'
                "
                :disabled="!deliveryDetails.state"
                :loading="locationsStatus === 'pending'"
                class="w-full"
              />
            </UFormField>
          </div>

          <UFormField label="Street Address / Landmark *" name="address">
            <UInput
              v-model="deliveryDetails.address"
              size="lg"
              placeholder="House number, street name, or landmark in Praia..."
              class="w-full"
            />
          </UFormField>

          <!-- Exact Drop-Off GPS Pin Module -->
          <div
            class="flex flex-col justify-between gap-3 rounded-2xl border border-default bg-elevated/40 p-4 sm:flex-row sm:items-center"
          >
            <div class="flex min-w-0 items-center gap-3">
              <span
                class="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"
              >
                <UIcon name="i-mdi-crosshairs-gps" class="size-5" />
              </span>
              <div class="min-w-0">
                <div class="text-xs font-extrabold text-highlighted">Exact Drop-Off GPS Pin</div>
                <div class="truncate text-[11px] text-muted">
                  {{
                    dropoffLat != null && dropoffLng != null
                      ? `Pinned: ${dropoffLat}, ${dropoffLng}`
                      : 'Optional — helps Trove Riders calculate exact road distance & find your door'
                  }}
                </div>
              </div>
            </div>

            <UButton
              type="button"
              size="md"
              color="primary"
              variant="soft"
              icon="i-mdi-map-marker-radius-outline"
              :label="dropoffLat != null ? 'Update GPS Pin' : 'Capture GPS Pin'"
              class="min-h-10 shrink-0 rounded-full px-4 font-bold"
              :loading="isLocatingGps"
              @click="captureDropoffGps"
            />
          </div>

          <UFormField label="Delivery Instructions (Optional)" name="notes">
            <UTextarea
              v-model="deliveryDetails.notes"
              :rows="2"
              placeholder="Gate code, floor number, or call instructions..."
              class="w-full"
            />
          </UFormField>
        </section>
        <!-- Step 2 & 3: Delivery Speed & Payment Method -->
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <!-- Delivery Method -->
          <section class="space-y-3.5 rounded-3xl border border-default bg-default p-5 shadow-2xs">
            <div class="flex items-center gap-2.5">
              <span
                class="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-extrabold text-white"
              >
                2
              </span>
              <h3 class="text-base font-extrabold text-highlighted">Delivery Speed</h3>
            </div>

            <div class="space-y-2.5">
              <button
                v-for="opt in deliveryOpts"
                :key="opt.value"
                type="button"
                class="flex min-h-16 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 text-left transition"
                :class="
                  deliveryMethod === opt.value
                    ? 'border-primary bg-primary/10 shadow-2xs'
                    : 'border-default hover:border-primary/40'
                "
                @click="deliveryMethod = opt.value"
              >
                <div class="flex min-w-0 items-center gap-3">
                  <UIcon
                    :name="
                      deliveryMethod === opt.value
                        ? 'i-mdi-radiobox-marked'
                        : 'i-mdi-radiobox-blank'
                    "
                    class="size-5 shrink-0"
                    :class="deliveryMethod === opt.value ? 'text-primary' : 'text-muted'"
                  />
                  <div class="min-w-0">
                    <div class="text-sm font-extrabold text-highlighted">{{ opt.label }}</div>
                    <div class="text-xs text-muted">
                      {{ opt.caption }}
                      <span v-if="deliveryDetails.state" class="font-bold text-primary">
                        •
                        {{
                          (opt.value === 'express' ? expressQuote : standardQuote).perSeller
                            .map(p => p.label)
                            .join(', ')
                        }}
                      </span>
                    </div>
                  </div>
                </div>

                <span class="shrink-0 text-xs font-extrabold text-success">
                  {{ opt.charge === 0 ? 'Free' : formatPrice(opt.charge) }}
                </span>
              </button>
            </div>
          </section>

          <!-- Payment Method -->
          <section class="space-y-3.5 rounded-3xl border border-default bg-default p-5 shadow-2xs">
            <div class="flex items-center gap-2.5">
              <span
                class="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-extrabold text-white"
              >
                3
              </span>
              <h3 class="text-base font-extrabold text-highlighted">Payment Method</h3>
            </div>

            <div class="space-y-2.5">
              <button
                v-for="opt in paymentOpts"
                :key="opt.value"
                type="button"
                :disabled="opt.disable"
                class="flex min-h-16 w-full items-center gap-3 rounded-2xl border p-4 text-left transition"
                :class="
                  paymentMethod === opt.value
                    ? 'border-primary bg-primary/10 shadow-2xs'
                    : opt.disable
                      ? 'cursor-not-allowed border-default opacity-55'
                      : 'cursor-pointer border-default hover:border-primary/40'
                "
                @click="!opt.disable && (paymentMethod = opt.value)"
              >
                <UIcon
                  :name="
                    paymentMethod === opt.value ? 'i-mdi-radiobox-marked' : 'i-mdi-radiobox-blank'
                  "
                  class="size-5 shrink-0"
                  :class="paymentMethod === opt.value ? 'text-primary' : 'text-muted'"
                />
                <div class="min-w-0">
                  <div class="text-sm font-extrabold text-highlighted">{{ opt.label }}</div>
                  <div class="text-xs text-muted">{{ opt.caption }}</div>
                </div>
              </button>
            </div>
          </section>
        </div>
      </div>
      <!-- RIGHT COLUMN (4 cols): Sticky Payment Summary & Inline Items Preview -->
      <aside class="lg:sticky lg:top-22 lg:col-span-4">
        <div class="space-y-5 rounded-3xl border border-default bg-default p-6 shadow-md sm:p-7">
          <div class="flex items-center justify-between border-b border-default pb-4">
            <h2 class="text-lg font-extrabold text-highlighted">Order Summary</h2>
            <UButton
              type="button"
              size="xs"
              color="primary"
              variant="soft"
              :icon="showOrderItems ? 'i-mdi-chevron-up' : 'i-mdi-chevron-down'"
              :label="`${cartLength} ${cartLength === 1 ? 'item' : 'items'}`"
              class="min-h-8 rounded-full px-3 font-extrabold"
              @click="showOrderItems = !showOrderItems"
            />
          </div>

          <!-- Inline Collapsible Cart Preview (No modal needed) -->
          <div
            v-if="showOrderItems"
            class="max-h-56 space-y-2.5 overflow-y-auto rounded-2xl border border-default bg-elevated/35 p-3"
          >
            <div
              v-for="cItem in cartItems"
              :key="cItem.cart_key || cItem.item_id"
              class="flex items-center gap-2.5 text-xs"
            >
              <img
                :src="cItem.images?.[0] || '/store/bg-1.jpg'"
                :alt="cItem.name"
                class="size-10 shrink-0 rounded-xl border border-default bg-white object-contain p-0.5"
              />
              <div class="min-w-0 flex-1">
                <div class="truncate font-bold text-highlighted">{{ cItem.name }}</div>
                <div class="text-[11px] text-muted">
                  {{ cItem.qty }} × {{ formatPrice(cItem.price) }}
                </div>
              </div>
              <span class="shrink-0 font-extrabold text-highlighted">
                {{ formatPrice(cItem.price * cItem.qty) }}
              </span>
            </div>
          </div>

          <div class="space-y-3 text-sm">
            <div class="flex items-center justify-between">
              <span class="text-muted">Items Subtotal ({{ cartLength }})</span>
              <span class="font-bold text-highlighted">{{ formatPrice(cartTotal) }}</span>
            </div>

            <div class="flex items-center justify-between">
              <span class="text-muted">
                {{ deliveryMethod === 'express' ? 'Express Delivery' : 'Standard Delivery' }}
              </span>
              <span class="font-bold text-highlighted">
                {{ deliveryCharge === 0 ? 'Free' : formatPrice(deliveryCharge) }}
              </span>
            </div>
          </div>

          <USeparator />

          <div class="flex items-baseline justify-between">
            <span class="text-base font-extrabold text-highlighted">Total to Pay</span>
            <span class="text-2xl font-extrabold text-primary">
              {{ formatPrice(totalAmountToPay) }}
            </span>
          </div>

          <UButton
            type="submit"
            block
            size="xl"
            color="primary"
            variant="solid"
            icon="i-mdi-shield-lock"
            :label="`Pay ${formatPrice(totalAmountToPay)}`"
            :loading="isProcessingPayment"
            :disabled="isProcessingPayment"
            class="min-h-13 rounded-full font-extrabold shadow-sm"
          />

          <div class="flex items-center gap-2 rounded-2xl bg-elevated/40 p-3.5 text-xs text-muted">
            <UIcon name="i-mdi-shield-check-outline" class="size-4 shrink-0 text-primary" />
            <span>Protected by 6-digit PIN delivery escrow</span>
          </div>
        </div>
      </aside>
      <!-- Fixed Mobile Bottom Pay Dock (Positioned cleanly above the h-17 mobile nav dock) -->
      <div
        class="fixed inset-x-0 bottom-17 z-30 border-t border-default bg-default/95 px-4 py-3 shadow-lg backdrop-blur-md md:bottom-0 lg:hidden"
      >
        <div class="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div>
            <div class="text-[11px] font-semibold text-muted">Total to Pay</div>
            <div class="text-lg font-extrabold text-primary">{{
              formatPrice(totalAmountToPay)
            }}</div>
          </div>

          <UButton
            type="submit"
            size="lg"
            color="primary"
            variant="solid"
            icon="i-mdi-shield-lock"
            :label="`Pay ${formatPrice(totalAmountToPay)}`"
            :loading="isProcessingPayment"
            :disabled="isProcessingPayment"
            class="min-h-12 rounded-full px-6 font-extrabold shadow-xs"
          />
        </div>
      </div>
    </UForm>

    <!-- Empty Cart Fallback -->
    <LazyCartsEmptyCart v-else-if="cartLength === 0" />
  </div>
</template>
