<script setup lang="ts">
type ItemRow = Database['public']['Tables']['items']['Row']
type VehicleTier = 'bicycle' | 'motorcycle' | 'tricycle' | 'van'

const { initialItem } = defineProps<{
  // oxlint-disable-next-line vue/require-default-prop
  initialItem?: ItemRow | undefined
}>()

const { pageTitle, setPageTitle } = usePageTitle()
const client = useSupabaseClient()
const toast = useToast()

const isEditMode = ref(Boolean(initialItem))

const { isSaving, isUploading, uploadItemImages, removeItemImage, createItem, updateItem } =
  useSellerProducts()

const { data: catData } = await useCategories()
const { data: makers, refresh: refreshMakers } = await useItemMakers()
const { categories, subCategories, groupCategories } = catData.value

const existingImages = ref<string[]>(
  Array.isArray(initialItem?.images)
    ? initialItem.images.filter((u): u is string => typeof u === 'string')
    : []
)
const removedExistingUrls = ref<string[]>([])
const firstPendingPreviewUrl = ref<string | null>(null)

const vehicleTierOptions: { label: string; value: VehicleTier; hint: string }[] = [
  { label: 'Dispatch Motorcycle (Standard Parcel)', value: 'motorcycle', hint: 'Up to 15 kg' },
  {
    label: 'Tricycle / Keke (Medium / Bulky)',
    value: 'tricycle',
    hint: '15–120 kg (e.g. TV, microwave, bags)'
  },
  {
    label: 'Mini Van / Pickup (Heavy Appliance)',
    value: 'van',
    hint: 'Over 120 kg (e.g. fridge, generator)'
  }
]

const form = reactive({
  name: initialItem?.name ?? '',
  price: initialItem?.price ?? null,
  discount_percent: initialItem?.discount_percent ?? 0,
  qty_in_store: initialItem?.qty_in_store ?? null,
  weight_kg: Number((initialItem as { weight_kg?: number | null } | undefined)?.weight_kg ?? 1),
  required_vehicle: ((initialItem as { required_vehicle?: VehicleTier | null } | undefined)
    ?.required_vehicle ?? 'motorcycle') as VehicleTier,
  condition: ((initialItem as { condition?: ItemCondition } | undefined)?.condition ??
    'new') as ItemCondition,
  condition_note:
    (initialItem as { condition_note?: string | null } | undefined)?.condition_note ?? '',
  maker: initialItem?.maker ?? undefined,
  category_id: initialItem?.category_id ?? undefined,
  sub_category_id: initialItem?.sub_category_id ?? undefined,
  group_category_id: initialItem?.group_category_id
    ? Number(initialItem.group_category_id)
    : undefined,
  specifications: (initialItem?.specifications as ItemSpecification[] | null) ?? [],
  variants: parseItemVariants(initialItem?.variants) as ItemVariant[],
  overview: initialItem?.overview ?? '',
  description: initialItem?.description ?? '',
  published: initialItem?.published ?? false,
  pendingFiles: [] as File[]
})

watch(
  () => form.weight_kg,
  w => {
    const kg = Number(w ?? 0)
    if (kg > 120 && form.required_vehicle !== 'van') {
      form.required_vehicle = 'van'
    } else if (kg > 15 && kg <= 120 && form.required_vehicle === 'motorcycle') {
      form.required_vehicle = 'tricycle'
    }
  }
)
const productSchema = createProductFormSchema(() => existingImages.value.length)

const conditionItems = ITEM_CONDITIONS.map(c => ({
  label: c.label,
  value: c.value
}))

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: isEditMode.value ? 'Edit Product' : 'Add New Product',
    caption: isEditMode.value
      ? 'Update pricing, stock quantity, photos, or visibility'
      : 'List a new item for shoppers on Trove'
  })
})

const formattedPrice = computed(() => usePriceFormatter(form.price || 0))
const discountedPrice = computed(() =>
  applyItemDiscount(Number(form.price) || 0, Number(form.discount_percent) || 0)
)
const livePreviewThumb = computed(
  () => existingImages.value[0] || firstPendingPreviewUrl.value || '/store/bg-1.jpg'
)

const makerItems = computed(() => (makers.value ?? []).map(m => ({ label: m.name, value: m.id })))
const categoryItems = computed(() => categories.map(c => ({ label: c.name, value: c.id })))

const subCategoryItems = computed(() =>
  subCategories
    .filter(sub => sub.cat_id === form.category_id)
    .map(sub => ({ label: sub.name, value: sub.id }))
)

const groupCategoryItems = computed(() =>
  groupCategories
    .filter(grp => grp.cat_id === form.category_id && grp.sub_id === form.sub_category_id)
    .map(grp => ({ label: grp.name, value: grp.id }))
)
function handleCategoryChange() {
  form.sub_category_id = undefined
  form.group_category_id = undefined
}

function handleSubCategoryChange() {
  form.group_category_id = undefined
}

async function handleCreateMaker(name: string) {
  const cleanName = capitalizedSentence(name.trim())
  if (!cleanName) {
    return
  }
  const { data, error } = await client
    .from('makers')
    .insert({ name: cleanName })
    .select()
    .maybeSingle()

  if (error) {
    notify({ message: error.message, type: 'negative', icon: 'i-mdi-alert-circle-outline' })
    return
  }

  await refreshMakers()
  if (data?.id) {
    form.maker = data.id
  }
}

function syncFirstPendingPreview(files: File[]) {
  if (firstPendingPreviewUrl.value) {
    URL.revokeObjectURL(firstPendingPreviewUrl.value)
    firstPendingPreviewUrl.value = null
  }
  const [first] = files
  if (first) {
    firstPendingPreviewUrl.value = URL.createObjectURL(first)
  }
}

onBeforeUnmount(() => {
  if (firstPendingPreviewUrl.value) {
    URL.revokeObjectURL(firstPendingPreviewUrl.value)
  }
})

function onFilesAdded(files: File[]) {
  form.pendingFiles = files
  syncFirstPendingPreview(files)
}

function deleteExistingImage(imgUrl: string) {
  const index = existingImages.value.indexOf(imgUrl)
  if (index !== -1) {
    removedExistingUrls.value.push(imgUrl)
    existingImages.value.splice(index, 1)
  }
}

function deletePendingFile(fileItem: File) {
  const index = form.pendingFiles.findIndex(file => file.name === fileItem.name)
  if (index !== -1) {
    form.pendingFiles.splice(index, 1)
    syncFirstPendingPreview(form.pendingFiles)
  }
}

function changeExistingCoverImg(imgUrl: string) {
  const index = existingImages.value.indexOf(imgUrl)
  if (index > 0) {
    const [selected] = existingImages.value.splice(index, 1)
    if (selected) {
      existingImages.value.unshift(selected)
    }
  }
}
async function handleSubmit() {
  const uploadedUrls = form.pendingFiles.length
    ? await uploadItemImages(form.pendingFiles, form.name)
    : []

  const verb = (dtm: number) => (dtm === 1 ? 'is' : 'are')
  const isPlural = (dtm: number) => (dtm === 1 ? '' : 's')

  if (form.pendingFiles.length && uploadedUrls.length === 0 && existingImages.value.length > 0) {
    const newPronoun = form.pendingFiles.length === 1 ? 'it' : 'them'

    notify({
      message: 'Image Upload Error',
      caption: `There was an error with the new image${isPlural(form.pendingFiles.length)}
        and could not upload ${newPronoun}. The old image${isPlural(existingImages.value.length)} ${verb(existingImages.value.length)} saved.`,
      type: 'warning',
      replace: true,
      duration: 0
    })
  } else if (uploadedUrls.length === 0 && existingImages.value.length === 0) {
    notify({
      message: 'Image Upload Error',
      caption: `We couldn't process your image${isPlural(uploadedUrls.length)}! Please upload allowed size and format.`,
      type: 'negative',
      replace: true,
      duration: 0
    })
    return
  }

  const finalImages = [...existingImages.value, ...uploadedUrls]

  const cleanVariants = form.variants.map(v => ({
    color: v.color.trim(),
    size: v.size.trim(),
    price: Number(v.price),
    qty: Math.max(0, Math.floor(Number(v.qty) || 0))
  }))
  form.variants = cleanVariants

  const cleanWeight = Math.max(0.1, Number(form.weight_kg) || 1)
  const effectiveVehicle: VehicleTier =
    form.required_vehicle === 'van' || cleanWeight > 120
      ? 'van'
      : form.required_vehicle === 'tricycle' || cleanWeight > 15
        ? 'tricycle'
        : form.required_vehicle || 'motorcycle'

  const { pendingFiles: _ignoredFiles, ...restForm } = form

  const payload = {
    ...restForm,
    weight_kg: cleanWeight,
    required_vehicle: effectiveVehicle,
    condition_note: form.condition === 'new' ? null : form.condition_note.trim() || null,
    images: finalImages,
    slug: slugify(form.name)
  } as unknown as ItemInsertPayload

  const saved =
    isEditMode.value && initialItem
      ? await updateItem(initialItem.item_id, payload)
      : await createItem(payload)

  if (!saved) {
    return
  }

  if (removedExistingUrls.value.length) {
    await Promise.allSettled(
      removedExistingUrls.value.map(() => removeItemImage(removedExistingUrls.value, form.name))
    )
  }

  await navigateTo('/store/products', { replace: true })
}
</script>

<template>
  <UForm
    :schema="productSchema"
    :state="form"
    class="space-y-5 pb-24 lg:pb-6"
    @submit="handleSubmit"
  >
    <!-- Top Studio Header & Section Quick-Jump Bar -->
    <div
      class="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-5"
    >
      <div class="flex flex-wrap items-center gap-2">
        <UButton
          to="/store/products"
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-arrow-left"
          label="Catalog"
          class="min-h-10 rounded-full px-4 font-bold"
        />

        <div class="hidden flex-wrap gap-1.5 md:flex">
          <a
            href="#sec-photos"
            class="rounded-full bg-elevated px-3 py-1.5 text-xs font-bold text-muted transition hover:text-primary"
          >
            1. Photos
          </a>
          <a
            href="#sec-pricing"
            class="rounded-full bg-elevated px-3 py-1.5 text-xs font-bold text-muted transition hover:text-primary"
          >
            2. Pricing & Logistics
          </a>
          <a
            href="#sec-org"
            class="rounded-full bg-elevated px-3 py-1.5 text-xs font-bold text-muted transition hover:text-primary"
          >
            3. Category & Specs
          </a>
          <a
            href="#sec-story"
            class="rounded-full bg-elevated px-3 py-1.5 text-xs font-bold text-muted transition hover:text-primary"
          >
            4. Descriptions
          </a>
        </div>
      </div>

      <div class="hidden items-center gap-2.5 lg:flex">
        <UButton
          color="neutral"
          variant="ghost"
          label="Cancel"
          to="/store/products"
          class="min-h-11 rounded-full px-5 font-semibold"
        />
        <UButton
          type="submit"
          size="lg"
          color="primary"
          variant="solid"
          icon="i-mdi-content-save-outline"
          :label="isEditMode ? 'Save Changes' : 'Publish Product'"
          class="min-h-11 rounded-full px-6 font-extrabold"
          :loading="isSaving || isUploading"
          :disabled="isSaving || isUploading"
        />
      </div>
    </div>

    <!-- Main 12-Column Studio Layout -->
    <div class="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      <!-- Left Main Column (8 cols) -->
      <div class="space-y-5 lg:col-span-8">
        <!-- 1. Product Images Card -->
        <div
          id="sec-photos"
          class="scroll-mt-20 space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="flex-1">
              <h2 class="text-base font-extrabold text-highlighted">1. Product Gallery *</h2>
              <p class="text-xs text-muted">
                Up to 6 images (JPG, PNG, WebP • max 5MB each). First image is the storefront cover.
              </p>
            </div>
            <UBadge color="primary" variant="subtle" size="md" class="font-extrabold">
              {{ existingImages.length + form.pendingFiles.length }} / 6
            </UBadge>
          </div>

          <UFormField name="pendingFiles">
            <ProductsImagesUploader
              :initial-images="existingImages"
              @on-files-added="onFilesAdded"
              @on-delete-image="deleteExistingImage"
              @on-delete-pending-files="deletePendingFile"
              @on-change-cover-img="changeExistingCoverImg"
            />
          </UFormField>
        </div>
        <!-- 2. Basic Information & Pricing -->
        <div
          id="sec-pricing"
          class="scroll-mt-20 space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6"
        >
          <div>
            <h2 class="text-base font-extrabold text-highlighted">2. Pricing & Stock</h2>
            <p class="text-xs text-muted">
              Set your base price, optional discount, and available stock
            </p>
          </div>

          <UFormField label="Product Name *" name="name">
            <UInput
              v-model="form.name"
              size="lg"
              placeholder="e.g., Studio Wireless Headphones"
              class="w-full"
              @blur="form.name = capitalizedSentence(form.name)"
            />
          </UFormField>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <UFormField
              label="Price *"
              name="price"
              :hint="form.price ? `Formatted: ${formattedPrice}` : undefined"
            >
              <UInput v-model.number="form.price" size="lg" type="number" min="0" class="w-full" />
            </UFormField>

            <UFormField label="Stock Quantity *" name="qty_in_store">
              <UInput
                v-model.number="form.qty_in_store"
                size="lg"
                type="number"
                min="0"
                class="w-full"
              />
            </UFormField>

            <UFormField
              label="Discount (%)"
              name="discount_percent"
              hint="Leave at 0 for regular price (0–95%)"
            >
              <UInput
                v-model.number="form.discount_percent"
                size="lg"
                type="number"
                min="0"
                max="95"
                step="1"
                icon="i-mdi-offer"
                class="w-full"
              />
            </UFormField>

            <div
              v-if="Number(form.discount_percent) > 0 && Number(form.price) > 0"
              class="flex flex-col justify-center rounded-2xl border border-success/30 bg-success/10 px-4 py-3 text-xs"
            >
              <span class="text-sm font-extrabold text-success">
                Shoppers pay {{ usePriceFormatter(discountedPrice) }}
              </span>
              <del class="text-muted">Original {{ usePriceFormatter(Number(form.price)) }}</del>
            </div>
          </div>
        </div>

        <!-- Shipping Weight & Rider Vehicle Tier -->
        <div class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-base font-extrabold text-highlighted">
                Shipping Weight & Dispatch Vehicle
              </h2>
              <p class="text-xs text-muted">
                Ensures Trove dispatches a Keke or Mini Van automatically for bulky/heavy items
              </p>
            </div>
            <UBadge
              :color="form.required_vehicle === 'motorcycle' ? 'primary' : 'warning'"
              variant="subtle"
              size="sm"
              class="rounded-full font-extrabold uppercase"
            >
              {{
                form.required_vehicle === 'van'
                  ? 'Mini Van'
                  : form.required_vehicle === 'tricycle'
                    ? 'Tricycle (Keke)'
                    : 'Motorcycle'
              }}
            </UBadge>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <UFormField
              label="Estimated Weight (kg) *"
              name="weight_kg"
              hint="Auto-escalates to Tricycle (>15 kg) or Van (>120 kg)"
            >
              <UInput
                v-model.number="form.weight_kg"
                size="lg"
                type="number"
                min="0.1"
                step="0.5"
                icon="i-mdi-weight-kilogram"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Required Dispatch Vehicle *" name="required_vehicle">
              <USelect
                v-model="form.required_vehicle"
                size="lg"
                :items="vehicleTierOptions"
                value-key="value"
                class="w-full"
              />
            </UFormField>
          </div>
        </div>

        <!-- Color & Size Variants -->
        <ProductsVariantEditor v-model="form.variants" :default-price="form.price ?? 0" />
      </div>
      <!-- Right Column (4 cols): Live Preview, Organization & Specs -->
      <div id="sec-org" class="scroll-mt-20 space-y-5 lg:col-span-4">
        <!-- Live Buyer Card Preview -->
        <div class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-5">
          <div class="flex items-center justify-between">
            <span class="text-xs font-extrabold tracking-wider text-muted uppercase">
              Storefront Preview
            </span>
            <UBadge
              :color="form.published ? 'success' : 'neutral'"
              variant="subtle"
              size="xs"
              :label="form.published ? 'Live' : 'Draft'"
            />
          </div>

          <div class="overflow-hidden rounded-2xl border border-default bg-elevated/30">
            <div class="relative aspect-4/3 w-full bg-white">
              <img :src="livePreviewThumb" alt="Preview" class="size-full object-contain p-2" />
              <UBadge
                v-if="Number(form.discount_percent) > 0"
                color="error"
                variant="solid"
                size="xs"
                :label="`-${form.discount_percent}%`"
                class="absolute top-2.5 left-2.5 font-extrabold"
              />
            </div>

            <div class="space-y-1 p-3.5">
              <div class="line-clamp-2 text-sm font-extrabold text-highlighted">
                {{ form.name.trim() || 'Your Product Name' }}
              </div>
              <div class="flex items-baseline gap-2 pt-0.5">
                <span class="text-base font-extrabold text-primary">
                  {{
                    Number(form.discount_percent) > 0
                      ? usePriceFormatter(discountedPrice)
                      : formattedPrice
                  }}
                </span>
                <del v-if="Number(form.discount_percent) > 0" class="text-xs text-muted">
                  {{ formattedPrice }}
                </del>
              </div>
            </div>
          </div>
        </div>
        <!-- Condition, Organization & Visibility -->
        <div class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-5">
          <h2 class="text-base font-extrabold text-highlighted">3. Condition & Category</h2>

          <UFormField label="Item Condition *" name="condition">
            <USelect
              v-model="form.condition"
              size="lg"
              :items="conditionItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField
            v-if="form.condition !== 'new'"
            label="Condition Note (Optional)"
            name="condition_note"
            hint="Describe wear, age, or included accessories"
          >
            <UInput
              v-model="form.condition_note"
              size="lg"
              placeholder="e.g., Used 3 months, clean screen, with charger"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Manufacturer or Maker *" name="maker">
            <USelectMenu
              v-model="form.maker"
              size="lg"
              :items="makerItems"
              value-key="value"
              create-item
              placeholder="Select or type to add maker"
              class="w-full"
              @create="handleCreateMaker"
            />
          </UFormField>

          <UFormField label="Category *" name="category_id">
            <USelectMenu
              v-model="form.category_id"
              size="lg"
              :items="categoryItems"
              value-key="value"
              placeholder="Select category"
              class="w-full"
              @update:model-value="handleCategoryChange"
            />
          </UFormField>

          <UFormField
            v-if="subCategoryItems.length > 0"
            label="Sub Category *"
            name="sub_category_id"
          >
            <USelectMenu
              v-model="form.sub_category_id"
              size="lg"
              :items="subCategoryItems"
              value-key="value"
              placeholder="Select sub category"
              class="w-full"
              @update:model-value="handleSubCategoryChange"
            />
          </UFormField>

          <UFormField
            v-if="groupCategoryItems.length > 0"
            label="Group Category"
            name="group_category_id"
          >
            <USelectMenu
              v-model="form.group_category_id"
              size="lg"
              :items="groupCategoryItems"
              value-key="value"
              placeholder="Select group category"
              class="w-full"
            />
          </UFormField>

          <USeparator />

          <div class="flex min-h-12 items-center justify-between gap-3">
            <div>
              <div class="text-sm font-bold text-highlighted">Publish on Storefront</div>
              <p class="text-xs text-muted">
                {{ form.published ? 'Visible to shoppers' : 'Saved as hidden draft' }}
              </p>
            </div>
            <USwitch v-model="form.published" color="success" />
          </div>
        </div>

        <!-- Specifications -->
        <ProductsSpecificationEditor v-model="form.specifications" />
      </div>
      <!-- 4. Full Width Bottom: Rich Text Overview & Description -->
      <div
        id="sec-story"
        class="scroll-mt-20 space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6 lg:col-span-12"
      >
        <h2 class="text-base font-extrabold text-highlighted">
          4. Detailed Description & Overview
        </h2>

        <UFormField
          label="Short Overview *"
          name="overview"
          hint="Key highlights shown near the Add to Cart button"
        >
          <ProductsEditor v-model="form.overview" />
        </UFormField>

        <UFormField
          label="Full Description *"
          name="description"
          hint="Buyers feel safer when you explain condition, delivery, and returns policy"
        >
          <ProductsEditor v-model="form.description" />
        </UFormField>
      </div>
    </div>

    <!-- Fixed Thumb-Friendly Mobile Action Bar (Sits above the h-16 mobile dock) -->
    <div
      class="fixed inset-x-0 bottom-16 z-30 flex items-center gap-2.5 border-t border-default bg-default/95 px-4 py-3 backdrop-blur-md lg:hidden"
    >
      <UButton
        color="neutral"
        variant="outline"
        size="lg"
        label="Cancel"
        to="/store/products"
        class="min-h-12 rounded-2xl px-4 font-bold"
      />
      <UButton
        type="submit"
        size="lg"
        color="primary"
        variant="solid"
        icon="i-mdi-content-save-outline"
        :label="isEditMode ? 'Save Changes' : 'Publish Product'"
        class="min-h-12 flex-1 justify-center rounded-2xl font-extrabold"
        :loading="isSaving || isUploading"
        :disabled="isSaving || isUploading"
      />
    </div>
  </UForm>
</template>
