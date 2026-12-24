<script setup lang="ts">
type ItemRow = Database['public']['Tables']['items']['Row']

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

const form = reactive({
  name: initialItem?.name ?? '',
  price: initialItem?.price ?? null,
  discount_percent: initialItem?.discount_percent ?? 0,
  qty_in_store: initialItem?.qty_in_store ?? null,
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
    toast.add({ title: error.message, color: 'error', icon: 'i-mdi-alert-circle-outline' })
    return
  }

  await refreshMakers()
  if (data?.id) {
    form.maker = data.id
  }
}

function onFilesAdded(files: File[]) {
  form.pendingFiles = files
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

  const { pendingFiles: _ignoredFiles, ...restForm } = form

  const payload = {
    ...restForm,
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
  <UForm :schema="productSchema" :state="form" class="space-y-5" @submit="handleSubmit">
    <!-- Top Action Bar -->
    <div
      class="flex flex-wrap w-full items-center justify-between rounded-2xl sm:justify-end gap-2 border border-default bg-default p-4 sm:p-5"
    >
      <UButton
        color="secondary"
        variant="outline"
        label="Cancel"
        to="/store/products"
        class="rounded-full px-5"
      />
      <UButton
        type="submit"
        color="primary"
        variant="solid"
        icon="i-mdi-content-save-outline"
        :label="isEditMode ? 'Save Changes' : 'Publish Product'"
        class="rounded-full px-6 font-bold"
        :loading="isSaving || isUploading"
        :disabled="isSaving || isUploading"
      />
    </div>

    <!-- Main 2-Column Grid -->
    <div class="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      <!-- Left Column (8 cols): Photos, Basic Info & Variants -->
      <div class="space-y-5 lg:col-span-8">
        <!-- Product Images -->
        <div class="space-y-3 rounded-2xl border border-default bg-default p-4 sm:p-5">
          <div class="flex items-start justify-between gap-2">
            <div class="flex-1">
              <h2 class="text-base font-bold text-highlighted">Product Images *</h2>
              <p class="text-xs text-muted">
                Up to 6 images (JPG, PNG, WebP • max 5MB each). First image is the cover.
              </p>
            </div>
            <UBadge color="primary" variant="outline">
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

        <!-- Basic Information -->
        <div class="space-y-4 rounded-2xl border border-default bg-default p-4 sm:p-5">
          <h2 class="text-base font-bold text-highlighted">Basic Information</h2>

          <UFormField label="Product Name *" name="name">
            <UInput
              v-model="form.name"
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
              <UInput v-model.number="form.price" type="number" min="0" class="w-full" />
            </UFormField>

            <UFormField label="Stock Quantity *" name="qty_in_store">
              <UInput v-model.number="form.qty_in_store" type="number" min="0" class="w-full" />
            </UFormField>

            <UFormField
              label="Discount (%)"
              name="discount_percent"
              hint="Leave at 0 for regular price (0–95%)"
            >
              <UInput
                v-model.number="form.discount_percent"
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
              class="flex flex-col justify-center rounded-xl border border-success/30 bg-success/10 px-3.5 py-2 text-xs"
            >
              <span class="font-bold text-success">
                Shoppers pay
                {{
                  usePriceFormatter(
                    applyItemDiscount(Number(form.price), Number(form.discount_percent))
                  )
                }}
              </span>
              <del class="text-muted">Original {{ usePriceFormatter(Number(form.price)) }}</del>
            </div>
          </div>
        </div>

        <!-- Color & Size Variants -->
        <ProductsVariantEditor v-model="form.variants" :default-price="form.price ?? 0" />
      </div>

      <!-- Right Column (4 cols): Condition, Organization, Status & Specifications -->
      <div class="space-y-5 lg:col-span-4">
        <div class="space-y-4 rounded-2xl border border-default bg-default p-4 sm:p-5">
          <h2 class="text-base font-bold text-highlighted">Condition, Organization & Status</h2>

          <div class="grid grid-cols-1 gap-4">
            <UFormField label="Item Condition *" name="condition">
              <USelect
                v-model="form.condition"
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
                placeholder="e.g., Used 3 months, clean screen, with charger"
                class="w-full"
              />
            </UFormField>
          </div>

          <UFormField label="Manufacturer or Maker *" name="maker">
            <USelectMenu
              v-model="form.maker"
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
              :items="groupCategoryItems"
              value-key="value"
              placeholder="Select group category"
              class="w-full"
            />
          </UFormField>

          <USeparator />

          <div class="flex items-center justify-between gap-3">
            <div>
              <div class="text-sm font-semibold text-highlighted">Publish on Storefront</div>
              <p class="text-xs text-muted">
                {{ form.published ? 'Visible to buyers' : 'Saved as hidden draft' }}
              </p>
            </div>
            <USwitch v-model="form.published" color="success" />
          </div>
        </div>

        <!-- Specifications -->
        <ProductsSpecificationEditor v-model="form.specifications" />
      </div>

      <!-- Full Width Bottom: Rich Text Overview & Description -->
      <div class="space-y-4 rounded-2xl border border-default bg-default p-4 sm:p-5 lg:col-span-12">
        <h2 class="text-base font-bold text-highlighted">Detailed Description & Overview</h2>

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
    <div
      class="flex justify-around items-center rounded-2xl gap-3 lg:hidden border border-default bg-default p-4 sm:p-5"
    >
      <UButton
        color="error"
        variant="outline"
        label="Cancel"
        to="/store/products"
        class="rounded-full px-5"
      />
      <UButton
        type="submit"
        color="primary"
        variant="solid"
        icon="i-mdi-content-save-outline"
        :label="isEditMode ? 'Save Changes' : 'Publish Product'"
        class="rounded-full px-6 font-bold"
        :loading="isSaving || isUploading"
        :disabled="isSaving || isUploading"
      />
    </div>
  </UForm>
</template>
