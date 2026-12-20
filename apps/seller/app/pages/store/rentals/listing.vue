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

const paymentPlanOpts: PaymentPlans[] = ['hour', 'day', 'week', 'month', 'year']

const listCategories: { label: string; value: ListingCategoryValue }[] = [
  { label: 'Car', value: 'car' },
  { label: 'Motorcycle', value: 'motorcycle' },
  { label: 'Building / Industrial Equipment', value: 'equipment' },
  { label: 'Event Gear', value: 'event_gear' },
  { label: 'House / Property / Space', value: 'property' },
  { label: 'Others', value: 'other' }
]

const form = reactive({
  title: '',
  category: 'car' as ListingCategoryValue,
  description: '',
  rate_amount: 25_000,
  rate_unit: 'day' as PaymentPlans,
  security_deposit: 10_000,
  state: 'Santiago',
  city: '',
  pickup_address: '',
  specifications: [] as { name: string; value: string }[],
  is_available: true,
  published: true
})

const selectedFiles = ref<File[]>([])
const imagePreviews = ref<string[]>([])

function handleFilesChange(e: Event) {
  const input = e.target as HTMLInputElement
  const incoming = [...(input.files ?? [])]
  input.value = ''
  if (!incoming.length) {
    return
  }

  const remaining = Math.max(0, 5 - selectedFiles.value.length)
  const accepted = incoming.slice(0, remaining)
  selectedFiles.value = [...selectedFiles.value, ...accepted]
  imagePreviews.value = [...imagePreviews.value, ...accepted.map(f => URL.createObjectURL(f))]
}

function removeSelectedImage(index: number) {
  const removed = imagePreviews.value[index]
  if (removed) {
    URL.revokeObjectURL(removed)
  }
  imagePreviews.value.splice(index, 1)
  selectedFiles.value.splice(index, 1)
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
  if (!uid || !form.title.trim()) {
    return
  }

  saving.value = true
  let uploadedUrls: string[] = []

  const slug = `${form.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}-${Date.now().toString(36)}`

  try {
    if (selectedFiles.value.length > 0) {
      uploadedUrls = await uploadItemImages(selectedFiles.value, slug)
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
  <div class="mx-auto max-w-6xl p-4 sm:p-6">
    <form class="space-y-5" @submit.prevent="handleSubmit">
      <!-- Page Header -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <UButton
            round
            size="sm"
            color="neutral"
            variant="ghost"
            icon="i-mdi-arrow-left"
            to="/store/rentals"
          />
          <div>
            <h1 class="text-xl font-bold text-highlighted sm:text-2xl">New Rental Listing</h1>
            <p class="text-xs text-muted">
              List a vehicle, motorcycle, power tool, or event equipment for rent
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <UButton color="neutral" variant="ghost" label="Cancel" to="/store/rentals" />
          <UButton
            type="submit"
            color="primary"
            variant="solid"
            icon="i-mdi-check"
            label="Publish Listing"
            class="rounded-full px-5 font-bold"
            :loading="saving"
            :disabled="saving || !form.title.trim() || Number(form.rate_amount) <= 0"
          />
        </div>
      </div>

      <!-- 2-Column Responsive Layout -->
      <div class="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <!-- Left Column (8 cols) -->
        <div class="space-y-5 lg:col-span-8">
          <!-- Media Upload Card -->
          <div class="space-y-3 rounded-2xl border border-default bg-default p-4 sm:p-5">
            <div>
              <h2 class="text-base font-bold text-highlighted">Photos</h2>
              <p class="text-xs text-muted">
                Upload up to 5 clear photos showing the item's condition and features.
              </p>
            </div>

            <input
              ref="fileInputRef"
              type="file"
              accept="image/*"
              multiple
              class="hidden"
              @change="handleFilesChange"
            />

            <UButton
              v-if="selectedFiles.length < 5"
              color="primary"
              variant="outline"
              icon="i-mdi-camera-plus-outline"
              :label="`Select Photos (${selectedFiles.length}/5)`"
              class="rounded-full"
              @click="fileInputRef?.click()"
            />

            <div v-if="imagePreviews.length > 0" class="flex flex-wrap gap-2.5 pt-1">
              <div
                v-for="(src, idx) in imagePreviews"
                :key="src"
                class="relative size-22 overflow-hidden rounded-xl border border-default bg-muted/40"
              >
                <img :src="src" alt="Preview" class="size-full object-contain" />
                <UButton
                  round
                  size="xs"
                  color="error"
                  variant="solid"
                  icon="i-mdi-close"
                  class="absolute top-1 right-1"
                  @click="removeSelectedImage(idx)"
                />
              </div>
            </div>
          </div>

          <!-- Basic Details Card -->
          <div class="space-y-4 rounded-2xl border border-default bg-default p-4 sm:p-5">
            <h2 class="text-base font-bold text-highlighted">Listing Details</h2>

            <UFormField label="Title *">
              <UInput
                v-model="form.title"
                placeholder="e.g., 2023 Toyota Corolla LE or 5kVA Soundproof Generator"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Category *">
              <USelect
                v-model="form.category"
                :items="listCategories"
                value-key="value"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Description">
              <UTextarea
                v-model="form.description"
                :rows="4"
                placeholder="Describe condition, fuel policy, chauffeur availability, or usage rules..."
                class="w-full"
              />
            </UFormField>
          </div>

          <!-- Specifications Card -->
          <div class="space-y-3 rounded-2xl border border-default bg-default p-4 sm:p-5">
            <div class="flex items-start justify-between gap-2">
              <div>
                <h2 class="text-base font-bold text-highlighted">Specifications (Optional)</h2>
                <p class="text-xs text-muted">
                  Add features like Transmission, Fuel Type, Seating Capacity, or Power Output
                </p>
              </div>

              <UButton
                size="xs"
                color="primary"
                variant="outline"
                icon="i-mdi-plus"
                label="Add Spec"
                class="shrink-0 rounded-full px-3"
                @click="addSpec"
              />
            </div>

            <p v-if="form.specifications.length === 0" class="text-xs text-muted">
              No specifications added yet.
            </p>

            <div
              v-for="(spec, idx) in form.specifications"
              :key="idx"
              class="flex items-center gap-2"
            >
              <UInput v-model="spec.name" placeholder="Feature (e.g., Fuel)" class="w-2/5" />
              <UInput v-model="spec.value" placeholder="Value (e.g., Petrol)" class="flex-1" />
              <UButton
                round
                size="xs"
                color="error"
                variant="ghost"
                icon="i-mdi-delete-outline"
                @click="removeSpec(idx)"
              />
            </div>
          </div>
        </div>
        <!-- Right Column (4 cols) -->
        <div class="space-y-5 lg:col-span-4">
          <!-- Pricing Card -->
          <div class="space-y-4 rounded-2xl border border-default bg-default p-4 sm:p-5">
            <h2 class="text-base font-bold text-highlighted">Pricing & Deposit</h2>

            <div class="grid grid-cols-12 gap-2">
              <UFormField label="Rate Amount *" class="col-span-7">
                <UInput v-model.number="form.rate_amount" type="number" min="1" class="w-full" />
              </UFormField>

              <UFormField label="Per *" class="col-span-5">
                <USelect v-model="form.rate_unit" :items="paymentPlanOpts" class="w-full" />
              </UFormField>
            </div>

            <UFormField
              label="Refundable Security Deposit"
              hint="Set to 0 if no deposit is required"
            >
              <UInput v-model.number="form.security_deposit" type="number" min="0" class="w-full" />
            </UFormField>
          </div>

          <!-- Location Card -->
          <div class="space-y-4 rounded-2xl border border-default bg-default p-4 sm:p-5">
            <h2 class="text-base font-bold text-highlighted">Pickup Location</h2>

            <UFormField label="Island / State">
              <UInput v-model="form.state" placeholder="e.g., Santiago" class="w-full" />
            </UFormField>

            <UFormField label="City / Area">
              <UInput v-model="form.city" placeholder="e.g., Praia" class="w-full" />
            </UFormField>

            <UFormField label="Pickup Address / Landmark">
              <UInput
                v-model="form.pickup_address"
                placeholder="e.g., Achada Santo António"
                class="w-full"
              />
            </UFormField>
          </div>

          <!-- Visibility Card -->
          <div class="space-y-3 rounded-2xl border border-default bg-default p-4 sm:p-5">
            <h2 class="text-base font-bold text-highlighted">Visibility</h2>

            <div class="flex items-center justify-between">
              <span class="text-sm text-default">Available to Book</span>
              <USwitch v-model="form.is_available" color="success" />
            </div>

            <div class="flex items-center justify-between">
              <span class="text-sm text-default">Published on Marketplace</span>
              <USwitch v-model="form.published" color="primary" />
            </div>
          </div>
        </div>
      </div>
    </form>
  </div>
</template>
