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

if (!sellerProfile.value) {
  await refreshSeller()
}

const sellerId = computed(() => sellerProfile.value?.id ?? null)
const editingId = computed(() => (route.query.id ? String(route.query.id) : null))

const isSaving = ref(false)
const pendingImageFile = ref<File | null>(null)
const imageInputRef = ref<HTMLInputElement | null>(null)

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

// Load existing dish when ?id=<uuid> is passed for editing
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
  <div class="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
    <div class="flex items-center justify-between">
      <UButton
        to="/store/kitchen"
        color="neutral"
        variant="ghost"
        icon="i-mdi-arrow-left"
        label="Back to Menu"
      />
    </div>

    <form class="space-y-5" @submit.prevent="handleSaveDish">
      <!-- Basic Dish Info & Order Type -->
      <div class="space-y-4 rounded-2xl border border-default bg-default p-4 sm:p-6">
        <h2 class="text-base font-bold text-highlighted">Dish Details & Order Mode</h2>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            v-for="t in KITCHEN_ORDER_TYPES"
            :key="t.value"
            type="button"
            class="flex flex-col gap-1 rounded-xl border p-3.5 text-left transition"
            :class="
              dishForm.orderType === t.value
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-default text-muted hover:border-primary/40'
            "
            @click="dishForm.orderType = t.value"
          >
            <div class="flex items-center gap-1.5 text-xs font-bold">
              <UIcon :name="t.icon" class="size-4" />
              <span>{{ t.label }}</span>
            </div>
            <span class="text-[11px] leading-snug opacity-85">{{ t.description }}</span>
          </button>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <UFormField label="Dish Name *">
            <UInput
              v-model="dishForm.name"
              placeholder="e.g., Smoky Party Jollof & Peppered Chicken"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Menu Category">
            <USelect
              v-model="dishForm.category"
              :items="KITCHEN_CATEGORIES.map(c => ({ label: c.label, value: c.value }))"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Base Price (₦) *">
            <UInput
              v-model.number="dishForm.price"
              type="number"
              min="0"
              step="50"
              class="w-full"
            />
          </UFormField>

          <UFormField v-if="dishForm.orderType === 'instant'" label="Est. Prep Time (Minutes)">
            <UInput
              v-model.number="dishForm.prepMinutes"
              type="number"
              min="5"
              max="180"
              class="w-full"
            />
          </UFormField>

          <UFormField v-else label="Advance Notice Required (Hours)">
            <UInput
              v-model.number="dishForm.preorderNoticeHours"
              type="number"
              min="2"
              max="168"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Discount (%)">
            <UInput
              v-model.number="dishForm.discountPercent"
              type="number"
              min="0"
              max="90"
              class="w-full"
            />
          </UFormField>

          <UFormField v-if="dishForm.orderType === 'preorder'" label="Minimum Order Quantity">
            <UInput
              v-model.number="dishForm.minOrderQty"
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

        <!-- Dish Photo & Packaging Toggle -->
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="flex items-center justify-between rounded-xl border border-default p-3.5">
            <div class="min-w-0">
              <div class="text-xs font-bold text-highlighted">Dish Photo</div>
              <div class="truncate text-[11px] text-muted">
                {{
                  pendingImageFile
                    ? pendingImageFile.name
                    : dishForm.imageUrl
                      ? 'Photo uploaded'
                      : 'JPG/PNG/WebP'
                }}
              </div>
            </div>
            <input
              ref="imageInputRef"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              class="hidden"
              @change="handleImagePick"
            />
            <UButton
              type="button"
              size="xs"
              color="primary"
              variant="outline"
              icon="i-mdi-camera-outline"
              label="Upload"
              class="rounded-full"
              @click="imageInputRef?.click()"
            />
          </div>

          <div class="flex items-center justify-between rounded-xl border border-default p-3.5">
            <div>
              <div class="text-xs font-bold text-highlighted">Takeaway Packaging</div>
              <p class="text-[11px] text-muted">Buyer picks from your pack tiers</p>
            </div>
            <USwitch v-model="dishForm.requiresPackaging" color="primary" />
          </div>
        </div>
      </div>

      <!-- Modifier / Add-On Groups Builder -->
      <div class="space-y-4 rounded-2xl border border-default bg-default p-4 sm:p-6">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-base font-bold text-highlighted">Choices & Paid Extras</h2>
            <p class="text-xs text-muted">
              Create required selections (e.g., Choice of Swallow) or optional paid add-ons
            </p>
          </div>
          <UButton
            type="button"
            size="xs"
            color="primary"
            variant="soft"
            icon="i-mdi-plus"
            label="Add Group"
            class="rounded-full"
            @click="addModifierGroup"
          />
        </div>

        <div
          v-if="dishForm.modifierGroups.length === 0"
          class="rounded-xl border border-dashed border-default p-6 text-center text-xs text-muted"
        >
          No add-on groups yet. Click <strong>Add Group</strong> to add swallow choices, extra
          meats, or drinks.
        </div>

        <div
          v-for="(grp, gIdx) in dishForm.modifierGroups"
          :key="grp.id"
          class="space-y-3 rounded-xl border border-default bg-muted/20 p-4"
        >
          <div class="flex items-center gap-2">
            <UInput
              v-model="grp.title"
              placeholder="Group title (e.g., Choose Your Swallow)"
              class="flex-1"
            />
            <UButton
              type="button"
              size="xs"
              color="error"
              variant="ghost"
              icon="i-mdi-delete-outline"
              @click="removeModifierGroup(gIdx)"
            />
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label class="flex items-center gap-1.5 text-muted">
              <USwitch v-model="grp.required" size="xs" />
              <span>Required selection</span>
            </label>
            <div class="flex items-center gap-1.5">
              <span class="text-muted">Max choices buyer can pick:</span>
              <UInput v-model.number="grp.maxSelect" type="number" min="1" max="10" class="w-16" />
            </div>
          </div>

          <div class="space-y-2">
            <div v-for="(ch, cIdx) in grp.choices" :key="ch.id" class="flex items-center gap-2">
              <UInput
                v-model="ch.name"
                placeholder="Option name (e.g., Pounded Yam)"
                class="flex-1"
              />
              <UInput
                v-model.number="ch.price"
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
                size="xs"
                color="neutral"
                variant="ghost"
                icon="i-mdi-close"
                @click="removeModifierChoice(gIdx, cIdx)"
              />
            </div>

            <UButton
              type="button"
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-mdi-plus"
              label="Add Option"
              @click="addModifierChoice(gIdx)"
            />
          </div>
        </div>
      </div>

      <div class="flex justify-end gap-3">
        <UButton to="/store/kitchen" color="neutral" variant="ghost" label="Cancel" />
        <UButton
          type="submit"
          color="primary"
          variant="solid"
          icon="i-mdi-content-save-outline"
          :label="editingId ? 'Save Dish Changes' : 'Publish Dish to Menu'"
          class="rounded-full px-7 font-bold"
          :loading="isSaving"
        />
      </div>
    </form>
  </div>
</template>
