<script setup lang="ts">
definePageMeta({
  middleware: ['auth', 'reset-page-title']
})

const supabase = useSupabaseClient<Database>()
const { profile } = useUserProfile()
const { userEmail } = storeToRefs(useUserStore())
const { pay, closeModal } = useFlutterwave()
const formatPrice = (price: number) => usePriceFormatter(price)

const config = useRuntimeConfig()
const apiBase = computed(() => {
  const pub = config.public as Record<string, unknown>
  const raw = String(pub.apiBaseUrl || pub.buyerUrl || '').replace(/\/$/, '')
  return raw && !raw.includes('localhost') ? raw : ''
})

const { kitchenBag, clearBag, removeBagItem } = useKitchenBag()

const sellerId = computed(() => kitchenBag.value[0]?.sellerId ?? '')
const kitchenName = computed(() => kitchenBag.value[0]?.kitchenName ?? 'Trove Kitchen')
const kitchenState = computed(() => kitchenBag.value[0]?.kitchenState ?? '')
const kitchenCity = computed(() => kitchenBag.value[0]?.kitchenCity ?? '')
const hasPreorderItems = computed(() => kitchenBag.value.some(i => i.orderType === 'preorder'))

const { data: ngLocations, status: locationsStatus } = await useGetNgLocations(kitchenState)

const deliverySpeed = ref<'standard' | 'express'>('standard')
const scheduledDateTime = ref('')
const isPaying = ref(false)
const completedOrder = ref<{ orderNumber: string; deliveryPin: string } | null>(null)

const dropoffLat = ref<number | null>(null)
const dropoffLng = ref<number | null>(null)
const isLocatingGps = ref(false)

const { getNativePosition, triggerHaptic } = useNativeBridge()

async function captureDropoffGps() {
  isLocatingGps.value = true
  try {
    const pos = await getNativePosition()
    if (!pos) {
      notify({
        message: 'Could not read GPS location — please allow location permission',
        type: 'warning'
      })
      return
    }

    const lat = Number(pos.lat.toFixed(6))
    const lng = Number(pos.lng.toFixed(6))

    if (lat < 4 || lat > 14 || lng < 2.5 || lng > 15) {
      notify({
        message: 'Device GPS is outside Nigeria — using City/LGA distance estimate instead',
        type: 'info',
        icon: 'i-mdi-map-marker-outline'
      })
      return
    }

    dropoffLat.value = lat
    dropoffLng.value = lng
    lastPinnedAddressLabel.value = deliveryDetails.streetAddress.trim()
    await triggerHaptic('medium')
    notify({
      message: 'Exact delivery GPS pin captured!',
      type: 'positive',
      icon: 'i-mdi-crosshairs-gps'
    })
  } finally {
    isLocatingGps.value = false
  }
}

const deliveryDetails = reactive({
  fullName: profile.value?.full_name ?? '',
  email: profile.value?.email || userEmail.value || '',
  phoneNumber: profile.value?.phone_number ?? '',
  state: kitchenState.value || profile.value?.state || '',
  city:
    profile.value?.state &&
    kitchenState.value &&
    profile.value.state.toLowerCase() === kitchenState.value.toLowerCase()
      ? profile.value.city || kitchenCity.value || ''
      : kitchenCity.value || '',
  streetAddress:
    profile.value?.state &&
    kitchenState.value &&
    profile.value.state.toLowerCase() === kitchenState.value.toLowerCase()
      ? profile.value.address || ''
      : '',
  notes: ''
})

watch(kitchenState, st => {
  if (st) {
    deliveryDetails.state = st
  }
})

watch(kitchenCity, ct => {
  if (ct && !deliveryDetails.city) {
    deliveryDetails.city = ct
  }
})

const debouncedStreetAddress = ref(deliveryDetails.streetAddress.trim())
let streetQuoteTimer: ReturnType<typeof setTimeout> | null = null

const lastPinnedAddressLabel = ref('')

watch(
  () => deliveryDetails.streetAddress,
  val => {
    const trimmed = val.trim()
    if (!trimmed || (lastPinnedAddressLabel.value && trimmed !== lastPinnedAddressLabel.value)) {
      dropoffLat.value = null
      dropoffLng.value = null
      lastPinnedAddressLabel.value = ''
    }
    if (streetQuoteTimer) {
      clearTimeout(streetQuoteTimer)
    }
    streetQuoteTimer = setTimeout(() => {
      debouncedStreetAddress.value = trimmed
    }, 500)
  }
)

watch(
  profile,
  p => {
    if (!p) {
      return
    }
    if (!deliveryDetails.fullName && p.full_name) {
      deliveryDetails.fullName = p.full_name
    }
    if (!deliveryDetails.email && (p.email || userEmail.value)) {
      deliveryDetails.email = p.email || userEmail.value
    }
    if (!deliveryDetails.phoneNumber && p.phone_number) {
      deliveryDetails.phoneNumber = p.phone_number
    }

    const sameStateAsKitchen =
      !kitchenState.value ||
      (p.state ?? '').trim().toLowerCase() === kitchenState.value.trim().toLowerCase()

    if (sameStateAsKitchen) {
      if (!deliveryDetails.state && p.state) {
        deliveryDetails.state = p.state
      }
      if (!deliveryDetails.city && p.city) {
        deliveryDetails.city = p.city
      }
      if (!deliveryDetails.streetAddress && p.address) {
        deliveryDetails.streetAddress = p.address
        debouncedStreetAddress.value = p.address.trim()
      }
    }
  },
  { immediate: true }
)

const quoteCity = computed(() => deliveryDetails.city)

const {
  data: distanceQuote,
  status: quoteStatus,
  refresh: refreshDistanceQuote
} = await useAsyncData(
  () =>
    `kitchen-distance-quote-${sellerId.value}-${deliveryDetails.state}-${quoteCity.value}-${debouncedStreetAddress.value}-${dropoffLat.value ?? ''}-${dropoffLng.value ?? ''}`,
  async () => {
    const fallback = {
      distanceKm: null as number | null,
      durationMinutes: null as number | null,
      withinRadius: true,
      maxRadiusKm: 25,
      standardFee: 1500,
      expressFee: 2500
    }
    if (!sellerId.value) {
      return fallback
    }

    try {
      const quoteEndpoint = useApiUrl('/api/logistics/quote')
      const res = await $fetch<{
        distanceKm?: number | null
        durationMinutes?: number | null
        withinRadius?: boolean
        maxRadiusKm?: number
        standardFee?: number
        expressFee?: number
      }>(quoteEndpoint, {
        method: 'POST',
        body: {
          vertical: 'kitchen',
          sellerId: sellerId.value,
          dropoffLat: dropoffLat.value,
          dropoffLng: dropoffLng.value,
          dropoffAddress: debouncedStreetAddress.value,
          dropoffCity: quoteCity.value,
          dropoffState: deliveryDetails.state
        }
      })

      const std = Number(res?.standardFee)
      const exp = Number(res?.expressFee)
      if (!Number.isFinite(std) || !Number.isFinite(exp)) {
        return fallback
      }

      return {
        distanceKm: res?.distanceKm ?? null,
        durationMinutes: res?.durationMinutes ?? null,
        withinRadius: res?.withinRadius ?? true,
        maxRadiusKm: Number(res?.maxRadiusKm ?? 25),
        standardFee: std,
        expressFee: exp
      }
    } catch {
      return fallback
    }
  },
  {
    default: () => ({
      distanceKm: null,
      durationMinutes: null,
      withinRadius: true,
      maxRadiusKm: 25,
      standardFee: 1500,
      expressFee: 2500
    }),
    watch: [sellerId, quoteCity, debouncedStreetAddress, dropoffLat, dropoffLng]
  }
)

let settingsChannel: ReturnType<typeof supabase.channel> | null = null

onMounted(() => {
  settingsChannel = supabase
    .channel('kitchen-checkout-settings-live')
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'platform_settings',
        filter: 'id=eq.1'
      },
      () => {
        refreshDistanceQuote()
      }
    )
    .subscribe()
})

onBeforeUnmount(() => {
  if (settingsChannel) {
    supabase.removeChannel(settingsChannel)
  }
})

const isWithinDeliveryRadius = computed(() => distanceQuote.value?.withinRadius ?? true)

const foodSubtotal = computed(() =>
  kitchenBag.value.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)
)
const packagingTotal = computed(() => kitchenBag.value.reduce((sum, i) => sum + i.packagingFee, 0))
const deliveryFee = computed(() => {
  const raw =
    deliverySpeed.value === 'express'
      ? Number(distanceQuote.value?.expressFee ?? 2500)
      : Number(distanceQuote.value?.standardFee ?? 1500)
  return Number.isFinite(raw) ? raw : deliverySpeed.value === 'express' ? 2500 : 1500
})

const totalAmountToPay = computed(
  () => foodSubtotal.value + packagingTotal.value + deliveryFee.value
)

async function copyDeliveryPin() {
  if (!import.meta.client || !completedOrder.value?.deliveryPin) {
    return
  }
  await navigator.clipboard.writeText(completedOrder.value.deliveryPin)
  notify({
    message: '6-digit delivery PIN copied!',
    type: 'positive',
    icon: 'i-mdi-content-copy'
  })
}

async function handleKitchenCheckout() {
  if (kitchenBag.value.length === 0) {
    return
  }

  if (
    !deliveryDetails.fullName.trim() ||
    !deliveryDetails.phoneNumber.trim() ||
    !deliveryDetails.state ||
    !deliveryDetails.city ||
    !deliveryDetails.streetAddress.trim()
  ) {
    notify({
      message: 'Please complete all required delivery address fields',
      type: 'warning',
      icon: 'i-mdi-alert-circle-outline'
    })
    return
  }

  if (!isWithinDeliveryRadius.value) {
    notify({
      message: `Your location (${distanceQuote.value?.distanceKm} km) exceeds ${kitchenName.value}'s ${distanceQuote.value?.maxRadiusKm} km hot-food delivery radius`,
      type: 'negative',
      icon: 'i-mdi-map-marker-alert-outline'
    })
    return
  }

  if (hasPreorderItems.value && !scheduledDateTime.value) {
    notify({
      message: 'Please choose your scheduled delivery date & time for pre-order items',
      type: 'warning',
      icon: 'i-mdi-calendar-clock-outline'
    })
    return
  }

  if (hasPreorderItems.value) {
    const parsedSchedule = scheduledDateTime.value ? new Date(scheduledDateTime.value) : null
    if (!parsedSchedule || Number.isNaN(parsedSchedule.getTime())) {
      notify({
        message: 'Please choose a valid scheduled delivery date & time for pre-order items',
        type: 'warning',
        icon: 'i-mdi-calendar-clock-outline'
      })
      return
    }
  }

  isPaying.value = true
  const txRef = `TROVE-KIT-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`

  try {
    await pay({
      tx_ref: txRef,
      amount: totalAmountToPay.value,
      currency: 'NGN',
      customerEmail: deliveryDetails.email,
      customerPhone: deliveryDetails.phoneNumber,
      customerName: deliveryDetails.fullName,
      title: `Trove Kitchen — ${kitchenName.value}`,
      description: `Order from ${kitchenName.value}`,
      onSuccess: async (response: { transaction_id?: string | number; status?: string }) => {
        try {
          const verified = await $fetch<{
            status: string
            orderNumber: string
            deliveryPin: string
          }>(useApiUrl('/api/kitchen/verify-payment'), {
            method: 'POST',
            body: {
              transaction_id: response.transaction_id,
              tx_ref: txRef,
              delivery_speed: deliverySpeed.value,
              dropoff_lat: dropoffLat.value,
              dropoff_lng: dropoffLng.value,
              scheduled_for: hasPreorderItems.value
                ? new Date(scheduledDateTime.value).toISOString()
                : null,
              shipping: {
                fullName: deliveryDetails.fullName.trim(),
                email: deliveryDetails.email.trim(),
                phone: deliveryDetails.phoneNumber.trim(),
                state: deliveryDetails.state,
                city: deliveryDetails.city,
                streetAddress: deliveryDetails.streetAddress.trim(),
                notes: deliveryDetails.notes.trim()
              },
              items: kitchenBag.value.map(i => ({
                dishId: i.dishId,
                quantity: i.quantity,
                selectedModifiers: i.selectedModifiers,
                selectedPackagingId: i.selectedPackaging?.id ?? null,
                specialInstructions: i.specialInstructions
              }))
            }
          })

          closeModal()
          clearBag()

          completedOrder.value = {
            orderNumber: verified.orderNumber,
            deliveryPin: verified.deliveryPin
          }
          notify({
            message: 'Kitchen order confirmed!',
            type: 'positive',
            icon: 'i-mdi-check-circle-outline'
          })
        } catch (error) {
          notify({
            message: error instanceof Error ? error.message : 'Payment verification failed',
            type: 'negative'
          })
        } finally {
          isPaying.value = false
        }
      },
      onClose: () => {
        isPaying.value = false
      }
    })
  } catch (error) {
    isPaying.value = false
    notify({
      message: error instanceof Error ? error.message : 'Could not initiate payment',
      type: 'negative'
    })
  }
}

useHead({ title: 'Kitchen Checkout — Trove Kitchen' })
</script>
<template>
  <div class="mx-auto max-w-6xl space-y-6 px-4 py-5 pb-32 sm:px-6 lg:pb-12">
    <!-- Top Header & Back Strip -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="space-y-0.5">
        <p class="text-[11px] font-extrabold tracking-widest text-warning uppercase">
          TROVE KITCHEN CHECKOUT
        </p>
        <h1
          class="font-display text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl"
        >
          Complete Your Meal Order
        </h1>
      </div>

      <UButton
        to="/kitchen"
        size="md"
        color="neutral"
        variant="outline"
        icon="i-mdi-arrow-left"
        label="Back to Menu"
        class="min-h-10 rounded-full px-4 font-bold"
      />
    </div>

    <!-- Order Confirmation Receipt -->
    <div
      v-if="completedOrder"
      class="mx-auto max-w-lg space-y-5 rounded-3xl border border-success/40 bg-default p-6 text-center shadow-md sm:p-8"
    >
      <span class="mx-auto grid size-16 place-items-center rounded-3xl bg-success/10 text-success">
        <UIcon name="i-mdi-check-circle-outline" class="size-9" />
      </span>

      <div class="space-y-1">
        <h2 class="text-2xl font-extrabold text-highlighted">Order Sent to Kitchen!</h2>
        <p class="text-xs text-muted sm:text-sm">
          Order <strong class="text-highlighted">{{ completedOrder.orderNumber }}</strong> has been
          received by <strong>{{ kitchenName }}</strong> and will be dispatched via Trove Rider.
        </p>
      </div>

      <div class="space-y-2 rounded-3xl border border-warning/35 bg-warning/10 p-5">
        <div class="text-[11px] font-extrabold tracking-wider text-warning uppercase">
          Your 6-Digit Rider Delivery PIN
        </div>
        <div class="font-mono text-3xl font-extrabold tracking-widest text-highlighted sm:text-4xl">
          {{ completedOrder.deliveryPin }}
        </div>
        <p class="text-[11px] text-muted">
          Share this PIN with your Trove Rider only after your meal arrives safely.
        </p>
        <UButton
          size="sm"
          color="warning"
          variant="soft"
          icon="i-mdi-content-copy"
          label="Copy PIN"
          class="mt-1 min-h-9 rounded-full px-4 font-bold"
          @click="copyDeliveryPin"
        />
      </div>

      <div class="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
        <UButton
          to="/users/orders/kitchen-orders"
          size="lg"
          color="warning"
          variant="solid"
          icon="i-mdi-pot-steam-outline"
          label="Track Meal Order"
          class="min-h-11 rounded-full px-6 font-extrabold"
        />
        <UButton
          to="/kitchen"
          size="lg"
          color="neutral"
          variant="outline"
          label="Browse More Kitchens"
          class="min-h-11 rounded-full px-6 font-bold"
        />
      </div>
    </div>

    <!-- Empty Bag State -->
    <div
      v-else-if="kitchenBag.length === 0"
      class="flex flex-col items-center justify-center gap-3 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-2xs"
    >
      <span class="grid size-16 place-items-center rounded-3xl bg-warning/10 text-warning">
        <UIcon name="i-mdi-silverware-fork-knife" class="size-8" />
      </span>
      <h2 class="text-xl font-extrabold text-highlighted">Your Kitchen Bag is empty</h2>
      <p class="max-w-sm text-xs text-muted sm:text-sm">
        Browse fresh meals, grills, and event platters from local kitchens to start an order.
      </p>
      <UButton
        to="/kitchen"
        size="lg"
        color="warning"
        label="Browse Trove Kitchen"
        class="mt-1 min-h-11 rounded-full px-7 font-extrabold"
      />
    </div>
    <!-- Checkout Form & Summary -->
    <div v-else class="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
      <!-- Left: Delivery Address & Speed (7 cols) -->
      <div class="space-y-5 lg:col-span-7">
        <section
          class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-2xs sm:p-7"
        >
          <div
            class="flex flex-wrap items-center justify-between gap-2 border-b border-default pb-4"
          >
            <div class="flex items-center gap-3">
              <span
                class="grid size-8 shrink-0 place-items-center rounded-full bg-warning text-xs font-extrabold text-white"
              >
                1
              </span>
              <div>
                <h2 class="text-base font-extrabold text-highlighted sm:text-lg">
                  Delivery Destination
                </h2>
                <p class="text-xs text-muted">Hot-box dispatch to your door</p>
              </div>
            </div>

            <UBadge
              v-if="kitchenState"
              color="warning"
              variant="subtle"
              size="sm"
              :label="`${kitchenState} (Up to ${distanceQuote.maxRadiusKm} km)`"
              class="rounded-full font-bold"
            />
          </div>

          <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <UFormField label="Recipient Full Name *">
              <UInput v-model="deliveryDetails.fullName" size="lg" class="w-full" />
            </UFormField>

            <UFormField label="Phone Number *">
              <UInput
                v-model="deliveryDetails.phoneNumber"
                size="lg"
                type="tel"
                placeholder="+234..."
                class="w-full"
              />
            </UFormField>

            <UFormField label="State (Kitchen Zone)">
              <UInput v-model="deliveryDetails.state" size="lg" disabled class="w-full" />
            </UFormField>

            <UFormField label="City / Area *">
              <USelectMenu
                v-model="deliveryDetails.city"
                size="lg"
                :items="ngLocations.combined"
                :loading="locationsStatus === 'pending'"
                placeholder="Select city / area"
                class="w-full"
              />
            </UFormField>
          </div>

          <UFormField label="Street Address & Landmark *">
            <AddressPinAutocomplete
              v-model="deliveryDetails.streetAddress"
              :city="deliveryDetails.city"
              :state="deliveryDetails.state"
              @select-coords="
                coords => {
                  dropoffLat = coords.lat
                  dropoffLng = coords.lng
                  lastPinnedAddressLabel = coords.label
                }
              "
            />
          </UFormField>

          <!-- Exact Drop-Off GPS Pin -->
          <div
            class="flex flex-col justify-between gap-3 rounded-2xl border border-default bg-elevated/40 p-4 sm:flex-row sm:items-center"
          >
            <div class="flex min-w-0 items-center gap-3">
              <span
                class="grid size-10 shrink-0 place-items-center rounded-2xl bg-warning/15 text-warning"
              >
                <UIcon name="i-mdi-crosshairs-gps" class="size-5" />
              </span>
              <div class="min-w-0">
                <div class="text-xs font-extrabold text-highlighted">Exact Drop-Off GPS Pin</div>
                <div class="truncate text-[11px] text-muted">
                  {{
                    dropoffLat != null && dropoffLng != null
                      ? `Pinned: ${dropoffLat}, ${dropoffLng}`
                      : 'Pin your exact door location for accurate road-distance pricing'
                  }}
                </div>
              </div>
            </div>

            <UButton
              type="button"
              size="md"
              color="warning"
              variant="soft"
              icon="i-mdi-map-marker-radius-outline"
              :label="dropoffLat != null ? 'Update GPS Pin' : 'Capture GPS Pin'"
              class="min-h-10 shrink-0 rounded-full px-4 font-bold"
              :loading="isLocatingGps"
              @click="captureDropoffGps"
            />
          </div>

          <UFormField v-if="hasPreorderItems" label="Scheduled Pre-Order Delivery Date & Time *">
            <UInput v-model="scheduledDateTime" size="lg" type="datetime-local" class="w-full" />
          </UFormField>

          <UFormField label="Rider Drop-Off Instructions (Optional)">
            <UTextarea
              v-model="deliveryDetails.notes"
              :rows="2"
              placeholder="Gate code, call upon arrival, floor number..."
              class="w-full"
            />
          </UFormField>
        </section>
        <!-- Step 2: Trove Rider Speed & Live Distance Quote -->
        <section
          class="space-y-3.5 rounded-3xl border border-default bg-default p-5 shadow-2xs sm:p-7"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-3">
              <span
                class="grid size-8 shrink-0 place-items-center rounded-full bg-warning text-xs font-extrabold text-white"
              >
                2
              </span>
              <h2 class="text-base font-extrabold text-highlighted sm:text-lg">
                Trove Rider Dispatch Speed
              </h2>
            </div>

            <UBadge
              v-if="quoteStatus === 'pending'"
              color="neutral"
              variant="subtle"
              size="xs"
              label="Calculating distance..."
              class="rounded-full font-bold"
            />
            <UBadge
              v-else-if="distanceQuote.distanceKm != null"
              :color="isWithinDeliveryRadius ? 'info' : 'error'"
              variant="subtle"
              size="xs"
              icon="i-mdi-map-marker-distance"
              :label="`${distanceQuote.distanceKm} km${distanceQuote.durationMinutes ? ` • ~${distanceQuote.durationMinutes} mins` : ''}`"
              class="rounded-full font-bold"
            />
          </div>

          <div
            v-if="!isWithinDeliveryRadius"
            class="rounded-2xl border border-error/40 bg-error/10 p-3.5 text-xs text-error"
          >
            Your delivery location is <strong>{{ distanceQuote.distanceKm }} km</strong> away, which
            exceeds <strong>{{ kitchenName }}</strong>'s
            <strong>{{ distanceQuote.maxRadiusKm }} km</strong> hot-food delivery radius.
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              class="flex min-h-18 cursor-pointer flex-col justify-between gap-1 rounded-2xl border p-4 text-left transition"
              :class="
                deliverySpeed === 'standard'
                  ? 'border-warning bg-warning/10 text-highlighted shadow-2xs'
                  : 'border-default text-default hover:border-warning/40'
              "
              @click="deliverySpeed = 'standard'"
            >
              <div class="flex items-center justify-between text-xs font-extrabold">
                <span class="flex items-center gap-1.5">
                  <UIcon
                    :name="
                      deliverySpeed === 'standard'
                        ? 'i-mdi-radiobox-marked'
                        : 'i-mdi-radiobox-blank'
                    "
                    class="size-4.5"
                    :class="deliverySpeed === 'standard' ? 'text-warning' : 'text-muted'"
                  />
                  <span>Standard Trove Rider</span>
                </span>
                <span class="text-warning">{{ formatPrice(distanceQuote.standardFee) }}</span>
              </div>
              <span class="pl-6 text-[11px] text-muted">Insulated hot-box road dispatch</span>
            </button>

            <button
              type="button"
              class="flex min-h-18 cursor-pointer flex-col justify-between gap-1 rounded-2xl border p-4 text-left transition"
              :class="
                deliverySpeed === 'express'
                  ? 'border-warning bg-warning/10 text-highlighted shadow-2xs'
                  : 'border-default text-default hover:border-warning/40'
              "
              @click="deliverySpeed = 'express'"
            >
              <div class="flex items-center justify-between text-xs font-extrabold">
                <span class="flex items-center gap-1.5">
                  <UIcon
                    :name="
                      deliverySpeed === 'express' ? 'i-mdi-radiobox-marked' : 'i-mdi-radiobox-blank'
                    "
                    class="size-4.5"
                    :class="deliverySpeed === 'express' ? 'text-warning' : 'text-muted'"
                  />
                  <span>Priority Hot Express</span>
                </span>
                <span class="text-warning">{{ formatPrice(distanceQuote.expressFee) }}</span>
              </div>
              <span class="pl-6 text-[11px] text-muted">Direct point-to-point priority rider</span>
            </button>
          </div>
          <p class="flex items-center gap-1.5 text-[11px] leading-relaxed text-muted">
            <UIcon name="i-mdi-information-outline" class="size-3.5 shrink-0 text-warning" />
            <span>
              Includes dedicated Trove Rider pickup from {{ kitchenName }} & hot-box delivery to
              your door.
            </span>
          </p>
        </section>
      </div>
      <!-- Right: Sticky Order Summary (5 cols) -->
      <aside class="lg:sticky lg:top-22 lg:col-span-5">
        <div class="space-y-4 rounded-3xl border border-default bg-default p-6 shadow-md sm:p-7">
          <div class="border-b border-default pb-3.5">
            <div class="text-[11px] font-extrabold tracking-wider text-warning uppercase">
              Ordering from
            </div>
            <h2 class="mt-0.5 text-lg font-extrabold text-highlighted">{{ kitchenName }}</h2>
          </div>

          <div class="divide-y divide-default">
            <div
              v-for="item in kitchenBag"
              :key="item.bagKey"
              class="flex items-start justify-between gap-3 py-3.5"
            >
              <div class="min-w-0 flex-1 space-y-1">
                <div class="text-xs font-extrabold text-highlighted sm:text-sm">
                  {{ item.quantity }}× {{ item.name }}
                </div>

                <div
                  v-if="groupKitchenModifiers(item.selectedModifiers).length > 0"
                  class="space-y-1.5 pt-1"
                >
                  <div
                    v-for="grp in groupKitchenModifiers(item.selectedModifiers)"
                    :key="grp.title"
                    class="rounded-xl border border-default/60 bg-elevated/40 px-3 py-2"
                  >
                    <div class="text-[11px] font-bold text-highlighted">
                      Choices: {{ grp.title }}
                    </div>
                    <ul class="mt-0.5 list-disc space-y-0.5 pl-4 text-[11px] text-muted">
                      <li v-for="(mod, idx) in grp.items" :key="`${grp.title}-${idx}`">
                        <span class="font-semibold text-highlighted">{{ mod.quantity ?? 1 }}×</span>
                        {{ mod.name }}
                      </li>
                    </ul>
                  </div>
                </div>

                <div v-if="item.selectedPackaging" class="text-[11px] text-muted">
                  Pack: {{ item.selectedPackaging.name }} (+{{ formatPrice(item.packagingFee) }})
                </div>
              </div>

              <div class="flex shrink-0 items-center gap-1.5">
                <span class="text-xs font-extrabold text-highlighted sm:text-sm">
                  {{ formatPrice(item.unitPrice * item.quantity + item.packagingFee) }}
                </span>
                <UButton
                  round
                  size="sm"
                  color="error"
                  variant="ghost"
                  icon="i-mdi-close"
                  aria-label="Remove item"
                  class="min-h-8 min-w-8 justify-center"
                  @click="removeBagItem(item.bagKey)"
                />
              </div>
            </div>
          </div>

          <USeparator />

          <div class="space-y-2.5 text-xs sm:text-sm">
            <div class="flex justify-between text-muted">
              <span>Meals & Add-Ons</span>
              <span class="font-bold text-highlighted">{{ formatPrice(foodSubtotal) }}</span>
            </div>
            <div class="flex justify-between text-muted">
              <span>Takeaway Packaging</span>
              <span class="font-bold text-highlighted">{{ formatPrice(packagingTotal) }}</span>
            </div>
            <div class="flex justify-between text-muted">
              <span>
                Trove Rider Delivery
                <template v-if="distanceQuote.distanceKm != null">
                  ({{ distanceQuote.distanceKm }} km)
                </template>
              </span>
              <span class="font-bold text-highlighted">{{ formatPrice(deliveryFee) }}</span>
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
            block
            size="xl"
            color="warning"
            variant="solid"
            icon="i-mdi-lock-outline"
            :label="`Pay ${formatPrice(totalAmountToPay)} & Order`"
            class="min-h-13 rounded-full font-extrabold shadow-sm"
            :loading="isPaying"
            :disabled="!isWithinDeliveryRadius || isPaying"
            @click="handleKitchenCheckout"
          />

          <div class="flex items-center gap-2 rounded-2xl bg-elevated/40 p-3.5 text-xs text-muted">
            <UIcon name="i-mdi-shield-lock-outline" class="size-4 shrink-0 text-warning" />
            <span>6-digit PIN escrow — payment releases after meal delivery</span>
          </div>
        </div>
      </aside>
      <!-- Fixed Mobile Bottom Pay Dock (Sits cleanly above the h-17 mobile nav dock) -->
      <div
        class="fixed left-2 right-2 rounded-full border border-default bg-default/95 px-4 py-3 bottom-[calc(2rem+env(safe-area-inset-bottom))] shadow-lg backdrop-blur-md lg:hidden"
      >
        <div class="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div>
            <div class="text-[11px] font-semibold text-muted">Total to Pay</div>
            <div class="text-lg font-extrabold text-primary">{{
              formatPrice(totalAmountToPay)
            }}</div>
          </div>

          <UButton
            size="lg"
            color="warning"
            variant="solid"
            icon="i-mdi-lock-outline"
            :label="`Pay ${formatPrice(totalAmountToPay)}`"
            class="min-h-12 rounded-full px-6 font-extrabold shadow-xs"
            :loading="isPaying"
            :disabled="!isWithinDeliveryRadius || isPaying"
            @click="handleKitchenCheckout"
          />
        </div>
      </div>
    </div>
  </div>
</template>
