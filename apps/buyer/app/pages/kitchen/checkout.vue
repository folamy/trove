<script setup lang="ts">
definePageMeta({
  middleware: 'auth'
})

const supabase = useSupabaseClient<Database>()
const toast = useToast()
const { profile } = useUserProfile()
const { userEmail } = storeToRefs(useUserStore())
const { pay, closeModal } = useFlutterwave()
const formatPrice = (price: number) => usePriceFormatter(price)

const { kitchenBag, clearBag, removeBagItem } = useKitchenBag()

const kitchenName = computed(() => kitchenBag.value[0]?.kitchenName ?? 'Trove Kitchen')
const kitchenState = computed(() => kitchenBag.value[0]?.kitchenState ?? '')
const kitchenCity = computed(() => kitchenBag.value[0]?.kitchenCity ?? '')
const hasPreorderItems = computed(() => kitchenBag.value.some(i => i.orderType === 'preorder'))

// Load live Trove Kitchen delivery rates from platform_settings
const { data: logisticsRates } = await useAsyncData('kitchen-logistics-rates', async () => {
  const { data } = await supabase
    .from('platform_settings')
    .select('kitchen_delivery_fee_ngn, kitchen_express_surcharge_ngn')
    .eq('id', 1)
    .maybeSingle()

  return {
    baseFee: Number(data?.kitchen_delivery_fee_ngn ?? 1500),
    expressAddon: Number(data?.kitchen_express_surcharge_ngn ?? 1000)
  }
})

const { data: ngLocations, status: locationsStatus } = await useGetNgLocations(kitchenState)

const deliverySpeed = ref<'standard' | 'express'>('standard')
const scheduledDateTime = ref('')
const isPaying = ref(false)
const completedOrder = ref<{ orderNumber: string; deliveryPin: string } | null>(null)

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

const norm = (val: string | null | undefined) =>
  String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

const isSameCityValid = computed(() => {
  if (!kitchenCity.value || !deliveryDetails.city) {
    return true
  }
  return norm(kitchenCity.value) === norm(deliveryDetails.city)
})

const foodSubtotal = computed(() =>
  kitchenBag.value.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)
)
const packagingTotal = computed(() => kitchenBag.value.reduce((sum, i) => sum + i.packagingFee, 0))
const deliveryFee = computed(() => {
  const base = logisticsRates.value?.baseFee ?? 1500
  const addon = deliverySpeed.value === 'express' ? (logisticsRates.value?.expressAddon ?? 1000) : 0
  return base + addon
})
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

  if (!isSameCityValid.value) {
    toast.add({
      title: `Hot meals from ${kitchenName.value} only deliver within ${kitchenCity.value}`,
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
      // payment_options: 'card,banktransfer,ussd',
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
          <div class="flex items-center justify-between">
            <h1 class="text-lg font-extrabold text-highlighted">Trove Rider Delivery Details</h1>
            <UBadge
              v-if="kitchenCity"
              color="primary"
              variant="subtle"
              size="xs"
              :label="`${kitchenCity}, ${kitchenState} Only`"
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

            <UFormField
              label="City / LGA *"
              :error="
                !isSameCityValid
                  ? `Must match kitchen city (${kitchenCity}) for hot-food delivery`
                  : undefined
              "
            >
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
        <!-- Trove Rider Speed Selection -->
        <div class="space-y-3 rounded-2xl border border-default bg-default p-5">
          <h2 class="text-base font-bold text-highlighted">Trove Rider Dispatch Speed</h2>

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
                <span>{{ formatPrice(logisticsRates?.baseFee ?? 1500) }}</span>
              </div>
              <span class="text-[11px] text-muted">Insulated hot-box dispatch within city</span>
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
                <span>
                  {{
                    formatPrice(
                      (logisticsRates?.baseFee ?? 1500) + (logisticsRates?.expressAddon ?? 1000)
                    )
                  }}
                </span>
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
            <span>Trove Rider Delivery</span>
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
          :disabled="!isSameCityValid || isPaying"
          @click="handleKitchenCheckout"
        />
      </div>
    </div>
  </div>
</template>
