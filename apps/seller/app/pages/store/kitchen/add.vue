<script setup lang="ts">
import type { ModifierGroup } from '../../../../../../packages/shared/shared/utils/kitchen'

type KitchenCategoryValue = (typeof KITCHEN_CATEGORIES)[number]['value']

definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

const route = useRoute()
const { pageTitle, setPageTitle } = usePageTitle()
const supabase = useSupabaseClient<Database>()
const { sellerProfile, refresh: refreshSeller, uploadStoreAsset } = useSellerProfile()
const formatPrice = (price: number) => usePriceFormatter(price)

if (!sellerProfile.value) {
  await refreshSeller()
}

const sellerId = computed(() => sellerProfile.value?.id ?? null)
const editingId = computed(() => (route.query.id ? String(route.query.id) : null))

const isSaving = ref(false)
const pendingImageFile = ref<File | null>(null)
const pendingObjectUrl = ref<string | null>(null)
const imageInputRef = ref<HTMLInputElement | null>(null)

watch(pendingImageFile, file => {
  if (pendingObjectUrl.value) {
    URL.revokeObjectURL(pendingObjectUrl.value)
  }
  pendingObjectUrl.value = file ? URL.createObjectURL(file) : null
})

onBeforeUnmount(() => {
  if (pendingObjectUrl.value) {
    URL.revokeObjectURL(pendingObjectUrl.value)
  }
})

const dishForm = reactive({
  name: '',
  description: '',
  category: 'main_meals' as KitchenCategoryValue,
  orderType: 'instant' as 'instant' | 'preorder',
  price: 2500,
  discountPercent: 0,
  prepMinutes: 25,
  preorderNoticeHours: 24,
  minOrderQty: 1,
  requiresPackaging: true,
  isAvailable: true,
  published: true,
  imageUrl: '',
  modifierGroups: [] as ModifierGroup[]
})

const previewImageUrl = computed(
  () => pendingObjectUrl.value || dishForm.imageUrl || '/store/bg-1.jpg'
)

const previewEffectivePrice = computed(() => {
  const base = Math.max(0, Number(dishForm.price) || 0)
  const disc = Math.min(99, Math.max(0, Number(dishForm.discountPercent) || 0))
  return disc > 0 ? Math.round(base * (1 - disc / 100)) : base
})

if (editingId.value && sellerId.value) {
  const { data: existing } = await supabase
    .from('kitchen_menu_items')
    .select('*')
    .eq('id', editingId.value)
    .eq('seller_id', sellerId.value)
    .maybeSingle()

  if (existing) {
    dishForm.name = existing.name
    dishForm.description = existing.description ?? ''
    dishForm.category = (existing.category as KitchenCategoryValue) || 'main_meals'
    dishForm.orderType = existing.order_type === 'preorder' ? 'preorder' : 'instant'
    dishForm.price = Number(existing.price ?? 0)
    dishForm.discountPercent = Number(existing.discount_percent ?? 0)
    dishForm.prepMinutes = Number(existing.prep_minutes ?? 25)
    dishForm.preorderNoticeHours = Number(existing.preorder_notice_hours ?? 24)
    dishForm.minOrderQty = Number(existing.min_order_qty ?? 1)
    dishForm.requiresPackaging = Boolean(existing.requires_packaging)
    dishForm.isAvailable = Boolean(existing.is_available)
    dishForm.published = Boolean(existing.published)
    dishForm.imageUrl = existing.images?.[0] ?? ''
    dishForm.modifierGroups = Array.isArray(existing.modifier_groups)
      ? // oxlint-disable-next-line unicorn/prefer-structured-clone
        JSON.parse(JSON.stringify(existing.modifier_groups))
      : []
  }
}

function addModifierGroup() {
  dishForm.modifierGroups.push({
    id: `grp-${Date.now().toString(36)}`,
    title: '',
    required: false,
    maxSelect: 1,
    choices: [{ id: `ch-${Date.now().toString(36)}`, name: '', price: 0 }]
  })
}

function removeModifierGroup(gIdx: number) {
  dishForm.modifierGroups.splice(gIdx, 1)
}

function addModifierChoice(gIdx: number) {
  const grp = dishForm.modifierGroups[gIdx]
  if (!grp) {
    return
  }
  grp.choices.push({
    id: `ch-${Date.now().toString(36)}-${grp.choices.length}`,
    name: '',
    price: 0
  })
}

function removeModifierChoice(gIdx: number, cIdx: number) {
  const grp = dishForm.modifierGroups[gIdx]
  if (!grp) {
    return
  }
  grp.choices.splice(cIdx, 1)
}

async function handleImagePick(e: Event) {
  const input = e.target as HTMLInputElement
  const [file] = [...(input.files ?? [])]
  input.value = ''
  if (!file) {
    return
  }

  const { validFiles, errors } = await useValidateUploadedImages([file], {
    minDimensions: { width: 200, height: 200 },
    maxDimensions: { width: 6000, height: 6000 },
    maxFileSize: 5 * 1024 * 1024,
    acceptedTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxFilesCount: 1
  })

  const [compressed] = validFiles
  if (errors.length > 0 || !compressed) {
    notify({ message: errors[0] || 'Invalid dish image', type: 'warning' })
    return
  }
  pendingImageFile.value = compressed
}

async function handleSaveDish() {
  if (!sellerId.value) {
    return
  }
  if (!dishForm.name.trim()) {
    notify({ message: 'Please enter a dish name', type: 'warning' })
    return
  }

  isSaving.value = true
  try {
    let finalImageUrl = dishForm.imageUrl
    if (pendingImageFile.value) {
      const uploaded = await uploadStoreAsset(pendingImageFile.value, 'banner')
      if (uploaded) {
        finalImageUrl = uploaded
      }
    }

    const cleanModifiers = dishForm.modifierGroups
      .filter(g => g.title.trim())
      .map(g => ({
        id: g.id,
        title: g.title.trim(),
        required: Boolean(g.required),
        maxSelect: Math.max(1, Number(g.maxSelect) || 1),
        choices: g.choices
          .filter(c => c.name.trim())
          .map(c => ({
            id: c.id,
            name: c.name.trim(),
            price: Math.max(0, Number(c.price) || 0)
          }))
      }))
      .filter(g => g.choices.length > 0)

    const baseSlug = slugify(dishForm.name) || 'dish'
    const payload = {
      seller_id: sellerId.value,
      name: dishForm.name.trim(),
      description: dishForm.description.trim() || null,
      category: dishForm.category,
      order_type: dishForm.orderType,
      price: Math.max(0, Number(dishForm.price) || 0),
      discount_percent: Math.min(99, Math.max(0, Number(dishForm.discountPercent) || 0)),
      prep_minutes: Math.max(5, Number(dishForm.prepMinutes) || 25),
      preorder_notice_hours: Math.max(1, Number(dishForm.preorderNoticeHours) || 24),
      min_order_qty: Math.max(1, Number(dishForm.minOrderQty) || 1),
      requires_packaging: Boolean(dishForm.requiresPackaging),
      is_available: Boolean(dishForm.isAvailable),
      published: Boolean(dishForm.published),
      images: finalImageUrl ? [finalImageUrl] : [],
      modifier_groups:
        cleanModifiers as unknown as Database['public']['Tables']['kitchen_menu_items']['Insert']['modifier_groups']
    }

    if (editingId.value) {
      const { error } = await supabase
        .from('kitchen_menu_items')
        .update(payload)
        .eq('id', editingId.value)
        .eq('seller_id', sellerId.value)

      if (error) {
        throw error
      }
      notify({ message: 'Dish updated!', type: 'positive' })
    } else {
      const uniqueSlug = `${baseSlug}-${Date.now().toString(36)}`
      const { error } = await supabase
        .from('kitchen_menu_items')
        .insert({ ...payload, slug: uniqueSlug })

      if (error) {
        throw error
      }
      notify({ message: 'Dish added to your kitchen menu!', type: 'positive' })
    }

    await navigateTo('/store/kitchen')
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not save dish',
      type: 'negative'
    })
  } finally {
    isSaving.value = false
  }
}

useSeoMeta({ title: () => pageTitle.value.title })

watchEffect(() => {
  setPageTitle({
    title: editingId.value ? 'Edit Menu Dish' : 'Add Menu Dish',
    caption: 'Configure pricing, prep times, takeaway packaging, and swallow/protein add-ons'
  })
})
</script>
<template>
  <div class="mx-auto max-w-6xl space-y-5 p-4 pb-24 sm:p-6 lg:pb-8">
    <!-- Top Bar -->
    <div class="flex items-center justify-between gap-3">
      <UButton
        to="/store/kitchen"
        size="md"
        color="neutral"
        variant="outline"
        icon="i-mdi-arrow-left"
        label="Back to Menu"
        class="min-h-10 rounded-full px-4 font-bold"
      />

      <UBadge
        :color="dishForm.orderType === 'preorder' ? 'secondary' : 'warning'"
        variant="subtle"
        size="md"
        :label="dishForm.orderType === 'preorder' ? 'Event / Pre-Order Dish' : 'Instant Meal'"
        class="font-bold"
      />
    </div>

    <form
      class="grid grid-cols-1 items-start gap-6 lg:grid-cols-12"
      @submit.prevent="handleSaveDish"
    >
      <!-- Left Main Form Column (8 cols) -->
      <div class="space-y-5 lg:col-span-8">
        <!-- Photo & Order Mode Card -->
        <div class="overflow-hidden rounded-3xl border border-default bg-default shadow-xs">
          <div class="relative h-48 w-full bg-muted sm:h-56">
            <img :src="previewImageUrl" alt="Dish preview" class="size-full object-cover" />
            <input
              ref="imageInputRef"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              class="hidden"
              @change="handleImagePick"
            />
            <UButton
              type="button"
              size="md"
              color="neutral"
              variant="solid"
              icon="i-mdi-camera-outline"
              :label="
                pendingImageFile || dishForm.imageUrl ? 'Change Dish Photo' : 'Upload Dish Photo'
              "
              class="absolute right-3 bottom-3 min-h-10 rounded-full bg-slate-950/85 px-4 font-bold text-white shadow-md hover:bg-slate-950"
              @click="imageInputRef?.click()"
            />
          </div>

          <div class="space-y-4 p-4 sm:p-6">
            <div>
              <h2 class="text-base font-extrabold text-highlighted">Order Mode & Dish Details</h2>
              <p class="text-xs text-muted">
                Choose whether buyers can order immediately or schedule in advance
              </p>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                v-for="t in KITCHEN_ORDER_TYPES"
                :key="t.value"
                type="button"
                class="flex min-h-20 flex-col justify-center gap-1 rounded-2xl border p-4 text-left transition active:scale-[0.99]"
                :class="
                  dishForm.orderType === t.value
                    ? 'border-primary bg-primary/10 text-primary shadow-xs'
                    : 'border-default text-muted hover:border-primary/40'
                "
                @click="dishForm.orderType = t.value"
              >
                <div class="flex items-center gap-2 text-sm font-extrabold">
                  <UIcon :name="t.icon" class="size-5" />
                  <span>{{ t.label }}</span>
                </div>
                <span class="text-xs leading-snug opacity-85">{{ t.description }}</span>
              </button>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <UFormField label="Dish Name *">
                <UInput
                  v-model="dishForm.name"
                  size="lg"
                  placeholder="e.g., Smoky Party Jollof & Peppered Chicken"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Menu Category">
                <USelect
                  v-model="dishForm.category"
                  size="lg"
                  :items="KITCHEN_CATEGORIES.map(c => ({ label: c.label, value: c.value }))"
                  value-key="value"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Base Price (₦) *">
                <UInput
                  v-model.number="dishForm.price"
                  size="lg"
                  type="number"
                  min="0"
                  step="50"
                  class="w-full"
                />
              </UFormField>

              <UFormField v-if="dishForm.orderType === 'instant'" label="Est. Prep Time (Minutes)">
                <UInput
                  v-model.number="dishForm.prepMinutes"
                  size="lg"
                  type="number"
                  min="5"
                  max="180"
                  class="w-full"
                />
              </UFormField>

              <UFormField v-else label="Advance Notice Required (Hours)">
                <UInput
                  v-model.number="dishForm.preorderNoticeHours"
                  size="lg"
                  type="number"
                  min="2"
                  max="168"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Discount (%)">
                <UInput
                  v-model.number="dishForm.discountPercent"
                  size="lg"
                  type="number"
                  min="0"
                  max="90"
                  class="w-full"
                />
              </UFormField>

              <UFormField v-if="dishForm.orderType === 'preorder'" label="Minimum Order Quantity">
                <UInput
                  v-model.number="dishForm.minOrderQty"
                  size="lg"
                  type="number"
                  min="1"
                  max="500"
                  class="w-full"
                />
              </UFormField>
            </div>

            <UFormField label="Description & Ingredients">
              <UTextarea
                v-model="dishForm.description"
                :rows="3"
                placeholder="Describe portion size, spice level, or what comes included..."
                class="w-full"
              />
            </UFormField>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div
                class="flex min-h-14 items-center justify-between rounded-2xl border border-default p-3.5"
              >
                <div>
                  <div class="text-xs font-extrabold text-highlighted">Takeaway Packaging</div>
                  <p class="text-[11px] text-muted">Buyer picks from your pack tiers</p>
                </div>
                <USwitch v-model="dishForm.requiresPackaging" color="primary" />
              </div>

              <div
                class="flex min-h-14 items-center justify-between rounded-2xl border border-default p-3.5"
              >
                <div>
                  <div class="text-xs font-extrabold text-highlighted">Available on Menu</div>
                  <p class="text-[11px] text-muted">Visible and orderable immediately</p>
                </div>
                <USwitch v-model="dishForm.isAvailable" color="success" />
              </div>
            </div>
          </div>
        </div>
        <!-- Modifier / Add-On Groups Builder -->
        <div class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-base font-extrabold text-highlighted">Choices & Paid Extras</h2>
              <p class="text-xs text-muted">
                Create required selections (e.g., Choice of Swallow) or optional paid add-ons
              </p>
            </div>
            <UButton
              type="button"
              size="md"
              color="primary"
              variant="soft"
              icon="i-mdi-plus"
              label="Add Group"
              class="min-h-10 rounded-full px-4 font-bold"
              @click="addModifierGroup"
            />
          </div>

          <div
            v-if="dishForm.modifierGroups.length === 0"
            class="rounded-2xl border border-dashed border-default p-6 text-center text-xs text-muted"
          >
            No add-on groups yet. Tap <strong>Add Group</strong> to add swallow choices, extra
            meats, or drinks.
          </div>

          <div
            v-for="(grp, gIdx) in dishForm.modifierGroups"
            :key="grp.id"
            class="space-y-3 rounded-2xl border border-default bg-elevated/40 p-4"
          >
            <div class="flex items-center gap-2">
              <UInput
                v-model="grp.title"
                size="lg"
                placeholder="Group title (e.g., Choose Your Swallow)"
                class="flex-1"
              />
              <UButton
                type="button"
                size="md"
                color="error"
                variant="soft"
                icon="i-mdi-delete-outline"
                aria-label="Remove group"
                class="min-h-11 min-w-11 justify-center rounded-xl"
                @click="removeModifierGroup(gIdx)"
              />
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3 text-xs">
              <label class="flex min-h-9 items-center gap-2 font-semibold text-highlighted">
                <USwitch v-model="grp.required" size="sm" />
                <span>Required selection</span>
              </label>
              <div class="flex items-center gap-2">
                <span class="font-medium text-muted">Max portions buyer can pick:</span>
                <UInput
                  v-model.number="grp.maxSelect"
                  size="md"
                  type="number"
                  min="1"
                  max="20"
                  class="w-20"
                />
              </div>
            </div>

            <div class="space-y-2.5">
              <div v-for="(ch, cIdx) in grp.choices" :key="ch.id" class="flex items-center gap-2">
                <UInput
                  v-model="ch.name"
                  size="md"
                  placeholder="Option (e.g., Pounded Yam)"
                  class="flex-1"
                />
                <UInput
                  v-model.number="ch.price"
                  size="md"
                  type="number"
                  min="0"
                  step="50"
                  placeholder="0"
                  class="w-28"
                >
                  <template #leading>
                    <span class="text-xs text-muted">+₦</span>
                  </template>
                </UInput>
                <UButton
                  type="button"
                  size="md"
                  color="neutral"
                  variant="ghost"
                  icon="i-mdi-close"
                  aria-label="Remove option"
                  class="min-h-10 min-w-10 justify-center rounded-xl"
                  @click="removeModifierChoice(gIdx, cIdx)"
                />
              </div>

              <UButton
                type="button"
                size="md"
                color="primary"
                variant="ghost"
                icon="i-mdi-plus"
                label="Add Option"
                class="min-h-10 rounded-xl font-bold"
                @click="addModifierChoice(gIdx)"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- Right Sticky Buyer Card Preview & Publish Column (4 cols) -->
      <div class="space-y-4 lg:sticky lg:top-20 lg:col-span-4">
        <div class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-5">
          <div class="text-xs font-extrabold tracking-wider text-muted uppercase">
            Live Buyer Card Preview
          </div>

          <div class="overflow-hidden rounded-2xl border border-default bg-elevated/30">
            <div class="relative aspect-4/3 w-full bg-muted">
              <img :src="previewImageUrl" alt="Preview" class="size-full object-cover" />
              <UBadge
                :color="dishForm.orderType === 'preorder' ? 'secondary' : 'primary'"
                variant="solid"
                size="xs"
                :label="
                  dishForm.orderType === 'preorder'
                    ? `${dishForm.preorderNoticeHours}h Pre-Order`
                    : `${dishForm.prepMinutes}m`
                "
                class="absolute top-2.5 left-2.5 font-bold"
              />
            </div>

            <div class="space-y-1 p-3.5">
              <div class="text-[11px] font-semibold text-muted">
                {{ sellerProfile?.business_name || 'Your Kitchen' }}
              </div>
              <div class="line-clamp-1 text-sm font-extrabold text-highlighted">
                {{ dishForm.name.trim() || 'Your Dish Name' }}
              </div>
              <div class="pt-1">
                <span class="text-base font-extrabold text-primary">
                  {{ formatPrice(previewEffectivePrice) }}
                </span>
                <span
                  v-if="dishForm.discountPercent > 0"
                  class="ml-1.5 text-xs text-dimmed line-through"
                >
                  {{ formatPrice(Number(dishForm.price) || 0) }}
                </span>
              </div>
            </div>
          </div>

          <div class="hidden flex-col gap-2 pt-2 lg:flex">
            <UButton
              type="submit"
              block
              size="lg"
              color="primary"
              variant="solid"
              icon="i-mdi-content-save-outline"
              :label="editingId ? 'Save Dish Changes' : 'Publish Dish to Menu'"
              class="min-h-12 rounded-2xl font-extrabold"
              :loading="isSaving"
            />
            <UButton
              to="/store/kitchen"
              block
              size="md"
              color="neutral"
              variant="ghost"
              label="Cancel"
              class="min-h-10 rounded-2xl"
            />
          </div>
        </div>
      </div>

      <!-- Fixed Mobile Bottom Save Bar (< 1024px, sits above mobile dock) -->
      <div
        class="fixed inset-x-0 bottom-16 z-30 flex items-center gap-2.5 border-t border-default bg-default/95 px-4 py-3 backdrop-blur-md lg:hidden"
      >
        <UButton
          to="/store/kitchen"
          size="lg"
          color="neutral"
          variant="outline"
          label="Cancel"
          class="min-h-12 rounded-2xl px-4 font-bold"
        />
        <UButton
          type="submit"
          size="lg"
          color="primary"
          variant="solid"
          icon="i-mdi-content-save-outline"
          :label="editingId ? 'Save Changes' : 'Publish Dish'"
          class="min-h-12 flex-1 justify-center rounded-2xl font-extrabold"
          :loading="isSaving"
        />
      </div>
    </form>
  </div>
</template>
