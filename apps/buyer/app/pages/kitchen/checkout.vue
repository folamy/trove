<script setup lang="ts">
definePageMeta({
  middleware: 'auth'
})

const toast = useToast()
const { profile } = useUserProfile()
const { userEmail } = storeToRefs(useUserStore())
const { pay, closeModal } = useFlutterwave()
const formatPrice = (price: number) => usePriceFormatter(price)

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

const deliveryDetails = reactive({
  fullName: profile.value?.full_name ?? '',
  email: profile.value?.email || userEmail.value || '',
  phoneNumber: profile.value?.phone_number ?? '',
  state: kitchenState.value || profile.value?.state || '',
  city: kitchenCity.value || profile.value?.city || '',
  streetAddress: profile.value?.address ?? '',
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

const { data: distanceQuote, status: quoteStatus } = await useAsyncData(
  () =>
    `kitchen-distance-quote-${sellerId.value}-${deliveryDetails.city}-${dropoffLat.value ?? ''}-${dropoffLng.value ?? ''}`,
  async () => {
    if (!sellerId.value) {
      return {
        distanceKm: null as number | null,
        durationMinutes: null as number | null,
        withinRadius: true,
        maxRadiusKm: 25,
        standardFee: 1500,
        expressFee: 2500
      }
    }

    return await $fetch<{
      distanceKm: number | null
      durationMinutes: number | null
      withinRadius: boolean
      maxRadiusKm: number
      standardFee: number
      expressFee: number
    }>('/api/logistics/quote', {
      method: 'POST',
      body: {
        vertical: 'kitchen',
        sellerId: sellerId.value,
        dropoffLat: dropoffLat.value,
        dropoffLng: dropoffLng.value,
        dropoffCity: deliveryDetails.city,
        dropoffState: deliveryDetails.state
      }
    })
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
    watch: [sellerId, () => deliveryDetails.city, dropoffLat, dropoffLng]
  }
)

const isWithinDeliveryRadius = computed(() => distanceQuote.value?.withinRadius ?? true)

const foodSubtotal = computed(() =>
  kitchenBag.value.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)
)
const packagingTotal = computed(() => kitchenBag.value.reduce((sum, i) => sum + i.packagingFee, 0))
const deliveryFee = computed(() =>
  deliverySpeed.value === 'express'
    ? (distanceQuote.value?.expressFee ?? 2500)
    : (distanceQuote.value?.standardFee ?? 1500)
)
const totalAmountToPay = computed(
  () => foodSubtotal.value + packagingTotal.value + deliveryFee.value
)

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
    toast.add({
      title: 'Please complete all required delivery address fields',
      color: 'warning',
      icon: 'i-mdi-alert-circle-outline'
    })
    return
  }

  if (!isWithinDeliveryRadius.value) {
    toast.add({
      title: `Your location (${distanceQuote.value?.distanceKm} km) exceeds ${kitchenName.value}'s ${distanceQuote.value?.maxRadiusKm} km hot-food delivery radius`,
      color: 'error',
      icon: 'i-mdi-map-marker-alert-outline'
    })
    return
  }

  if (hasPreorderItems.value && !scheduledDateTime.value) {
    toast.add({
      title: 'Please choose your scheduled delivery date & time for pre-order items',
      color: 'warning',
      icon: 'i-mdi-calendar-clock-outline'
    })
    return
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
          }>('/api/kitchen/verify-payment', {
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
          toast.add({
            title: 'Kitchen order confirmed!',
            color: 'success',
            icon: 'i-mdi-check-circle-outline'
          })
        } catch (error) {
          toast.add({
            title: error instanceof Error ? error.message : 'Payment verification failed',
            color: 'error'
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
    toast.add({
      title: error instanceof Error ? error.message : 'Could not initiate payment',
      color: 'error'
    })
  }
}

useHead({ title: 'Kitchen Checkout — Trove Kitchen' })
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6 p-4 py-8 sm:p-6">
    <div class="flex items-center justify-between">
      <UButton
        to="/kitchen"
        color="neutral"
        variant="ghost"
        icon="i-mdi-arrow-left"
        label="Back to Trove Kitchen"
      />
    </div>

    <!-- Order Confirmation Receipt -->
    <div
      v-if="completedOrder"
      class="mx-auto max-w-lg space-y-4 rounded-3xl border border-success/40 bg-default p-6 text-center shadow-sm sm:p-8"
    >
      <span class="mx-auto grid size-14 place-items-center rounded-full bg-success/10 text-success">
        <UIcon name="i-mdi-check-circle-outline" class="size-8" />
      </span>
      <h1 class="text-2xl font-extrabold text-highlighted">Order Sent to Kitchen!</h1>
      <p class="text-xs text-muted">
        Order <strong>{{ completedOrder.orderNumber }}</strong> has been received and will be
        dispatched via Trove Rider.
      </p>

      <div class="rounded-2xl border border-primary/30 bg-primary/5 p-4">
        <div class="text-[11px] font-bold tracking-wider text-primary uppercase">
          Your 6-Digit Rider Delivery PIN
        </div>
        <div class="mt-1 font-mono text-3xl font-extrabold tracking-widest text-highlighted">
          {{ completedOrder.deliveryPin }}
        </div>
        <p class="mt-1 text-[11px] text-muted">
          Share this PIN with your Trove Rider only after your meal arrives safely.
        </p>
      </div>

      <UButton
        to="/kitchen"
        color="primary"
        size="lg"
        label="Explore More Kitchens"
        class="rounded-full px-6 font-bold"
      />
    </div>

    <!-- Empty Bag State -->
    <div
      v-else-if="kitchenBag.length === 0"
      class="flex flex-col items-center justify-center gap-3 rounded-3xl border border-default bg-default px-4 py-16 text-center"
    >
      <UIcon name="i-mdi-silverware-fork-knife" class="size-10 text-muted" />
      <h2 class="text-lg font-bold text-highlighted">Your Kitchen Bag is empty</h2>
      <p class="text-xs text-muted">Browse fresh meals and event platters to start an order.</p>
      <UButton
        to="/kitchen"
        color="primary"
        label="Browse Trove Kitchen"
        class="mt-1 rounded-full px-6 font-bold"
      />
    </div>

    <!-- Checkout Form & Summary -->
    <div v-else class="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <!-- Left: Delivery Address & Speed (7 cols) -->
      <div class="space-y-5 lg:col-span-7">
        <div class="space-y-4 rounded-2xl border border-default bg-default p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h1 class="text-lg font-extrabold text-highlighted">Trove Rider Delivery Details</h1>
            <UBadge
              v-if="kitchenState"
              color="primary"
              variant="subtle"
              size="sm"
              :label="`${kitchenState} (Up to ${distanceQuote.maxRadiusKm} km)`"
            />
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <UFormField label="Recipient Full Name *">
              <UInput v-model="deliveryDetails.fullName" class="w-full" />
            </UFormField>

            <UFormField label="Phone Number *">
              <UInput v-model="deliveryDetails.phoneNumber" type="tel" class="w-full" />
            </UFormField>

            <UFormField label="State (Locked to Kitchen State)">
              <UInput v-model="deliveryDetails.state" disabled class="w-full" />
            </UFormField>

            <UFormField label="City / LGA *">
              <USelectMenu
                v-model="deliveryDetails.city"
                :items="ngLocations.combined"
                :loading="locationsStatus === 'pending'"
                placeholder="Select city / LGA"
                class="w-full"
              />
            </UFormField>
          </div>

          <UFormField label="Street Address & Landmark *">
            <UInput
              v-model="deliveryDetails.streetAddress"
              placeholder="House number, street name, estate or nearest bus stop"
              class="w-full"
            />
          </UFormField>

          <!-- Exact Drop-Off GPS Pin -->
          <div class="flex items-center justify-between rounded-xl border border-default p-3.5">
            <div class="min-w-0">
              <div class="text-xs font-bold text-highlighted">Exact Drop-Off GPS Pin</div>
              <div class="truncate text-[11px] text-muted">
                {{
                  dropoffLat != null && dropoffLng != null
                    ? `${dropoffLat}, ${dropoffLng}`
                    : 'Pin your exact door location for accurate road-distance pricing'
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

          <UFormField v-if="hasPreorderItems" label="Scheduled Pre-Order Delivery Date & Time *">
            <UInput v-model="scheduledDateTime" type="datetime-local" class="w-full" />
          </UFormField>

          <UFormField label="Rider Drop-Off Instructions (Optional)">
            <UTextarea
              v-model="deliveryDetails.notes"
              :rows="2"
              placeholder="Gate code, call upon arrival, floor number..."
              class="w-full"
            />
          </UFormField>
        </div>
        <!-- Trove Rider Speed & Live Distance Quote -->
        <div class="space-y-3 rounded-2xl border border-default bg-default p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-base font-bold text-highlighted">Trove Rider Dispatch Speed</h2>
            <UBadge
              v-if="quoteStatus === 'pending'"
              color="neutral"
              variant="subtle"
              size="xs"
              label="Calculating road distance..."
            />
            <UBadge
              v-else-if="distanceQuote.distanceKm != null"
              :color="isWithinDeliveryRadius ? 'info' : 'error'"
              variant="subtle"
              size="xs"
              icon="i-mdi-map-marker-distance"
              :label="`${distanceQuote.distanceKm} km${distanceQuote.durationMinutes ? ` • ~${distanceQuote.durationMinutes} mins` : ''}`"
            />
          </div>

          <div
            v-if="!isWithinDeliveryRadius"
            class="rounded-xl border border-error/40 bg-error/10 p-3 text-xs text-error"
          >
            Your delivery location is <strong>{{ distanceQuote.distanceKm }} km</strong> away, which
            exceeds <strong>{{ kitchenName }}</strong>'s
            <strong>{{ distanceQuote.maxRadiusKm }} km</strong> hot-food delivery radius.
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              class="flex flex-col gap-1 rounded-xl border p-3.5 text-left transition"
              :class="
                deliverySpeed === 'standard'
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-default text-default hover:border-primary/40'
              "
              @click="deliverySpeed = 'standard'"
            >
              <div class="flex items-center justify-between text-xs font-bold">
                <span>Standard Trove Rider</span>
                <span>{{ formatPrice(distanceQuote.standardFee) }}</span>
              </div>
              <span class="text-[11px] text-muted">Insulated hot-box road dispatch</span>
            </button>

            <button
              type="button"
              class="flex flex-col gap-1 rounded-xl border p-3.5 text-left transition"
              :class="
                deliverySpeed === 'express'
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-default text-default hover:border-primary/40'
              "
              @click="deliverySpeed = 'express'"
            >
              <div class="flex items-center justify-between text-xs font-bold">
                <span>Priority Hot Express</span>
                <span>{{ formatPrice(distanceQuote.expressFee) }}</span>
              </div>
              <span class="text-[11px] text-muted">Direct point-to-point priority rider</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Right: Order Summary (5 cols) -->
      <div
        class="space-y-4 rounded-2xl border border-default bg-default p-5 lg:sticky lg:top-6 lg:col-span-5"
      >
        <div>
          <div class="text-xs font-semibold text-primary">Ordering from</div>
          <h2 class="text-base font-extrabold text-highlighted">{{ kitchenName }}</h2>
        </div>

        <div class="divide-y divide-default">
          <div
            v-for="item in kitchenBag"
            :key="item.bagKey"
            class="flex items-start justify-between gap-3 py-3"
          >
            <div class="min-w-0 flex-1 space-y-0.5">
              <div class="text-xs font-bold text-highlighted">
                {{ item.quantity }}× {{ item.name }}
              </div>
              <div
                v-if="groupKitchenModifiers(item.selectedModifiers).length > 0"
                class="space-y-1.5 pt-1"
              >
                <div
                  v-for="grp in groupKitchenModifiers(item.selectedModifiers)"
                  :key="grp.title"
                  class="rounded-lg border border-default/60 bg-default/70 px-2.5 py-1.5"
                >
                  <div class="text-[11px] font-bold text-highlighted">
                    Choices: {{ grp.title }}
                  </div>
                  <ul class="mt-0.5 list-disc space-y-0.5 pl-4 text-muted">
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

            <div class="flex items-center gap-2">
              <span class="text-xs font-bold text-highlighted">
                {{ formatPrice(item.unitPrice * item.quantity + item.packagingFee) }}
              </span>
              <UButton
                size="md"
                color="error"
                variant="ghost"
                icon="i-mdi-close"
                @click="removeBagItem(item.bagKey)"
              />
            </div>
          </div>
        </div>

        <USeparator />

        <div class="space-y-2 text-xs">
          <div class="flex justify-between text-muted">
            <span>Meals & Add-Ons</span>
            <span class="font-semibold text-highlighted">{{ formatPrice(foodSubtotal) }}</span>
          </div>
          <div class="flex justify-between text-muted">
            <span>Takeaway Packaging</span>
            <span class="font-semibold text-highlighted">{{ formatPrice(packagingTotal) }}</span>
          </div>
          <div class="flex justify-between text-muted">
            <span>
              Trove Rider Delivery
              <template v-if="distanceQuote.distanceKm != null">
                ({{ distanceQuote.distanceKm }} km)
              </template>
            </span>
            <span class="font-semibold text-highlighted">{{ formatPrice(deliveryFee) }}</span>
          </div>
        </div>

        <USeparator />

        <div class="flex items-center justify-between text-base font-extrabold text-highlighted">
          <span>Total to Pay</span>
          <span class="text-primary">{{ formatPrice(totalAmountToPay) }}</span>
        </div>

        <UButton
          block
          size="lg"
          color="primary"
          variant="solid"
          icon="i-mdi-lock-outline"
          :label="`Pay ${formatPrice(totalAmountToPay)} & Order`"
          class="rounded-full font-bold"
          :loading="isPaying"
          :disabled="!isWithinDeliveryRadius || isPaying"
          @click="handleKitchenCheckout"
        />
      </div>
    </div>
  </div>
</template>
