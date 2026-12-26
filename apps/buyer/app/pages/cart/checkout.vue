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
const longCartOpen = ref(false)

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
  title: () => `Checkout (${cartLength.value})`,
  ogTitle: () => 'Checkout'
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

// Fetch real per-km quotes for same-state Express packages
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
    charge: standardQuote.value.totalDeliveryFee
  },
  {
    value: 'express' as DeliveryType,
    label: 'Urgent Express Delivery',
    caption:
      totalExpressDistanceKm.value != null
        ? `Same-Day Road Dispatch (~${totalExpressDistanceKm.value} km)`
        : 'Same-Day / Priority Dispatch',
    charge: expressQuote.value.totalDeliveryFee
  }
])

const paymentOpts = [
  {
    value: 'flutterwave',
    label: 'Online Payment',
    caption: 'Instant payment via Flutterwave',
    disable: false
  },
  {
    value: 'ondelivery',
    label: 'Pay on Delivery',
    caption: 'Make payment upon delivery',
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
  { label: 'Home', to: '/' },
  { label: 'Cart', to: '/cart' },
  { label: 'Checkout', to: '/cart/checkout' }
]

async function handleCheckoutSubmit() {
  if (cartItems.value.length === 0) {
    toast.add({ title: 'Your cart is empty', color: 'warning', icon: 'i-mdi-cart-outline' })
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
  <div class="mx-auto max-w-7xl p-4 sm:p-6">
    <!-- Loading State -->
    <div v-if="isLoading" class="flex min-h-[60dvh] items-center justify-center">
      <UIcon name="i-mdi-loading" class="size-12 animate-spin text-accent" />
    </div>

    <!-- Active Checkout -->
    <div v-else-if="cartLength" class="space-y-4">
      <div class="hidden rounded-2xl border border-default bg-default px-4 py-3 sm:block">
        <UBreadcrumb :items="breadcrumbs" />
      </div>

      <UForm
        :schema="checkoutFormSchema"
        :state="deliveryDetails"
        class="grid grid-cols-1 items-start gap-4 lg:grid-cols-12"
        @submit="handleCheckoutSubmit"
      >
        <!-- Left Column: Shipping + Methods (8 cols) -->
        <div class="space-y-4 lg:col-span-8">
          <div class="space-y-4 rounded-2xl border border-default bg-default p-4 sm:p-6">
            <div class="flex items-center justify-between border-b border-default pb-3">
              <h2 class="text-base font-bold text-highlighted">Shipping Address</h2>
              <UButton
                type="button"
                size="sm"
                color="secondary"
                variant="solid"
                icon="i-mdi-magnify-expand"
                label="View Cart"
                class="rounded-full"
                @click="longCartOpen = true"
              />
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <UFormField label="Full Name *" name="fullName">
                <UInput
                  v-model="deliveryDetails.fullName"
                  placeholder="Enter full name"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Phone Number *" name="phoneNumber">
                <UInput
                  v-model="deliveryDetails.phoneNumber"
                  type="tel"
                  placeholder="Enter phone number"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="State *" name="state">
                <USelectMenu
                  v-model="deliveryDetails.state"
                  :items="stateItems"
                  placeholder="Select state"
                  :loading="statesStatus === 'pending'"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="City / LGA *" name="city">
                <USelectMenu
                  v-model="deliveryDetails.city"
                  :items="ngLocations.combined"
                  icon="i-mdi-map-marker-outline"
                  :placeholder="
                    deliveryDetails.state ? 'Search or select city / LGA' : 'Select state first'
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
                placeholder="House number, street name, or landmark"
                class="w-full"
              />
            </UFormField>

            <!-- Exact Drop-Off GPS Pin for Trove Riders -->
            <div class="flex items-center justify-between rounded-xl border border-default p-3.5">
              <div class="min-w-0">
                <div class="text-xs font-bold text-highlighted">Exact Drop-Off GPS Pin</div>
                <div class="truncate text-[11px] text-muted">
                  {{
                    dropoffLat != null && dropoffLng != null
                      ? `${dropoffLat}, ${dropoffLng}`
                      : 'Optional — helps Trove Riders calculate exact distance & find your door'
                  }}
                </div>
              </div>
              <UButton
                type="button"
                size="xs"
                color="primary"
                variant="outline"
                icon="i-mdi-crosshairs-gps"
                :label="dropoffLat != null ? 'Update Pin' : 'Pin GPS'"
                class="rounded-full"
                :loading="isLocatingGps"
                @click="captureDropoffGps"
              />
            </div>

            <UFormField label="Delivery Notes (Optional)" name="notes">
              <UTextarea
                v-model="deliveryDetails.notes"
                :rows="2"
                placeholder="Any special delivery instructions..."
                class="w-full"
              />
            </UFormField>
          </div>
          <!-- Delivery & Payment Method Cards -->
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div class="space-y-3 rounded-2xl border border-default bg-default p-4 sm:p-5">
              <h3 class="text-base font-bold text-highlighted">Delivery Method</h3>

              <div class="space-y-2.5">
                <button
                  v-for="opt in deliveryOpts"
                  :key="opt.value"
                  type="button"
                  class="flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition"
                  :class="
                    deliveryMethod === opt.value
                      ? 'border-primary bg-primary/10'
                      : 'border-default hover:border-primary/40'
                  "
                  @click="deliveryMethod = opt.value"
                >
                  <div class="flex items-center gap-3">
                    <UIcon
                      :name="
                        deliveryMethod === opt.value
                          ? 'i-mdi-radiobox-marked'
                          : 'i-mdi-radiobox-blank'
                      "
                      class="size-5 shrink-0"
                      :class="deliveryMethod === opt.value ? 'text-primary' : 'text-muted'"
                    />
                    <div>
                      <div class="text-sm font-semibold text-highlighted">{{ opt.label }}</div>
                      <div class="text-xs text-muted">
                        {{ opt.caption }}
                        <span v-if="deliveryDetails.state" class="font-medium text-primary">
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
                  <span class="text-xs font-bold text-success">
                    {{ opt.charge === 0 ? 'Free' : formatPrice(opt.charge) }}
                  </span>
                </button>
              </div>
            </div>

            <div class="space-y-3 rounded-2xl border border-default bg-default p-4 sm:p-5">
              <h3 class="text-base font-bold text-highlighted">Payment Method</h3>

              <div class="space-y-2.5">
                <button
                  v-for="opt in paymentOpts"
                  :key="opt.value"
                  type="button"
                  :disabled="opt.disable"
                  class="flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition"
                  :class="
                    paymentMethod === opt.value
                      ? 'border-muted/30 bg-muted'
                      : opt.disable
                        ? 'border-muted/30 cursor-not-allowed!'
                        : 'hover:border-muted/40'
                  "
                  @click="paymentMethod = opt.value"
                >
                  <UIcon
                    :name="
                      paymentMethod === opt.value ? 'i-mdi-radiobox-marked' : 'i-mdi-radiobox-blank'
                    "
                    class="size-5 shrink-0"
                    :class="paymentMethod === opt.value ? 'text-primary' : 'text-muted'"
                  />
                  <div>
                    <div class="text-sm font-semibold text-highlighted">{{ opt.label }}</div>
                    <div class="text-xs text-muted">{{ opt.caption }}</div>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Right Column: Payment Summary (4 cols) -->
        <div
          class="space-y-4 rounded-2xl border border-default bg-default p-4 sm:p-6 lg:sticky lg:top-20 lg:col-span-4"
        >
          <h2 class="border-b border-default pb-3 text-base font-bold text-highlighted">
            Payment Details
          </h2>

          <div class="space-y-2.5 border-b border-default pb-4 text-sm">
            <div class="flex items-center justify-between">
              <span class="text-muted">Items Total ({{ cartLength }})</span>
              <span class="font-semibold text-highlighted">{{ formatPrice(cartTotal) }}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-muted">Delivery Fee</span>
              <span class="font-semibold text-highlighted">
                {{ deliveryCharge === 0 ? 'Free' : formatPrice(deliveryCharge) }}
              </span>
            </div>
          </div>

          <div class="flex items-center justify-between">
            <span class="text-base font-bold text-highlighted">Total to Pay</span>
            <span class="text-xl font-extrabold text-success">
              {{ formatPrice(totalAmountToPay) }}
            </span>
          </div>

          <UButton
            type="submit"
            block
            size="lg"
            color="primary"
            variant="solid"
            icon="i-mdi-shield-lock"
            :label="`Pay ${formatPrice(totalAmountToPay)}`"
            :loading="isProcessingPayment"
            :disabled="isProcessingPayment"
            class="rounded-full font-bold"
          />
        </div>
      </UForm>

      <LazyViewsViewedItem />
    </div>

    <!-- Empty Cart Fallback -->
    <LazyCartsEmptyCart v-else-if="cartLength === 0" />

    <!-- Expanded Cart Modal -->
    <UModal v-model:open="longCartOpen" :title="`Cart (${cartLength})`">
      <template #body>
        <LazyCartsViewLongCart @close="longCartOpen = false" />
      </template>
    </UModal>
  </div>
</template>
