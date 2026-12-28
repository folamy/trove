<script setup lang="ts">
import type { PackagingOption } from '../../../../../packages/shared/shared/utils/kitchen'

definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

const { pageTitle, setPageTitle } = usePageTitle()
const supabase = useSupabaseClient<Database>()
const [{ data: states }, sellerComposable] = [await useGetNgState(), useSellerProfile()]

const {
  sellerProfile,
  refresh: refreshSeller,
  isMutating,
  isUploadingAsset,
  updateSellerProfile,
  uploadStoreAsset,
  removeStoreAsset
} = sellerComposable

if (!sellerProfile.value) {
  await refreshSeller()
}

function resolveInitialStateName(raw: string | null | undefined): string {
  const val = String(raw ?? '').trim()
  if (!val) {
    return ''
  }
  const matched = (states.value ?? []).find(
    (s: { id: string | number; state: string }) =>
      String(s.id) === val || s.state.toLowerCase() === val.toLowerCase()
  )
  return matched?.state ?? val
}

const form = reactive({
  businessName: sellerProfile.value?.business_name ?? '',
  slug: sellerProfile.value?.slug ?? '',
  description: sellerProfile.value?.description ?? '',
  supportPhone: sellerProfile.value?.support_phone ?? '',
  supportEmail: sellerProfile.value?.support_email ?? '',
  state: resolveInitialStateName(sellerProfile.value?.state),
  city: sellerProfile.value?.city ?? '',
  streetAddress: sellerProfile.value?.street_address ?? '',
  latitude: sellerProfile.value?.latitude ?? null,
  longitude: sellerProfile.value?.longitude ?? null,
  maxDeliveryKm: Number(sellerProfile.value?.max_delivery_km ?? 25),
  isActive: sellerProfile.value?.is_active ?? true,
  hasRetail: sellerProfile.value?.has_retail ?? true,
  hasRentals: sellerProfile.value?.has_rentals ?? true,
  hasKitchen: Boolean(sellerProfile.value?.has_kitchen),
  kitchenIsOpen: sellerProfile.value?.kitchen_is_open ?? true,
  packagingOptions: Array.isArray(sellerProfile.value?.packaging_options)
    ? ([
        ...(sellerProfile.value.packaging_options as unknown as PackagingOption[])
      ] as PackagingOption[])
    : [
        { id: 'std-pack', name: 'Standard Takeaway Pack', price: 200 },
        { id: 'bowl-pack', name: 'Microwaveable Bowl', price: 500 }
      ]
})

const { data: ngLocations, status: locationsStatus } = await useGetNgLocations(() => form.state)

watch(
  () => form.state,
  (next, prev) => {
    if (prev && next !== prev) {
      form.city = ''
    }
  }
)

const isLocatingGps = ref(false)

function capturePickupGps() {
  if (!import.meta.client || !('geolocation' in navigator)) {
    notify({ message: 'GPS location is not supported in this browser', type: 'warning' })
    return
  }
  isLocatingGps.value = true
  navigator.geolocation.getCurrentPosition(
    pos => {
      form.latitude = Number(pos.coords.latitude.toFixed(6))
      form.longitude = Number(pos.coords.longitude.toFixed(6))
      isLocatingGps.value = false
      notify({ message: 'Pickup GPS coordinates pinned!', type: 'positive' })
    },
    () => {
      isLocatingGps.value = false
      notify({
        message: 'Could not read GPS location—please allow location permission',
        type: 'warning'
      })
    },
    { enableHighAccuracy: true, timeout: 10_000 }
  )
}

const logoUrl = ref<string | null>(sellerProfile.value?.logo_url ?? null)
const bannerUrl = ref<string | null>(sellerProfile.value?.banner_url ?? null)

const pendingLogoFile = ref<File | null>(null)
const pendingBannerFile = ref<File | null>(null)
const bannerInputRef = ref<HTMLInputElement | null>(null)
const logoInputRef = ref<HTMLInputElement | null>(null)

const logoObjectUrl = ref<string | null>(null)
const bannerObjectUrl = ref<string | null>(null)

watch(pendingLogoFile, file => {
  if (logoObjectUrl.value) {
    URL.revokeObjectURL(logoObjectUrl.value)
  }
  logoObjectUrl.value = file ? URL.createObjectURL(file) : null
})

watch(pendingBannerFile, file => {
  if (bannerObjectUrl.value) {
    URL.revokeObjectURL(bannerObjectUrl.value)
  }
  bannerObjectUrl.value = file ? URL.createObjectURL(file) : null
})

onBeforeUnmount(() => {
  if (logoObjectUrl.value) {
    URL.revokeObjectURL(logoObjectUrl.value)
  }
  if (bannerObjectUrl.value) {
    URL.revokeObjectURL(bannerObjectUrl.value)
  }
})

const logoPreview = computed(() => logoObjectUrl.value || logoUrl.value)
const bannerPreview = computed(() => bannerObjectUrl.value || bannerUrl.value)

const stateItems = computed(() => (states.value ?? []).map((s: { state: string }) => s.state))

const slugStatus = ref<'idle' | 'checking' | 'available' | 'taken'>('idle')
let slugTimer: ReturnType<typeof setTimeout> | null = null

watch(
  () => form.slug,
  raw => {
    const clean = raw
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .replace(/-+/g, '-')

    if (clean !== raw) {
      form.slug = clean
      return
    }

    if (slugTimer) {
      clearTimeout(slugTimer)
    }

    const trimmed = clean.replace(/^-+|-+$/g, '')
    if (!trimmed || trimmed.length < 3 || trimmed === sellerProfile.value?.slug) {
      slugStatus.value = 'idle'
      return
    }

    slugStatus.value = 'checking'
    slugTimer = setTimeout(async () => {
      const { data } = await supabase
        .from('sellers')
        .select('id')
        .eq('slug', trimmed)
        .neq('id', sellerProfile.value?.id ?? '')
        .maybeSingle()

      slugStatus.value = data ? 'taken' : 'available'
    }, 350)
  }
)

function addPackagingOption() {
  form.packagingOptions.push({
    id: `pack-${Date.now().toString(36)}`,
    name: '',
    price: 0
  })
}

function removePackagingOption(idx: number) {
  form.packagingOptions.splice(idx, 1)
}

async function handleBannerChange(e: Event) {
  const input = e.target as HTMLInputElement
  const [file] = [...(input.files ?? [])]
  input.value = ''
  if (!file) {
    return
  }

  const { validFiles, errors } = await useValidateUploadedImages([file], {
    minDimensions: { width: 400, height: 150 },
    maxDimensions: { width: 8000, height: 8000 },
    maxFileSize: 5 * 1024 * 1024,
    acceptedTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
    maxFilesCount: 1
  })

  const [compressed] = validFiles
  if (errors.length > 0 || !compressed) {
    notify({ message: errors[0] || 'Invalid banner image', type: 'warning' })
    return
  }

  pendingBannerFile.value = compressed
}

async function handleLogoChange(e: Event) {
  const input = e.target as HTMLInputElement
  const [file] = [...(input.files ?? [])]
  input.value = ''
  if (!file) {
    return
  }

  const { validFiles, errors } = await useValidateUploadedImages([file], {
    minDimensions: { width: 150, height: 150 },
    maxDimensions: { width: 6000, height: 6000 },
    maxFileSize: 5 * 1024 * 1024,
    acceptedTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
    maxFilesCount: 1
  })

  const [compressed] = validFiles
  if (errors.length > 0 || !compressed) {
    notify({ message: errors[0] || 'Invalid logo image', type: 'warning' })
    return
  }

  pendingLogoFile.value = compressed
}

async function handleSaveSettings() {
  if (!form.hasRetail && !form.hasRentals && !form.hasKitchen) {
    notify({ message: 'Please keep at least one business vertical active', type: 'warning' })
    return
  }

  const cleanSlug = slugify(form.slug)
  if (!cleanSlug || slugStatus.value === 'taken') {
    notify({ message: 'Please choose an available store URL handle', type: 'warning' })
    return
  }

  const previousLogo = sellerProfile.value?.logo_url
  const previousBanner = sellerProfile.value?.banner_url

  let nextLogoUrl = logoUrl.value
  let nextBannerUrl = bannerUrl.value

  if (pendingLogoFile.value) {
    const uploaded = await uploadStoreAsset(pendingLogoFile.value, 'logo')
    if (uploaded) {
      nextLogoUrl = uploaded
    }
  }

  if (pendingBannerFile.value) {
    const uploaded = await uploadStoreAsset(pendingBannerFile.value, 'banner')
    if (uploaded) {
      nextBannerUrl = uploaded
    }
  }

  const cleanPackaging = form.packagingOptions
    .filter(p => p.name.trim())
    .map(p => ({
      id: p.id || `pack-${Date.now().toString(36)}`,
      name: p.name.trim(),
      price: Math.max(0, Number(p.price) || 0)
    }))

  const rawRadius = Number(form.maxDeliveryKm) || 25
  const maxDeliveryKm = Math.max(2, Math.min(150, rawRadius))

  const ok = await updateSellerProfile({
    business_name: form.businessName.trim(),
    slug: cleanSlug,
    description: form.description.trim() || null,
    support_phone: form.supportPhone.trim() || null,
    support_email: form.supportEmail.trim() || null,
    state: form.state || null,
    city: form.city.trim() || null,
    street_address: form.streetAddress.trim() || null,
    latitude: form.latitude,
    longitude: form.longitude,
    max_delivery_km: maxDeliveryKm,
    logo_url: nextLogoUrl,
    banner_url: nextBannerUrl,
    is_active: form.isActive,
    has_retail: form.hasRetail,
    has_rentals: form.hasRentals,
    has_kitchen: form.hasKitchen,
    kitchen_is_open: form.kitchenIsOpen,
    packaging_options:
      cleanPackaging as unknown as Database['public']['Tables']['sellers']['Update']['packaging_options']
  })

  if (!ok) {
    return
  }

  if (previousLogo && previousLogo !== nextLogoUrl) {
    await removeStoreAsset(previousLogo)
  }
  if (previousBanner && previousBanner !== nextBannerUrl) {
    await removeStoreAsset(previousBanner)
  }

  logoUrl.value = nextLogoUrl
  bannerUrl.value = nextBannerUrl
  pendingLogoFile.value = null
  pendingBannerFile.value = null
  form.slug = cleanSlug
  slugStatus.value = 'idle'
}

const buyerUrl = computed(() => String(useRuntimeConfig().public.buyerUrl || '').replace(/\/$/, ''))

const publicStoreUrl = computed(() =>
  sellerProfile.value?.slug && buyerUrl.value
    ? `${buyerUrl.value}/stores/${sellerProfile.value.slug}`
    : ''
)

function clearPickupGps() {
  form.latitude = null
  form.longitude = null
  notify({ message: 'Pickup GPS coordinates cleared', type: 'info' })
}

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'Store Settings & Profile',
    caption: 'Customize your public storefront branding, active verticals, and pickup location'
  })
})
</script>

<template>
  <div class="mx-auto max-w-5xl p-4 pb-32 sm:p-6 lg:pb-8">
    <UForm
      :schema="storeSettingsSchema"
      :state="form"
      class="space-y-5"
      @submit="handleSaveSettings"
    >
      <!-- Storefront Branding Hero Card -->
      <div class="overflow-hidden rounded-3xl border border-default bg-default shadow-xs">
        <div class="relative h-44 w-full bg-muted sm:h-52">
          <img
            :src="bannerPreview || '/store/bg-1.jpg'"
            alt="Store banner"
            class="size-full object-cover"
          />
          <div
            class="pointer-events-none absolute inset-0 bg-linear-to-t from-slate-950/60 via-transparent to-transparent"
          />
          <input
            ref="bannerInputRef"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            class="hidden"
            @change="handleBannerChange"
          />
          <UButton
            size="md"
            color="neutral"
            variant="solid"
            icon="i-mdi-camera-outline"
            label="Change Cover Banner"
            class="absolute top-3.5 right-3.5 min-h-10 rounded-full bg-slate-950/85 px-4 font-bold text-white shadow-md hover:bg-slate-950"
            @click="bannerInputRef?.click()"
          />
        </div>

        <div class="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:p-6">
          <div class="flex items-center gap-4">
            <img
              :src="logoPreview || '/icons/logo-light1.png'"
              alt="Store logo"
              class="size-20 shrink-0 rounded-2xl border-2 border-default bg-default object-cover shadow-sm"
            />

            <div class="space-y-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-base font-extrabold text-highlighted sm:text-lg">
                  {{ form.businessName || 'Your Store' }}
                </span>
                <UBadge
                  v-if="sellerProfile?.is_verified"
                  color="primary"
                  variant="solid"
                  size="xs"
                  icon="i-mdi-check-decagram"
                  label="Verified"
                />
                <UBadge
                  :color="form.isActive ? 'success' : 'neutral'"
                  variant="subtle"
                  size="xs"
                  :label="form.isActive ? 'Storefront Live' : 'Vacation Mode'"
                />
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <UButton
                  size="md"
                  color="primary"
                  variant="soft"
                  icon="i-mdi-image-edit-outline"
                  :label="pendingLogoFile ? pendingLogoFile.name : 'Upload New Logo'"
                  class="min-h-10 rounded-full px-4 font-bold"
                  @click="logoInputRef?.click()"
                />
                <UButton
                  v-if="publicStoreUrl"
                  :href="publicStoreUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  size="md"
                  color="neutral"
                  variant="outline"
                  icon="i-mdi-open-in-new"
                  label="View Store"
                  class="min-h-10 rounded-full px-4 font-bold"
                />
              </div>

              <p class="text-xs text-muted">
                Square PNG/WebP logo recommended (400×400px • max 5MB)
              </p>
              <input
                ref="logoInputRef"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                class="hidden"
                @change="handleLogoChange"
              />
            </div>
          </div>

          <UButton
            type="submit"
            size="lg"
            color="primary"
            variant="solid"
            icon="i-mdi-content-save-outline"
            label="Save Settings"
            class="hidden min-h-11 rounded-full px-6 font-extrabold lg:inline-flex"
            :loading="isMutating || isUploadingAsset"
            :disabled="
              isMutating || isUploadingAsset || slugStatus === 'taken' || slugStatus === 'checking'
            "
          />
        </div>
      </div>

      <div class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6">
        <div>
          <h2 class="text-base font-extrabold text-highlighted">1. Store Identity & Handle</h2>
          <p class="text-xs text-muted">
            Your public business name, custom URL slug, and storefront bio
          </p>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <UFormField label="Store / Business Name *" name="businessName">
            <UInput
              v-model="form.businessName"
              size="lg"
              placeholder="Your Store Name"
              class="w-full"
            />
          </UFormField>

          <UFormField
            label="Store URL Handle *"
            name="slug"
            :error="slugStatus === 'taken' ? 'This store handle is already taken' : undefined"
          >
            <UInput v-model="form.slug" size="lg" placeholder="your-store" class="w-full">
              <template #leading>
                <span class="text-xs font-semibold text-muted">stores/</span>
              </template>
              <template #trailing>
                <UIcon
                  v-if="slugStatus === 'checking'"
                  name="i-mdi-loading"
                  class="size-4 animate-spin text-primary"
                />
                <UIcon
                  v-else-if="slugStatus === 'available'"
                  name="i-mdi-check-circle"
                  class="size-4 text-success"
                />
                <UIcon
                  v-else-if="slugStatus === 'taken'"
                  name="i-mdi-close-circle"
                  class="size-4 text-error"
                />
              </template>
            </UInput>
          </UFormField>
        </div>

        <UFormField label="Store Description" name="description">
          <UTextarea
            v-model="form.description"
            :rows="3"
            placeholder="Tell shoppers about your store, specialties, and delivery policies..."
            class="w-full"
          />
        </UFormField>
      </div>
      <!-- 2. Active Business Verticals & Kitchen Packaging -->
      <div class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6">
        <div>
          <h2 class="text-base font-extrabold text-highlighted">2. Active Business Verticals</h2>
          <p class="text-xs text-muted">
            Enable or disable storefronts and sidebar tools for your business anytime
          </p>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div
            class="flex min-h-16 items-center justify-between rounded-2xl border p-4 transition"
            :class="form.hasRetail ? 'border-primary/40 bg-primary/5' : 'border-default'"
          >
            <div class="flex items-center gap-3">
              <span class="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                <UIcon name="i-mdi-shopping-outline" class="size-5" />
              </span>
              <div>
                <div class="text-xs font-extrabold text-highlighted">Retail Store</div>
                <div class="text-[11px] text-muted">Physical & digital goods</div>
              </div>
            </div>
            <USwitch v-model="form.hasRetail" color="primary" />
          </div>

          <div
            class="flex min-h-16 items-center justify-between rounded-2xl border p-4 transition"
            :class="form.hasRentals ? 'border-accent/40 bg-accent/5' : 'border-default'"
          >
            <div class="flex items-center gap-3">
              <span class="grid size-10 place-items-center rounded-xl bg-accent/15 text-accent">
                <UIcon name="i-mdi-car-key" class="size-5" />
              </span>
              <div>
                <div class="text-xs font-extrabold text-highlighted">Rentals</div>
                <div class="text-[11px] text-muted">Cars, stays & gear</div>
              </div>
            </div>
            <USwitch v-model="form.hasRentals" color="accent" />
          </div>

          <div
            class="flex min-h-16 items-center justify-between rounded-2xl border p-4 transition"
            :class="form.hasKitchen ? 'border-warning/40 bg-warning/5' : 'border-default'"
          >
            <div class="flex items-center gap-3">
              <span class="grid size-10 place-items-center rounded-xl bg-warning/15 text-warning">
                <UIcon name="i-mdi-silverware-fork-knife" class="size-5" />
              </span>
              <div>
                <div class="text-xs font-extrabold text-highlighted">Kitchen & Food</div>
                <div class="text-[11px] text-muted">Meals & event catering</div>
              </div>
            </div>
            <USwitch v-model="form.hasKitchen" color="warning" />
          </div>
        </div>

        <div v-if="form.hasKitchen" class="space-y-4 border-t border-default pt-4">
          <div
            class="flex items-center justify-between gap-4 rounded-2xl border border-default bg-elevated/40 p-4"
          >
            <div>
              <div class="text-sm font-extrabold text-highlighted">Kitchen Accepting Orders</div>
              <p class="text-xs text-muted">
                {{
                  form.kitchenIsOpen
                    ? 'Open — buyers can place instant & pre-order meals'
                    : 'Paused / Busy — temporarily disables ordering on your menu'
                }}
              </p>
            </div>
            <USwitch v-model="form.kitchenIsOpen" color="success" />
          </div>

          <div class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div class="text-sm font-extrabold text-highlighted">Takeaway Packaging Tiers</div>
                <p class="text-xs text-muted">
                  Buyers pick their preferred pack tier at checkout (100% goes to your kitchen)
                </p>
              </div>
              <UButton
                type="button"
                size="md"
                color="warning"
                variant="soft"
                icon="i-mdi-plus"
                label="Add Pack Tier"
                class="min-h-10 rounded-full px-4 font-bold"
                @click="addPackagingOption"
              />
            </div>

            <div class="space-y-2.5">
              <div
                v-for="(pack, idx) in form.packagingOptions"
                :key="pack.id"
                class="flex items-center gap-2"
              >
                <UInput
                  v-model="pack.name"
                  size="md"
                  placeholder="e.g., Standard Disposable Pack"
                  class="flex-1"
                />
                <UInput
                  v-model.number="pack.price"
                  size="md"
                  type="number"
                  min="0"
                  step="50"
                  placeholder="200"
                  class="w-32"
                >
                  <template #leading>
                    <span class="text-xs text-muted">₦</span>
                  </template>
                </UInput>
                <UButton
                  type="button"
                  size="md"
                  color="error"
                  variant="ghost"
                  icon="i-mdi-delete-outline"
                  aria-label="Remove pack tier"
                  class="min-h-10 min-w-10 justify-center rounded-xl"
                  @click="removePackagingOption(idx)"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
      <!-- 3. Contact, Pickup Location & Storefront Status -->
      <div class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6">
        <div>
          <h2 class="text-base font-extrabold text-highlighted">3. Contact & Pickup Location</h2>
          <p class="text-xs text-muted">
            Used for buyer support and accurate road-km Trove Rider dispatch quotes
          </p>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <UFormField label="Support Phone *" name="supportPhone">
            <UInput
              v-model="form.supportPhone"
              size="lg"
              type="tel"
              icon="i-mdi-phone-outline"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Support Email *" name="supportEmail">
            <UInput
              v-model="form.supportEmail"
              size="lg"
              type="email"
              icon="i-mdi-email-outline"
              class="w-full"
            />
          </UFormField>

          <UFormField label="State *" name="state">
            <USelectMenu
              v-model="form.state"
              size="lg"
              :items="stateItems"
              icon="i-mdi-map-outline"
              placeholder="Select state"
              class="w-full"
            />
          </UFormField>

          <UFormField label="City / LGA *" name="city">
            <USelectMenu
              v-model="form.city"
              size="lg"
              :items="ngLocations.combined"
              icon="i-mdi-map-marker-outline"
              :placeholder="form.state ? 'Search or select city / LGA' : 'Select state first'"
              :disabled="!form.state"
              :loading="locationsStatus === 'pending'"
              class="w-full"
            />
          </UFormField>
        </div>

        <UFormField label="Pickup Street Address & Landmark">
          <UInput
            v-model="form.streetAddress"
            size="lg"
            icon="i-mdi-home-map-marker"
            placeholder="Shop/Kitchen street address so Trove Riders can pick up easily"
            class="w-full"
          />
        </UFormField>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div
            class="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-default bg-elevated/40 p-4"
          >
            <div class="min-w-0">
              <div class="text-xs font-extrabold text-highlighted">Exact Pickup GPS Pin</div>
              <div class="truncate text-[11px] text-muted">
                {{
                  form.latitude != null && form.longitude != null
                    ? `${form.latitude}, ${form.longitude}`
                    : 'Pin coordinates for per-km rider quotes'
                }}
              </div>
            </div>
            <div class="flex shrink-0 items-center gap-1.5">
              <UButton
                v-if="form.latitude != null || form.longitude != null"
                type="button"
                round
                size="md"
                color="neutral"
                variant="ghost"
                icon="i-mdi-close"
                aria-label="Clear GPS pin"
                class="min-h-10 min-w-10 justify-center"
                @click="clearPickupGps"
              />
              <UButton
                type="button"
                size="md"
                color="primary"
                variant="soft"
                icon="i-mdi-crosshairs-gps"
                :label="form.latitude != null ? 'Update GPS' : 'Pin GPS'"
                class="min-h-10 rounded-full px-4 font-bold"
                :loading="isLocatingGps"
                @click="capturePickupGps"
              />
            </div>
          </div>

          <UFormField v-if="form.hasKitchen" label="Max Hot-Food Delivery Radius (km)">
            <UInput
              v-model.number="form.maxDeliveryKm"
              size="lg"
              type="number"
              min="2"
              max="150"
              icon="i-mdi-map-marker-distance"
              class="w-full"
            />
          </UFormField>
        </div>

        <USeparator />

        <div class="flex min-h-12 items-center justify-between gap-4">
          <div>
            <div class="text-sm font-extrabold text-highlighted">Storefront Active</div>
            <p class="text-xs text-muted">
              {{
                form.isActive
                  ? 'Your store and published listings are visible to buyers'
                  : 'Vacation mode — temporarily hides your store from public browsing'
              }}
            </p>
          </div>
          <USwitch v-model="form.isActive" color="success" />
        </div>
      </div>
      <!-- Fixed Thumb-Friendly Mobile Bottom Save Bar (< 1024px) -->
      <div
        class="fixed inset-x-0 bottom-16 z-30 border-t border-default bg-default/95 px-4 py-3 backdrop-blur-md lg:hidden"
      >
        <UButton
          type="submit"
          block
          size="lg"
          color="primary"
          variant="solid"
          icon="i-mdi-content-save-outline"
          label="Save Store Settings"
          class="min-h-12 rounded-2xl font-extrabold"
          :loading="isMutating || isUploadingAsset"
          :disabled="
            isMutating || isUploadingAsset || slugStatus === 'taken' || slugStatus === 'checking'
          "
        />
      </div>
    </UForm>
  </div>
</template>
