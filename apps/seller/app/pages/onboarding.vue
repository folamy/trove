<script setup lang="ts">
definePageMeta({
  layout: false,
  middleware: 'seller-auth'
})

useSeoMeta({
  title: 'Set Up Your Trove Store — Seller Onboarding',
  description: 'Customize your storefront identity, branding, and location on Trove.'
})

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
    description: 'Name, handle & visuals',
    icon: 'i-mdi-storefront-outline'
  },
  {
    title: 'Contact & Location',
    description: 'Island, city & support',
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
  state: profile.value?.state ? String(profile.value.state) : 'Santiago',
  city: profile.value?.city || 'Praia'
})

const slugEditedManually = ref(false)
const slugStatus = ref<'idle' | 'checking' | 'available' | 'taken'>('idle')
let slugTimer: ReturnType<typeof setTimeout> | null = null

const pendingLogoFile = ref<File | null>(null)
const pendingBannerFile = ref<File | null>(null)
const logoInputRef = ref<HTMLInputElement | null>(null)
const bannerInputRef = ref<HTMLInputElement | null>(null)

const logoPreview = computed(() =>
  pendingLogoFile.value ? URL.createObjectURL(pendingLogoFile.value) : '/icons/logo-light1.png'
)
const bannerPreview = computed(() =>
  pendingBannerFile.value ? URL.createObjectURL(pendingBannerFile.value) : '/store/bg-1.jpg'
)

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
    banner_url: uploadedBannerUrl
  })

  if (created) {
    await navigateTo('/store', { replace: true })
  }
}
</script>

<template>
  <UApp>
    <!-- <PwaInstallBanner app-name="Trove e-Seller" /> -->
    <div class="min-h-dvh bg-muted/30 text-default">
      <!-- Minimal Onboarding Header -->
      <header class="border-b border-default bg-default/85 backdrop-blur-md">
        <div class="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <div class="flex items-center gap-2.5">
            <img src="/icons/light-logo.png" alt="Trove" class="h-10 w-auto dark:hidden" />
            <img src="/icons/dark-logo.png" alt="Trove" class="hidden h-10 w-auto dark:block" />
            <UBadge color="primary" variant="subtle" label="SELLER SETUP" class="font-bold" />
          </div>

          <div class="flex items-center gap-2">
            <DarkModeSwitch
              variant="ghost"
              color="neutral"
              :ui="{
                content: 'min-w-fit ring-0',
                item: 'cursor-pointer',
                base: 'size-9 p-0 flex items-center justify-center rounded-full cursor-pointer',
                leading: 'static inset-auto p-0 flex items-center justify-center',
                trailing: 'hidden',
                value: 'hidden'
              }"
            />
            <UButton
              size="sm"
              color="error"
              variant="ghost"
              icon="i-mdi-logout"
              label="Sign Out"
              :loading="isLoadingUser"
              @click="logOut('/login')"
            />
          </div>
        </div>
      </header>

      <!-- Main Split Workspace -->
      <main class="mx-auto max-w-6xl p-4 py-8 sm:p-6 lg:py-10">
        <div class="mb-8">
          <UStepper v-model="currentStep" :items="steps" color="primary" />
        </div>

        <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <!-- Left: Active Step Form (7 cols) -->
          <div
            class="rounded-3xl border border-default bg-default p-6 shadow-sm sm:p-8 lg:col-span-7"
          >
            <!-- STEP 1: BRAND IDENTITY -->
            <UForm
              v-if="currentStep === 0"
              :schema="sellerOnboardingStep1Schema"
              :state="form"
              class="space-y-5"
              @submit="
                () => {
                  if (slugStatus !== 'taken' && slugStatus !== 'checking') currentStep = 1
                }
              "
            >
              <div>
                <h1 class="text-xl font-extrabold text-highlighted sm:text-2xl">
                  Give your store an identity
                </h1>
                <p class="mt-1 text-xs text-muted">
                  Choose your store name, claim a custom storefront URL, and add branding.
                </p>
              </div>

              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <UFormField label="Store / Business Name *" name="businessName">
                  <UInput
                    v-model="form.businessName"
                    icon="i-mdi-storefront-outline"
                    placeholder="e.g., Praia Tech Store"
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
                    placeholder="praia-tech-store"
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
                  class="flex items-center justify-between rounded-2xl border border-default bg-muted/20 p-3.5"
                >
                  <div class="min-w-0">
                    <div class="text-xs font-bold text-highlighted">Store Logo</div>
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
                    size="xs"
                    color="primary"
                    variant="outline"
                    icon="i-mdi-upload"
                    label="Upload"
                    class="rounded-full"
                    @click="logoInputRef?.click()"
                  />
                </div>

                <div
                  class="flex items-center justify-between rounded-2xl border border-default bg-muted/20 p-3.5"
                >
                  <div class="min-w-0">
                    <div class="text-xs font-bold text-highlighted">Cover Banner</div>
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
                    size="xs"
                    color="primary"
                    variant="outline"
                    icon="i-mdi-image-plus"
                    label="Upload"
                    class="rounded-full"
                    @click="bannerInputRef?.click()"
                  />
                </div>
              </div>

              <UFormField label="About Your Store" name="description">
                <UTextarea
                  v-model="form.description"
                  :rows="3"
                  placeholder="Tell customers what you sell, rental fleet highlights, or delivery speed..."
                  class="w-full"
                />
              </UFormField>

              <div class="flex justify-end pt-2">
                <UButton
                  type="submit"
                  color="primary"
                  variant="solid"
                  label="Continue to Location"
                  trailing-icon="i-mdi-arrow-right"
                  class="rounded-full px-6 font-bold"
                  :disabled="slugStatus === 'taken' || slugStatus === 'checking'"
                />
              </div>
            </UForm>

            <!-- STEP 2: CONTACT & LOCATION -->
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
                  Help local buyers know where you ship from and how to reach you.
                </p>
              </div>

              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <UFormField label="Island / State *" name="state">
                  <USelect
                    v-model="form.state"
                    :items="stateItems"
                    icon="i-mdi-island"
                    placeholder="Select island"
                    :loading="statesStatus === 'pending'"
                    class="w-full"
                  />
                </UFormField>

                <UFormField label="City / Town *" name="city">
                  <UInput
                    v-model="form.city"
                    icon="i-mdi-map-marker-outline"
                    placeholder="e.g., Praia, Mindelo, Santa Maria"
                    class="w-full"
                  />
                </UFormField>

                <UFormField label="Customer Support Phone *" name="supportPhone">
                  <UInput
                    v-model="form.supportPhone"
                    type="tel"
                    icon="i-mdi-phone-outline"
                    placeholder="e.g., +238 999 99 99"
                    class="w-full"
                  />
                </UFormField>

                <UFormField label="Customer Support Email *" name="supportEmail">
                  <UInput
                    v-model="form.supportEmail"
                    type="email"
                    icon="i-mdi-email-outline"
                    class="w-full"
                  />
                </UFormField>
              </div>

              <div class="flex items-center justify-between pt-2">
                <UButton
                  type="button"
                  color="neutral"
                  variant="ghost"
                  icon="i-mdi-arrow-left"
                  label="Back"
                  @click="currentStep = 0"
                />
                <UButton
                  type="submit"
                  color="primary"
                  variant="solid"
                  label="Review & Launch"
                  trailing-icon="i-mdi-arrow-right"
                  class="rounded-full px-6 font-bold"
                />
              </div>
            </UForm>

            <!-- STEP 3: REVIEW & LAUNCH -->
            <div v-else class="space-y-5">
              <div>
                <h2 class="text-xl font-extrabold text-highlighted sm:text-2xl">
                  Ready to launch your store!
                </h2>
                <p class="mt-1 text-xs text-muted">
                  Review your details below. You can update everything anytime in Store Settings.
                </p>
              </div>

              <div
                class="divide-y divide-default rounded-2xl border border-default bg-muted/20 text-sm"
              >
                <div class="flex items-center justify-between px-4 py-3">
                  <span class="text-muted">Store Name</span>
                  <span class="font-bold text-highlighted">{{ form.businessName }}</span>
                </div>
                <div class="flex items-center justify-between px-4 py-3">
                  <span class="text-muted">Public URL</span>
                  <span class="font-medium text-primary">trove.cv/stores/{{ form.slug }}</span>
                </div>
                <div class="flex items-center justify-between px-4 py-3">
                  <span class="text-muted">Location</span>
                  <span class="font-medium text-highlighted"
                    >{{ form.city }}, {{ form.state }}</span
                  >
                </div>
                <div class="flex items-center justify-between gap-2 px-4 py-3">
                  <span class="shrink-0 text-muted">Support Contact</span>
                  <span class="truncate text-right font-medium text-highlighted">
                    {{ form.supportPhone }} • {{ form.supportEmail }}
                  </span>
                </div>
              </div>

              <div class="flex items-center justify-between pt-2">
                <UButton
                  color="neutral"
                  variant="ghost"
                  icon="i-mdi-arrow-left"
                  label="Back"
                  @click="currentStep = 1"
                />
                <UButton
                  color="primary"
                  variant="solid"
                  icon="i-mdi-rocket-launch-outline"
                  label="Launch My Store"
                  class="rounded-full px-7 font-bold"
                  :loading="isLoadingSeller || isUploadingAsset"
                  :disabled="isLoadingSeller || isUploadingAsset"
                  @click="handleCreateStore"
                />
              </div>
            </div>
          </div>
          <!-- Right: Live Storefront Preview (5 cols) -->
          <div class="lg:sticky lg:top-8 lg:col-span-5">
            <div class="mb-2 flex items-center justify-between px-1">
              <span class="text-xs font-extrabold tracking-wider text-muted uppercase">
                Live Storefront Preview
              </span>
              <UBadge color="success" variant="subtle" size="xs" label="Buyer View" />
            </div>

            <div class="overflow-hidden rounded-3xl border border-default bg-default shadow-md">
              <div class="h-32 w-full overflow-hidden bg-muted">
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
                    class="size-15 shrink-0 rounded-full border-2 border-default bg-default object-cover"
                  />

                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5">
                      <h3 class="truncate text-base font-bold text-highlighted">
                        {{ form.businessName.trim() || 'Your Store Name' }}
                      </h3>
                      <UIcon name="i-mdi-check-decagram" class="size-4.5 shrink-0 text-primary" />
                    </div>

                    <p class="truncate text-xs text-muted">
                      {{ [form.city, form.state].filter(Boolean).join(', ') || 'Praia, Santiago' }}
                    </p>
                  </div>
                </div>

                <p class="line-clamp-3 text-xs leading-relaxed text-muted">
                  {{
                    form.description.trim() ||
                    'Your store bio will appear here so shoppers know what makes your products and rentals special.'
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
