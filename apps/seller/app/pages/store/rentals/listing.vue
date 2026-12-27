<script setup lang="ts">
export type ListingCategoryValue =
  | 'car'
  | 'motorcycle'
  | 'equipment'
  | 'event_gear'
  | 'property'
  | 'other'
export type PaymentPlans = 'hour' | 'day' | 'week' | 'month' | 'year'

definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const toast = useToast()
const { uploadItemImages, removeItemImage } = useSellerProducts()
const { pageTitle, setPageTitle } = usePageTitle()

const saving = ref(false)
const sellerId = computed(() => user.value?.sub ?? user.value?.id ?? null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const { data: ngStates } = await useGetNgState()
const paymentPlanOpts: PaymentPlans[] = ['hour', 'day', 'week', 'month', 'year']

const listCategories: { label: string; value: ListingCategoryValue; icon: string }[] = [
  { label: 'Car', value: 'car', icon: 'i-mdi-car-outline' },
  { label: 'Motorcycle', value: 'motorcycle', icon: 'i-mdi-motorbike' },
  { label: 'Equipment', value: 'equipment', icon: 'i-mdi-tools' },
  { label: 'Event Gear', value: 'event_gear', icon: 'i-mdi-speaker' },
  { label: 'Property / Space', value: 'property', icon: 'i-mdi-home-city-outline' },
  { label: 'Others', value: 'other', icon: 'i-mdi-shape-outline' }
]

const form = reactive({
  title: '',
  category: 'car' as ListingCategoryValue,
  description: '',
  images: [] as File[],
  rate_amount: 25_000,
  rate_unit: 'day' as PaymentPlans,
  security_deposit: 10_000,
  state: 'Lagos',
  city: '',
  pickup_address: '',
  specifications: [] as { name: string; value: string }[],
  is_available: true,
  published: true
})

const imagePreviews = ref<string[]>([])
const previewCover = computed(() => imagePreviews.value[0] || '/store/bg-1.jpg')

onBeforeUnmount(() => {
  for (const url of imagePreviews.value) {
    URL.revokeObjectURL(url)
  }
})

async function handleFilesChange(e: Event) {
  const input = e.target as HTMLInputElement
  const incoming = [...(input.files ?? [])]
  input.value = ''
  if (!incoming.length) {
    return
  }

  const { validFiles, errors } = await useValidateUploadedImages(incoming, {
    minDimensions: { width: 300, height: 200 },
    maxDimensions: { width: 8000, height: 8000 },
    maxFileSize: 5 * 1024 * 1024,
    acceptedTypes: ['image/jpeg', 'image/png', 'image/webp'],
    existFilesLength: form.images.length,
    maxFilesCount: 5
  })

  if (errors.length > 0) {
    const [firstErr] = errors
    toast.add({
      title: firstErr || 'Some photos could not be added',
      color: 'warning',
      icon: 'i-mdi-alert-outline'
    })
  }

  if (validFiles.length > 0) {
    form.images = [...form.images, ...validFiles]
    imagePreviews.value = [...imagePreviews.value, ...validFiles.map(f => URL.createObjectURL(f))]
  }
}

function removeSelectedImage(index: number) {
  const removed = imagePreviews.value[index]
  if (removed) {
    URL.revokeObjectURL(removed)
  }
  imagePreviews.value.splice(index, 1)
  form.images.splice(index, 1)
}

function addSpec() {
  form.specifications.push({ name: '', value: '' })
}

function removeSpec(index: number) {
  form.specifications.splice(index, 1)
}

async function handleSubmit() {
  let uid = sellerId.value
  if (!uid) {
    const { data } = await supabase.auth.getUser()
    uid = data.user?.id ?? null
  }
  if (!uid) {
    return
  }

  saving.value = true
  let uploadedUrls: string[] = []

  const slug = `${form.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}-${Date.now().toString(36)}`

  try {
    if (form.images.length > 0) {
      uploadedUrls = await uploadItemImages(form.images, slug)
    }

    const cleanSpecs = form.specifications
      .map(s => ({ name: s.name.trim(), value: s.value.trim() }))
      .filter(s => s.name && s.value)

    const { error } = await supabase.from('rental_listings').insert({
      seller_id: uid,
      title: form.title.trim(),
      slug,
      category: form.category,
      description: form.description.trim() || null,
      images: uploadedUrls,
      rate_amount: Number(form.rate_amount),
      rate_unit: form.rate_unit,
      security_deposit: Number(form.security_deposit || 0),
      state: form.state.trim() || null,
      city: form.city.trim() || null,
      pickup_address: form.pickup_address.trim() || null,
      specifications: cleanSpecs,
      is_available: form.is_available,
      published: form.published
    })

    if (error) {
      throw error
    }

    toast.add({
      title: 'Rental listing created successfully',
      color: 'success',
      icon: 'i-mdi-check-circle-outline'
    })
    await navigateTo('/store/rentals')
  } catch (error) {
    if (Array.isArray(uploadedUrls) && uploadedUrls.length > 0) {
      await removeItemImage(uploadedUrls, slug)
    }
    const msg = error instanceof Error ? error.message : 'Failed to publish rental listing'
    toast.add({ title: msg, color: 'error', icon: 'i-mdi-alert-circle-outline' })
  } finally {
    saving.value = false
  }
}

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'New Rental Listing',
    caption: 'List a vehicle, motorcycle, power tool, or event equipment for rent'
  })
})
</script>

<template>
  <div class="mx-auto max-w-6xl p-4 pb-24 sm:p-6 lg:pb-8">
    <UForm :schema="rentalListingSchema" :state="form" class="space-y-5" @submit="handleSubmit">
      <!-- Top Studio Bar -->
      <div
        class="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-5"
      >
        <div class="flex items-center gap-3">
          <UButton
            to="/store/rentals"
            size="md"
            color="neutral"
            variant="outline"
            icon="i-mdi-arrow-left"
            label="Rentals"
            class="min-h-10 rounded-full px-4 font-bold"
          />
          <div>
            <h1 class="text-base font-extrabold text-highlighted sm:text-xl">
              New Rental Listing
            </h1>
            <p class="hidden text-xs text-muted sm:block">
              Publish a vehicle, motorcycle, property, or event gear for instant booking
            </p>
          </div>
        </div>

        <div class="hidden items-center gap-2.5 lg:flex">
          <UButton
            color="neutral"
            variant="ghost"
            label="Cancel"
            to="/store/rentals"
            class="min-h-11 rounded-full px-5 font-semibold"
          />
          <UButton
            type="submit"
            size="lg"
            color="accent"
            variant="solid"
            icon="i-mdi-check"
            label="Publish Listing"
            class="min-h-11 rounded-full px-6 font-extrabold"
            :loading="saving"
            :disabled="saving"
          />
        </div>
      </div>

      <!-- 2-Column Responsive Studio Layout -->
      <div class="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <!-- Left Column (8 cols) -->
        <div class="space-y-5 lg:col-span-8">
          <!-- Media Upload Card -->
          <div class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6">
            <div class="flex items-start justify-between gap-2">
              <div>
                <h2 class="text-base font-extrabold text-highlighted">1. Fleet / Item Photos *</h2>
                <p class="text-xs text-muted">
                  Upload up to 5 clear photos (JPG, PNG, or WebP • max 5MB each).
                </p>
              </div>
              <UBadge color="accent" variant="subtle" size="md" class="font-extrabold">
                {{ form.images.length }} / 5
              </UBadge>
            </div>

            <UFormField name="images">
              <input
                ref="fileInputRef"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                class="hidden"
                @change="handleFilesChange"
              />

              <div class="grid grid-cols-3 gap-3 sm:flex sm:flex-wrap">
                <button
                  v-if="form.images.length < 5"
                  type="button"
                  class="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-default bg-elevated/40 text-muted transition hover:border-accent hover:bg-accent/5 hover:text-accent active:scale-[0.98] sm:size-26"
                  @click="fileInputRef?.click()"
                >
                  <UIcon name="i-mdi-camera-plus-outline" class="size-7" />
                  <span class="text-[11px] font-bold">Add Photo</span>
                </button>

                <div
                  v-for="(src, idx) in imagePreviews"
                  :key="src"
                  class="relative aspect-square w-full overflow-hidden rounded-2xl border border-default bg-muted/40 shadow-xs sm:size-26"
                >
                  <img :src="src" alt="Preview" class="size-full object-cover" />
                  <UBadge
                    v-if="idx === 0"
                    color="accent"
                    variant="solid"
                    size="xs"
                    label="Cover"
                    class="absolute top-1.5 left-1.5 font-extrabold"
                  />
                  <UButton
                    type="button"
                    round
                    size="sm"
                    color="error"
                    variant="solid"
                    icon="i-mdi-close"
                    aria-label="Remove photo"
                    class="absolute top-1.5 right-1.5 shadow-sm"
                    @click="removeSelectedImage(idx)"
                  />
                </div>
              </div>
            </UFormField>
          </div>

          <!-- Basic Details & Category Card -->
          <div class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6">
            <h2 class="text-base font-extrabold text-highlighted">2. Listing Details</h2>

            <UFormField label="Title *" name="title">
              <UInput
                v-model="form.title"
                size="lg"
                placeholder="e.g., 2023 Toyota Corolla LE or 5kVA Soundproof Generator"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Category *" name="category">
              <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <button
                  v-for="cat in listCategories"
                  :key="cat.value"
                  type="button"
                  class="flex min-h-12 items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left text-xs font-extrabold transition active:scale-[0.99]"
                  :class="
                    form.category === cat.value
                      ? 'border-accent bg-accent/15 text-accent shadow-2xs'
                      : 'border-default text-default hover:border-accent/40'
                  "
                  @click="form.category = cat.value"
                >
                  <UIcon :name="cat.icon" class="size-5 shrink-0" />
                  <span class="truncate">{{ cat.label }}</span>
                </button>
              </div>
            </UFormField>

            <UFormField label="Description & Terms" name="description">
              <UTextarea
                v-model="form.description"
                :rows="4"
                placeholder="Describe condition, fuel policy, chauffeur availability, or usage rules..."
                class="w-full"
              />
            </UFormField>
          </div>

          <!-- Specifications Card -->
          <div class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6">
            <div class="flex items-start justify-between gap-2">
              <div>
                <h2 class="text-base font-extrabold text-highlighted">
                  3. Specifications (Optional)
                </h2>
                <p class="text-xs text-muted">
                  Add features like Transmission, Fuel Type, Seating Capacity, or Power Output
                </p>
              </div>

              <UButton
                type="button"
                size="md"
                color="accent"
                variant="soft"
                icon="i-mdi-plus"
                label="Add Spec"
                class="min-h-10 shrink-0 rounded-full px-4 font-bold"
                @click="addSpec"
              />
            </div>

            <div
              v-if="form.specifications.length === 0"
              class="rounded-2xl border border-dashed border-default p-5 text-center text-xs text-muted"
            >
              No specifications added yet.
            </div>

            <div v-else class="space-y-2.5">
              <div
                v-for="(spec, idx) in form.specifications"
                :key="idx"
                class="flex items-center gap-2"
              >
                <UInput
                  v-model="spec.name"
                  size="md"
                  placeholder="Feature (e.g., Fuel)"
                  class="w-2/5"
                />
                <UInput
                  v-model="spec.value"
                  size="md"
                  placeholder="Value (e.g., Petrol)"
                  class="flex-1"
                />
                <UButton
                  type="button"
                  size="md"
                  color="error"
                  variant="ghost"
                  icon="i-mdi-delete-outline"
                  aria-label="Remove spec"
                  class="min-h-10 min-w-10 justify-center rounded-xl"
                  @click="removeSpec(idx)"
                />
              </div>
            </div>
          </div>
        </div>

        <!-- Right Column (4 cols) -->
        <div class="space-y-5 lg:col-span-4">
          <!-- Live Storefront Card Preview -->
          <div class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-5">
            <div class="text-xs font-extrabold tracking-wider text-muted uppercase">
              Storefront Preview
            </div>

            <div class="overflow-hidden rounded-2xl border border-default bg-elevated/30">
              <div class="relative aspect-16/10 w-full bg-muted">
                <img :src="previewCover" alt="Rental preview" class="size-full object-cover" />
                <UBadge
                  color="accent"
                  variant="solid"
                  size="xs"
                  class="absolute top-2.5 left-2.5 font-extrabold uppercase"
                >
                  {{ form.category.replace('_', ' ') }}
                </UBadge>
              </div>

              <div class="space-y-1 p-3.5">
                <div class="text-[11px] text-muted">
                  {{ [form.city, form.state].filter(Boolean).join(', ') || 'Pickup Location' }}
                </div>
                <div class="truncate text-sm font-extrabold text-highlighted">
                  {{ form.title.trim() || 'Your Rental Title' }}
                </div>
                <div class="text-base font-extrabold text-primary">
                  {{ usePriceFormatter(Number(form.rate_amount) || 0) }}
                  <span class="text-xs font-normal text-muted">/ {{ form.rate_unit }}</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Pricing Card -->
          <div class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-5">
            <h2 class="text-base font-extrabold text-highlighted">Pricing & Deposit</h2>

            <div class="grid grid-cols-12 gap-2.5">
              <UFormField label="Rate Amount *" name="rate_amount" class="col-span-7">
                <UInput
                  v-model.number="form.rate_amount"
                  size="lg"
                  type="number"
                  min="1"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Per *" name="rate_unit" class="col-span-5">
                <USelect
                  v-model="form.rate_unit"
                  size="lg"
                  :items="paymentPlanOpts"
                  class="w-full"
                />
              </UFormField>
            </div>

            <UFormField
              label="Refundable Security Deposit"
              name="security_deposit"
              hint="Set to 0 if no deposit is required"
            >
              <UInput
                v-model.number="form.security_deposit"
                size="lg"
                type="number"
                min="0"
                class="w-full"
              />
            </UFormField>
          </div>

          <!-- Location Card -->
          <div class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-5">
            <h2 class="text-base font-extrabold text-highlighted">Pickup Location</h2>

            <UFormField label="State *" name="state">
              <USelect
                v-model="form.state"
                size="lg"
                :items="ngStates"
                class="w-full"
                placeholder="Select a state"
                label-key="state"
                value-key="state"
              />
            </UFormField>

            <UFormField label="City / Area *" name="city">
              <UInput v-model="form.city" size="lg" placeholder="e.g., Ikeja" class="w-full" />
            </UFormField>

            <UFormField label="Pickup Address / Landmark *" name="pickup_address">
              <UInput
                v-model="form.pickup_address"
                size="lg"
                placeholder="e.g., Allen Avenue"
                class="w-full"
              />
            </UFormField>
          </div>

          <!-- Visibility Card -->
          <div class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-5">
            <h2 class="text-base font-extrabold text-highlighted">Visibility</h2>

            <div class="flex min-h-11 items-center justify-between">
              <span class="text-sm font-semibold text-default">Available to Book</span>
              <USwitch v-model="form.is_available" color="success" />
            </div>

            <div class="flex min-h-11 items-center justify-between">
              <span class="text-sm font-semibold text-default">Published on Marketplace</span>
              <USwitch v-model="form.published" color="primary" />
            </div>
          </div>
        </div>
      </div>

      <!-- Fixed Thumb-Friendly Mobile Bottom Bar (< 1024px) -->
      <div
        class="fixed inset-x-0 bottom-16 z-30 flex items-center gap-2.5 border-t border-default bg-default/95 px-4 py-3 backdrop-blur-md lg:hidden"
      >
        <UButton
          color="neutral"
          variant="outline"
          size="lg"
          label="Cancel"
          to="/store/rentals"
          class="min-h-12 rounded-2xl px-4 font-bold"
        />
        <UButton
          type="submit"
          size="lg"
          color="accent"
          variant="solid"
          icon="i-mdi-check"
          label="Publish Listing"
          class="min-h-12 flex-1 justify-center rounded-2xl font-extrabold"
          :loading="saving"
          :disabled="saving"
        />
      </div>
    </UForm>
  </div>
</template>
