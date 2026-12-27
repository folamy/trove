<script setup lang="ts">
definePageMeta({
  layout: false,
  middleware: 'seller-auth'
})

useSeoMeta({
  title: 'Set Up Your Trove Store — Seller Onboarding',
  description: 'Customize your storefront identity, branding, and location on Trove.'
})

const config = useRuntimeConfig()
const buyerHost = computed(() =>
  String(config.public.buyerUrl || 'https://vercel.app')
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '')
)

const supabase = useSupabaseClient<Database>()
const userStore = useUserStore()
const { userEmail, isLoading: isLoadingUser } = storeToRefs(userStore)
const { logOut } = userStore

const [{ data: ngStates, status: statesStatus }, { profile, refresh: refreshProfile }] = [
  await useGetNgState(),
  useUserProfile()
]

if (!profile.value) {
  await refreshProfile()
}

const {
  registerSeller,
  uploadStoreAsset,
  isMutating: isLoadingSeller,
  isUploadingAsset
} = useSellerProfile()

const currentStep = ref(0)
const steps = [
  {
    title: 'Brand Identity',
    description: 'Verticals, name & visuals',
    icon: 'i-mdi-storefront-outline'
  },
  {
    title: 'Contact & Location',
    description: 'State, city & support',
    icon: 'i-mdi-map-marker-outline'
  },
  { title: 'Launch Store', description: 'Review & go live', icon: 'i-mdi-rocket-launch-outline' }
]

const form = reactive({
  businessName: '',
  slug: '',
  description: '',
  supportPhone: profile.value?.phone_number || '',
  supportEmail: profile.value?.email || userEmail.value || '',
  state: profile.value?.state ? String(profile.value.state) : '',
  city: profile.value?.city || '',
  hasRetail: true,
  hasRentals: false,
  hasKitchen: false
})

const { data: ngLocations, status: locationsStatus } = await useGetNgLocations(() => form.state)

const selectedVerticalLabels = computed(() => {
  const list: string[] = []
  if (form.hasRetail) {
    list.push('Retail Store')
  }
  if (form.hasRentals) {
    list.push('Rentals')
  }
  if (form.hasKitchen) {
    list.push('Kitchen & Food')
  }
  return list
})

const slugEditedManually = ref(false)
const slugStatus = ref<'idle' | 'checking' | 'available' | 'taken'>('idle')
let slugTimer: ReturnType<typeof setTimeout> | null = null

const pendingLogoFile = ref<File | null>(null)
const pendingBannerFile = ref<File | null>(null)
const logoInputRef = ref<HTMLInputElement | null>(null)
const bannerInputRef = ref<HTMLInputElement | null>(null)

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

watch(
  () => form.state,
  (next, prev) => {
    if (prev && next !== prev) {
      form.city = ''
    }
  }
)

onBeforeUnmount(() => {
  if (logoObjectUrl.value) {
    URL.revokeObjectURL(logoObjectUrl.value)
  }
  if (bannerObjectUrl.value) {
    URL.revokeObjectURL(bannerObjectUrl.value)
  }
})

const logoPreview = computed(() => logoObjectUrl.value || '/icons/logo-light1.png')
const bannerPreview = computed(() => bannerObjectUrl.value || '/store/bg-1.jpg')

watch(
  () => form.businessName,
  name => {
    if (!slugEditedManually.value) {
      form.slug = slugify(name)
    }
  }
)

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
    if (!trimmed || trimmed.length < 3) {
      slugStatus.value = 'idle'
      return
    }

    slugStatus.value = 'checking'
    slugTimer = setTimeout(async () => {
      const { data } = await supabase.from('sellers').select('id').eq('slug', trimmed).maybeSingle()

      slugStatus.value = data ? 'taken' : 'available'
    }, 350)
  }
)

// Guard direct UStepper header clicks so unvalidated steps cannot be skipped
watch(currentStep, (next, prev) => {
  if (next > 0 && selectedVerticalLabels.value.length === 0) {
    notify({ message: 'Please select at least one business vertical', type: 'warning' })
    currentStep.value = 0
    return
  }
  if (
    next > 0 &&
    (!form.businessName.trim() ||
      slugify(form.slug).length < 3 ||
      slugStatus.value === 'taken' ||
      slugStatus.value === 'checking')
  ) {
    currentStep.value = 0
    return
  }
  if (
    next > 1 &&
    (!form.state || !form.city.trim() || !form.supportPhone.trim() || !form.supportEmail.trim())
  ) {
    currentStep.value = prev === 0 ? 1 : prev
  }
})

const stateItems = computed(() => (ngStates.value ?? []).map((s: { state: string }) => s.state))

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
    acceptedTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxFilesCount: 1
  })

  const [compressed] = validFiles
  if (errors.length > 0 || !compressed) {
    const [firstErr] = errors
    notify({ message: firstErr || 'Invalid logo image', type: 'warning' })
    return
  }

  pendingLogoFile.value = compressed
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
    acceptedTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxFilesCount: 1
  })

  const [compressed] = validFiles
  if (errors.length > 0 || !compressed) {
    const [firstErr] = errors
    notify({ message: firstErr || 'Invalid cover banner image', type: 'warning' })
    return
  }

  pendingBannerFile.value = compressed
}

function handleSteps() {
  if (selectedVerticalLabels.value.length === 0) {
    notify({ message: 'Please select at least one business vertical', type: 'warning' })
    return
  }

  if (slugStatus.value === 'taken' || slugStatus.value === 'checking') {
    currentStep.value = 0
    return
  }
  currentStep.value = 1
}

async function handleCreateStore() {
  if (slugStatus.value === 'taken' || slugStatus.value === 'checking') {
    currentStep.value = 0
    return
  }

  let uploadedLogoUrl: string | null = null
  let uploadedBannerUrl: string | null = null

  if (pendingLogoFile.value) {
    uploadedLogoUrl = await uploadStoreAsset(pendingLogoFile.value, 'logo')
  }
  if (pendingBannerFile.value) {
    uploadedBannerUrl = await uploadStoreAsset(pendingBannerFile.value, 'banner')
  }

  const created = await registerSeller({
    business_name: form.businessName.trim(),
    slug: slugify(form.slug),
    description: form.description.trim() || null,
    support_phone: form.supportPhone.trim() || null,
    support_email: form.supportEmail.trim() || null,
    state: form.state || null,
    city: form.city.trim() || null,
    logo_url: uploadedLogoUrl,
    banner_url: uploadedBannerUrl,
    has_retail: form.hasRetail,
    has_rentals: form.hasRentals,
    has_kitchen: form.hasKitchen
  })

  if (created) {
    await navigateTo('/store', { replace: true })
  }
}
</script>
<template>
  <UApp>
    <div class="min-h-dvh bg-elevated/35 text-default">
      <!-- Minimal Onboarding Header -->
      <header class="sticky top-0 z-30 border-b border-default bg-default/90 backdrop-blur-md">
        <div class="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <div class="flex items-center gap-2.5">
            <img src="/icons/light-logo.png" alt="Trove" class="h-9 w-auto dark:hidden" />
            <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-9 w-auto dark:block" />
            <UBadge
              color="primary"
              variant="subtle"
              label="MERCHANT SETUP"
              class="font-extrabold"
            />
          </div>

          <div class="flex items-center gap-2">
            <DarkModeSwitch variant="ghost" color="neutral" size="md" />
            <UButton
              size="md"
              color="error"
              variant="soft"
              icon="i-mdi-logout"
              label="Sign Out"
              class="min-h-10 rounded-full px-4 font-bold"
              :loading="isLoadingUser"
              @click="logOut('/login')"
            />
          </div>
        </div>
      </header>

      <!-- Main Split Workspace -->
      <main class="mx-auto max-w-6xl space-y-6 p-4 py-6 sm:p-6 lg:py-10">
        <!-- Dark Launchpad Hero Banner -->
        <section class="rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7">
          <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div class="space-y-1">
              <UBadge
                color="primary"
                variant="subtle"
                size="sm"
                icon="i-mdi-rocket-launch-outline"
                label="ONE WORKSPACE • THREE VERTICALS"
                class="font-extrabold"
              />
              <h1
                class="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
              >
                Launch Your Trove Storefront
              </h1>
              <p class="max-w-xl text-xs text-slate-300 sm:text-sm">
                Set up your retail store, kitchen & catering menu, or rental fleet in under 2
                minutes.
              </p>
            </div>

            <div class="rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs">
              <span class="text-slate-300">Step </span>
              <strong class="text-white">{{ currentStep + 1 }} of 3</strong>
            </div>
          </div>
        </section>

        <!-- Stepper -->
        <div class="rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-5">
          <UStepper
            v-model="currentStep"
            :items="steps"
            color="primary"
            :disabled="isLoadingSeller || isUploadingAsset"
          />
        </div>

        <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <!-- Left: Active Step Form (7 cols) -->
          <div
            class="rounded-3xl border border-default bg-default p-5 shadow-xs sm:p-8 lg:col-span-7"
          >
            <!-- STEP 1: BRAND IDENTITY & VERTICALS -->
            <UForm
              v-if="currentStep === 0"
              :schema="sellerOnboardingStep1Schema"
              :state="form"
              class="space-y-5"
              @submit="handleSteps"
            >
              <div class="space-y-2.5">
                <label class="block text-xs font-extrabold text-highlighted">
                  1. What will you offer on Trove? *
                  <span class="font-normal text-muted">(Select one or more)</span>
                </label>
                <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <button
                    type="button"
                    class="flex min-h-14 items-center gap-2.5 rounded-2xl border p-3.5 text-left transition active:scale-[0.99]"
                    :class="
                      form.hasRetail
                        ? 'border-primary bg-primary/10 text-primary shadow-2xs'
                        : 'border-default text-muted hover:border-primary/40'
                    "
                    @click="form.hasRetail = !form.hasRetail"
                  >
                    <UIcon name="i-mdi-shopping-outline" class="size-5 shrink-0" />
                    <span class="text-xs font-extrabold">Retail Store</span>
                  </button>

                  <button
                    type="button"
                    class="flex min-h-14 items-center gap-2.5 rounded-2xl border p-3.5 text-left transition active:scale-[0.99]"
                    :class="
                      form.hasRentals
                        ? 'border-accent bg-accent/10 text-accent shadow-2xs'
                        : 'border-default text-muted hover:border-accent/40'
                    "
                    @click="form.hasRentals = !form.hasRentals"
                  >
                    <UIcon name="i-mdi-car-key" class="size-5 shrink-0" />
                    <span class="text-xs font-extrabold">Rentals</span>
                  </button>

                  <button
                    type="button"
                    class="flex min-h-14 items-center gap-2.5 rounded-2xl border p-3.5 text-left transition active:scale-[0.99]"
                    :class="
                      form.hasKitchen
                        ? 'border-warning bg-warning/10 text-warning shadow-2xs'
                        : 'border-default text-muted hover:border-warning/40'
                    "
                    @click="form.hasKitchen = !form.hasKitchen"
                  >
                    <UIcon name="i-mdi-silverware-fork-knife" class="size-5 shrink-0" />
                    <span class="text-xs font-extrabold">Kitchen & Food</span>
                  </button>
                </div>
              </div>

              <div>
                <h2 class="text-xl font-extrabold text-highlighted sm:text-2xl">
                  Give your store an identity
                </h2>
                <p class="mt-1 text-xs text-muted">
                  Choose your business name, claim a custom URL, and add branding.
                </p>
              </div>

              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <UFormField label="Store / Kitchen Name *" name="businessName">
                  <UInput
                    v-model="form.businessName"
                    size="lg"
                    icon="i-mdi-storefront-outline"
                    placeholder="e.g., Mama Put Express"
                    class="w-full"
                  />
                </UFormField>

                <UFormField
                  label="Storefront URL Handle *"
                  name="slug"
                  :error="slugStatus === 'taken' ? 'Handle already taken' : undefined"
                  :help="slugStatus === 'available' ? 'Handle is available!' : undefined"
                >
                  <UInput
                    v-model="form.slug"
                    size="lg"
                    placeholder="mama-put-express"
                    class="w-full"
                    @input="slugEditedManually = true"
                  >
                    <template #leading>
                      <span class="text-xs text-muted">stores/</span>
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

              <!-- Optional Logo & Cover Uploads -->
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div
                  class="flex min-h-16 items-center justify-between gap-2 rounded-2xl border border-default bg-elevated/40 p-3.5"
                >
                  <div class="min-w-0">
                    <div class="text-xs font-extrabold text-highlighted">Store Logo</div>
                    <div class="truncate text-[11px] text-muted">
                      {{ pendingLogoFile ? pendingLogoFile.name : 'Square PNG/WebP (optional)' }}
                    </div>
                  </div>
                  <input
                    ref="logoInputRef"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    class="hidden"
                    @change="handleLogoChange"
                  />
                  <UButton
                    type="button"
                    size="md"
                    color="primary"
                    variant="soft"
                    icon="i-mdi-upload"
                    label="Upload"
                    class="min-h-10 shrink-0 rounded-full px-4 font-bold"
                    @click="logoInputRef?.click()"
                  />
                </div>

                <div
                  class="flex min-h-16 items-center justify-between gap-2 rounded-2xl border border-default bg-elevated/40 p-3.5"
                >
                  <div class="min-w-0">
                    <div class="text-xs font-extrabold text-highlighted">Cover Banner</div>
                    <div class="truncate text-[11px] text-muted">
                      {{
                        pendingBannerFile ? pendingBannerFile.name : 'Wide cover photo (optional)'
                      }}
                    </div>
                  </div>
                  <input
                    ref="bannerInputRef"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    class="hidden"
                    @change="handleBannerChange"
                  />
                  <UButton
                    type="button"
                    size="md"
                    color="primary"
                    variant="soft"
                    icon="i-mdi-image-plus"
                    label="Upload"
                    class="min-h-10 shrink-0 rounded-full px-4 font-bold"
                    @click="bannerInputRef?.click()"
                  />
                </div>
              </div>

              <UFormField label="About Your Business" name="description">
                <UTextarea
                  v-model="form.description"
                  :rows="3"
                  placeholder="Tell customers what you sell, menu specialties, or rental fleet highlights..."
                  class="w-full"
                />
              </UFormField>

              <div class="flex justify-end pt-2">
                <UButton
                  type="submit"
                  size="lg"
                  color="primary"
                  variant="solid"
                  label="Continue to Location"
                  trailing-icon="i-mdi-arrow-right"
                  class="min-h-12 w-full justify-center rounded-2xl px-6 font-extrabold sm:w-auto"
                  :disabled="slugStatus === 'taken' || slugStatus === 'checking'"
                />
              </div>
            </UForm>
            <!-- STEP 2: CONTACT & LOCATION -->
            <UForm
              v-else-if="currentStep === 1"
              :schema="sellerOnboardingStep2Schema"
              :state="form"
              class="space-y-5"
              @submit="currentStep = 2"
            >
              <div>
                <h2 class="text-xl font-extrabold text-highlighted sm:text-2xl">
                  Location & customer support
                </h2>
                <p class="mt-1 text-xs text-muted">
                  Help local buyers know where you operate and how to reach you.
                </p>
              </div>

              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <UFormField label="State *" name="state">
                  <USelectMenu
                    v-model="form.state"
                    size="lg"
                    :items="stateItems"
                    icon="i-mdi-map-outline"
                    placeholder="Select state"
                    :loading="statesStatus === 'pending'"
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

                <UFormField label="Customer Support Phone *" name="supportPhone">
                  <UInput
                    v-model="form.supportPhone"
                    size="lg"
                    type="tel"
                    icon="i-mdi-phone-outline"
                    placeholder="e.g., 0801 234 5678"
                    class="w-full"
                  />
                </UFormField>

                <UFormField label="Customer Support Email *" name="supportEmail">
                  <UInput
                    v-model="form.supportEmail"
                    size="lg"
                    type="email"
                    icon="i-mdi-email-outline"
                    class="w-full"
                  />
                </UFormField>
              </div>

              <div class="flex items-center justify-between gap-3 pt-2">
                <UButton
                  type="button"
                  size="lg"
                  color="neutral"
                  variant="outline"
                  icon="i-mdi-arrow-left"
                  label="Back"
                  class="min-h-12 rounded-2xl px-5 font-bold"
                  @click="currentStep = 0"
                />
                <UButton
                  type="submit"
                  size="lg"
                  color="primary"
                  variant="solid"
                  label="Review & Launch"
                  trailing-icon="i-mdi-arrow-right"
                  class="min-h-12 flex-1 justify-center rounded-2xl px-6 font-extrabold sm:flex-initial"
                />
              </div>
            </UForm>

            <!-- STEP 3: REVIEW & LAUNCH -->
            <div v-else class="space-y-5">
              <div>
                <h2 class="text-xl font-extrabold text-highlighted sm:text-2xl">
                  Ready to launch your storefront!
                </h2>
                <p class="mt-1 text-xs text-muted">
                  Review your details below. You can update everything anytime in Store Settings.
                </p>
              </div>

              <div
                class="divide-y divide-default rounded-2xl border border-default bg-elevated/40 text-sm"
              >
                <div class="flex items-center justify-between px-4 py-3.5">
                  <span class="text-muted">Business Name</span>
                  <span class="font-extrabold text-highlighted">{{ form.businessName }}</span>
                </div>
                <div class="flex items-center justify-between gap-2 px-4 py-3.5">
                  <span class="shrink-0 text-muted">Active Verticals</span>
                  <div class="flex flex-wrap justify-end gap-1">
                    <UBadge
                      v-for="v in selectedVerticalLabels"
                      :key="v"
                      color="primary"
                      variant="subtle"
                      size="xs"
                      :label="v"
                    />
                  </div>
                </div>
                <div class="flex items-center justify-between px-4 py-3.5">
                  <span class="text-muted">Public URL</span>
                  <span class="font-bold text-primary">{{ buyerHost }}/stores/{{ form.slug }}</span>
                </div>
                <div class="flex items-center justify-between px-4 py-3.5">
                  <span class="text-muted">Location</span>
                  <span class="font-bold text-highlighted">{{ form.city }}, {{ form.state }}</span>
                </div>
                <div class="flex items-center justify-between gap-2 px-4 py-3.5">
                  <span class="shrink-0 text-muted">Support Contact</span>
                  <span class="truncate text-right font-semibold text-highlighted">
                    {{ form.supportPhone }} • {{ form.supportEmail }}
                  </span>
                </div>
              </div>

              <div class="flex items-center justify-between gap-3 pt-2">
                <UButton
                  size="lg"
                  color="neutral"
                  variant="outline"
                  icon="i-mdi-arrow-left"
                  label="Back"
                  class="min-h-12 rounded-2xl px-5 font-bold"
                  @click="currentStep = 1"
                />
                <UButton
                  size="lg"
                  color="primary"
                  variant="solid"
                  icon="i-mdi-rocket-launch-outline"
                  label="Launch My Store"
                  class="min-h-12 flex-1 justify-center rounded-2xl px-7 font-extrabold sm:flex-initial"
                  :loading="isLoadingSeller || isUploadingAsset"
                  :disabled="isLoadingSeller || isUploadingAsset"
                  @click="handleCreateStore"
                />
              </div>
            </div>
          </div>
          <!-- Right: Live Storefront Preview (5 cols) -->
          <div class="lg:sticky lg:top-24 lg:col-span-5">
            <div class="mb-2.5 flex items-center justify-between px-1">
              <span class="text-xs font-extrabold tracking-wider text-muted uppercase">
                Live Storefront Preview
              </span>
              <UBadge color="success" variant="subtle" size="xs" label="Buyer View" />
            </div>

            <div class="overflow-hidden rounded-3xl border border-default bg-default shadow-md">
              <div class="h-36 w-full overflow-hidden bg-muted">
                <img
                  :src="bannerPreview"
                  alt="Store cover preview"
                  class="size-full object-cover"
                />
              </div>

              <div class="space-y-3 p-5">
                <div class="flex items-center gap-3.5">
                  <img
                    :src="logoPreview"
                    alt="Store logo preview"
                    class="size-16 shrink-0 rounded-2xl border-2 border-default bg-default object-cover shadow-xs"
                  />

                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5">
                      <h3 class="truncate text-base font-extrabold text-highlighted">
                        {{ form.businessName.trim() || 'Your Business Name' }}
                      </h3>
                      <UIcon name="i-mdi-check-decagram" class="size-4.5 shrink-0 text-primary" />
                    </div>

                    <p class="truncate text-xs text-muted">
                      {{ [form.city, form.state].filter(Boolean).join(', ') || 'Ikeja, Lagos' }}
                    </p>
                  </div>
                </div>

                <div class="flex flex-wrap gap-1.5">
                  <UBadge
                    v-for="v in selectedVerticalLabels"
                    :key="v"
                    color="neutral"
                    variant="subtle"
                    size="xs"
                    :label="v"
                  />
                </div>

                <p class="line-clamp-3 text-xs leading-relaxed text-muted">
                  {{
                    form.description.trim() ||
                    'Your business bio will appear here so shoppers know what makes your offerings special.'
                  }}
                </p>

                <USeparator />

                <div class="flex items-center justify-between text-xs">
                  <span class="truncate text-muted">/stores/{{ form.slug || 'your-store' }}</span>
                  <span class="shrink-0 font-bold text-primary">Visit Storefront →</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  </UApp>
</template>
