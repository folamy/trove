<script setup lang="ts">
definePageMeta({
  middleware: 'rider-auth',
  layout: false
})

const supabase = useSupabaseClient()
const user = useSupabaseUser()
const { riderProfile, refresh } = useRiderProfile()
const { triggerHaptic } = useNativeBridge()
const { data: ngStates, status: statesStatus } = await useGetNgState()
const isSigningOut = ref(false)

if (riderProfile.value) {
  await navigateTo('/', { replace: true })
}

const hasEmailPasswordIdentity = computed(() => {
  const identities = user.value?.identities ?? []
  return identities.some((identity: { provider: string }) => identity.provider === 'email')
})

const currentStep = ref<1 | 2 | 3>(1)

const wizardSteps = [
  { step: 1, title: 'Zone', icon: 'i-mdi-map-marker-radius-outline' },
  { step: 2, title: 'Vehicle', icon: 'i-mdi-moped-outline' },
  { step: 3, title: 'KYC ID', icon: 'i-mdi-shield-account-outline' }
] as const

const vehicleOptions = [
  {
    label: 'Motorcycle (Okada)',
    subtitle: 'Fast hot food & parcels',
    value: 'motorcycle',
    icon: 'i-mdi-moped-outline'
  },
  {
    label: 'Bicycle / E-Bike',
    subtitle: 'Short neighborhood hops',
    value: 'bicycle',
    icon: 'i-mdi-bicycle'
  },
  {
    label: 'Tricycle (Keke)',
    subtitle: 'Medium loads (15–120 kg)',
    value: 'tricycle',
    icon: 'i-mdi-rickshaw'
  },
  {
    label: 'Mini Van / Pickup',
    subtitle: 'Heavy appliances (>120 kg)',
    value: 'van',
    icon: 'i-mdi-van-utility'
  }
] as const

const idTypeOptions = [
  'National ID (NIN Slip / Card)',
  "Driver's License",
  "Voter's Card",
  'International Passport'
]

const form = reactive({
  fullName: user.value?.user_metadata?.full_name || user.value?.user_metadata?.name || '',
  phone: '',
  state: 'Lagos',
  city: '',
  vehicleType: 'motorcycle' as 'bicycle' | 'motorcycle' | 'tricycle' | 'van',
  vehicleModel: '',
  plateNumber: '',
  kycIdType: 'National ID (NIN Slip / Card)',
  kycIdNumber: '',
  guarantorName: '',
  guarantorPhone: '',
  backupPassword: '',
  confirmBackupPassword: ''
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

const idDocFile = ref<File | null>(null)
const selfieFile = ref<File | null>(null)
const idDocPreviewUrl = ref<string | null>(null)
const selfiePreviewUrl = ref<string | null>(null)
const isSubmitting = ref(false)

watch(idDocFile, file => {
  if (idDocPreviewUrl.value) {
    URL.revokeObjectURL(idDocPreviewUrl.value)
  }
  idDocPreviewUrl.value = file && file.type.startsWith('image/') ? URL.createObjectURL(file) : null
})

watch(selfieFile, file => {
  if (selfiePreviewUrl.value) {
    URL.revokeObjectURL(selfiePreviewUrl.value)
  }
  selfiePreviewUrl.value = file && file.type.startsWith('image/') ? URL.createObjectURL(file) : null
})

watch(
  riderProfile,
  async profile => {
    if (profile) {
      await navigateTo('/', { replace: true })
    }
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  if (idDocPreviewUrl.value) {
    URL.revokeObjectURL(idDocPreviewUrl.value)
  }
  if (selfiePreviewUrl.value) {
    URL.revokeObjectURL(selfiePreviewUrl.value)
  }
})

const stateItems = computed(() => (ngStates.value ?? []).map((s: { state: string }) => s.state))

function validateStep(step: 1 | 2 | 3): boolean {
  if (step === 1) {
    if (hasEmailPasswordIdentity.value && form.backupPassword) {
      if (form.backupPassword.length < 6) {
        notify({ message: 'Backup password must be at least 6 characters', type: 'warning' })
        return false
      }
      if (form.backupPassword !== form.confirmBackupPassword) {
        notify({ message: 'Backup passwords do not match', type: 'warning' })
        return false
      }
    }

    if (!form.fullName.trim() || !form.phone.trim() || !form.state || !form.city) {
      notify({
        message: 'Please enter your full name, phone number, state, and city/LGA',
        type: 'warning'
      })
      return false
    }
    return true
  }

  if (step === 2) {
    if (form.vehicleType !== 'bicycle' && !form.plateNumber.trim()) {
      notify({
        message: 'Vehicle plate number is required for motorized vehicles',
        type: 'warning'
      })
      return false
    }
    return true
  }

  if (!form.kycIdNumber.trim() || !idDocFile.value || !selfieFile.value) {
    notify({
      message: 'Enter your ID number and upload both your Government ID and a clear selfie',
      type: 'warning'
    })
    return false
  }
  return true
}

async function handleNextStep() {
  if (!validateStep(currentStep.value)) {
    await triggerHaptic('light')
    return
  }
  if (currentStep.value < 3) {
    await triggerHaptic('light')
    currentStep.value = (currentStep.value + 1) as 1 | 2 | 3
  }
}

async function handlePrevStep() {
  if (currentStep.value > 1) {
    await triggerHaptic('light')
    currentStep.value = (currentStep.value - 1) as 1 | 2 | 3
  }
}

async function uploadKycFile(file: File, prefix: string): Promise<string | null> {
  const uid = user.value?.sub ?? user.value?.id
  if (!uid) {
    return null
  }
  const ext = file.name.split('.').pop() || 'jpg'
  const path = `${uid}/${prefix}-${Date.now()}.${ext}`
  const { error } = await supabase.storage.from('rider-kyc').upload(path, file, { upsert: true })
  if (error) {
    throw error
  }
  return path
}

async function handleCompleteOnboarding() {
  const uid = user.value?.sub ?? user.value?.id
  if (!uid || !validateStep(3)) {
    return
  }

  isSubmitting.value = true
  try {
    const [idDocPath, selfiePath] = await Promise.all([
      uploadKycFile(idDocFile.value!, 'gov-id'),
      uploadKycFile(selfieFile.value!, 'selfie')
    ])
    if (hasEmailPasswordIdentity.value && form.backupPassword) {
      const { error: pwdError } = await supabase.auth.updateUser({
        password: form.backupPassword
      })
      if (pwdError) {
        throw pwdError
      }
    }

    const { error } = await supabase.from('riders').insert({
      id: uid,
      full_name: form.fullName.trim(),
      email: user.value?.email ?? null,
      phone: form.phone.trim(),
      state: form.state,
      city: form.city.trim(),
      vehicle_type: form.vehicleType,
      vehicle_model: form.vehicleModel.trim() || null,
      plate_number: form.plateNumber.trim().toUpperCase() || null,
      kyc_status: 'pending',
      kyc_id_type: form.kycIdType,
      kyc_id_number: form.kycIdNumber.trim(),
      kyc_id_doc_url: idDocPath,
      kyc_selfie_url: selfiePath,
      guarantor_name: form.guarantorName.trim() || null,
      guarantor_phone: form.guarantorPhone.trim() || null
    })

    if (error) {
      throw error
    }

    await triggerHaptic('heavy')
    await refresh()
    notify({
      message: 'Application submitted! Our compliance team is reviewing your KYC.',
      type: 'positive'
    })
    await navigateTo('/', { replace: true })
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not submit rider registration',
      type: 'negative'
    })
  } finally {
    isSubmitting.value = false
  }
}
async function handleSignOut() {
  isSigningOut.value = true
  try {
    await triggerHaptic('light')
    await supabase.auth.signOut()
    await navigateTo('/login', { replace: true })
  } finally {
    isSigningOut.value = false
  }
}
</script>

<template>
  <UApp>
    <div class="flex min-h-dvh flex-col bg-default pb-28 text-default">
      <!-- Sticky Mobile Wizard Header + Progress Bar -->
      <header class="sticky top-0 z-30 border-b border-default bg-default/95 backdrop-blur-xl">
        <div class="mx-auto max-w-xl space-y-3 px-4 py-3.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="grid size-8 place-items-center rounded-xl bg-primary text-white">
                <UIcon name="i-mdi-moped-outline" class="size-4.5" />
              </span>
              <span class="text-sm font-extrabold tracking-tight text-highlighted">
                Rider Setup
              </span>
            </div>

            <div class="flex items-center gap-2">
              <UBadge
                color="primary"
                variant="subtle"
                size="sm"
                class="rounded-full font-extrabold"
              >
                Step {{ currentStep }} of 3
              </UBadge>

              <UButton
                type="button"
                size="xs"
                color="error"
                variant="soft"
                icon="i-mdi-logout"
                label="Sign Out"
                class="min-h-8 rounded-full px-3 font-bold"
                :loading="isSigningOut"
                @click="handleSignOut"
              />
            </div>
          </div>

          <!-- 3-Segment Progress Stepper -->
          <div class="grid grid-cols-3 gap-2">
            <button
              v-for="item in wizardSteps"
              :key="item.step"
              type="button"
              :disabled="item.step > currentStep"
              class="space-y-1.5 text-left transition"
              :class="item.step <= currentStep ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'"
              @click="item.step < currentStep && (currentStep = item.step)"
            >
              <div
                class="h-1.5 w-full rounded-full transition-all"
                :class="item.step <= currentStep ? 'bg-primary' : 'bg-elevated'"
              />
              <div class="flex items-center gap-1 text-[11px] font-extrabold">
                <UIcon
                  :name="item.step < currentStep ? 'i-mdi-check-circle' : item.icon"
                  class="size-3.5"
                  :class="item.step <= currentStep ? 'text-primary' : 'text-muted'"
                />
                <span :class="item.step === currentStep ? 'text-highlighted' : 'text-muted'">
                  {{ item.title }}
                </span>
              </div>
            </button>
          </div>
        </div>
      </header>

      <!-- Active Step Card Container -->
      <main class="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-6">
        <!-- STEP 1: PERSONAL & DISPATCH ZONE -->
        <section
          v-if="currentStep === 1"
          class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-xs sm:p-6"
        >
          <div
            v-if="hasEmailPasswordIdentity"
            class="space-y-3 rounded-2xl border border-default bg-elevated/35 p-3.5"
          >
            <div>
              <div class="text-xs font-extrabold text-highlighted">
                Set a Backup Password (Optional)
              </div>
              <p class="text-[11px] text-muted">
                Allows you to sign in with email & password in addition to Google.
              </p>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <UFormField label="Password (Min 6 chars)">
                <UInput
                  v-model="form.backupPassword"
                  size="lg"
                  type="password"
                  placeholder="Create password"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Confirm Password">
                <UInput
                  v-model="form.confirmBackupPassword"
                  size="lg"
                  type="password"
                  placeholder="Repeat password"
                  class="w-full"
                />
              </UFormField>
            </div>
          </div>

          <div class="space-y-1">
            <h1 class="font-display text-xl font-extrabold text-highlighted sm:text-2xl">
              Personal & Dispatch Zone
            </h1>
            <p class="text-xs text-muted">
              Tell us where you operate so we can match you with nearby Kitchen & Express orders.
            </p>
          </div>

          <div class="space-y-3.5">
            <UFormField label="Full Legal Name *">
              <UInput
                v-model="form.fullName"
                size="lg"
                placeholder="Enter full name as on ID"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Phone Number (WhatsApp / Call) *">
              <UInput
                v-model="form.phone"
                size="lg"
                type="tel"
                placeholder="+234 800 000 0000"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Operating State *">
              <USelectMenu
                v-model="form.state"
                size="lg"
                :items="stateItems"
                :loading="statesStatus === 'pending'"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Primary City / LGA *">
              <USelectMenu
                v-model="form.city"
                size="lg"
                :items="ngLocations.combined"
                :disabled="!form.state"
                :loading="locationsStatus === 'pending'"
                placeholder="Select city / LGA"
                class="w-full"
              />
            </UFormField>
          </div>
        </section>

        <!-- STEP 2: VEHICLE DETAILS -->
        <section
          v-else-if="currentStep === 2"
          class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-xs sm:p-6"
        >
          <div class="space-y-1">
            <h1 class="font-display text-xl font-extrabold text-highlighted sm:text-2xl">
              Your Delivery Vehicle
            </h1>
            <p class="text-xs text-muted">
              Select your vehicle class so heavy loads are matched accurately to your capacity.
            </p>
          </div>

          <div class="grid grid-cols-2 gap-2.5">
            <button
              v-for="v in vehicleOptions"
              :key="v.value"
              type="button"
              class="flex min-h-22 cursor-pointer flex-col justify-between gap-1.5 rounded-2xl border p-3.5 text-left transition"
              :class="
                form.vehicleType === v.value
                  ? 'border-primary bg-primary/10 text-highlighted shadow-2xs'
                  : 'border-default hover:border-primary/40'
              "
              @click="form.vehicleType = v.value"
            >
              <UIcon
                :name="v.icon"
                class="size-6"
                :class="form.vehicleType === v.value ? 'text-primary' : 'text-muted'"
              />
              <div>
                <div class="text-xs font-extrabold">{{ v.label }}</div>
                <div class="text-[10px] text-muted">{{ v.subtitle }}</div>
              </div>
            </button>
          </div>

          <div class="space-y-3.5 pt-1">
            <UFormField label="Vehicle Make / Model">
              <UInput
                v-model="form.vehicleModel"
                size="lg"
                placeholder="e.g., Bajaj Boxer 150 / Haojue"
                class="w-full"
              />
            </UFormField>

            <UFormField
              :label="form.vehicleType === 'bicycle' ? 'Plate Number (Optional)' : 'Plate Number *'"
            >
              <UInput
                v-model="form.plateNumber"
                size="lg"
                placeholder="e.g., LAG-482-QA"
                class="w-full uppercase"
              />
            </UFormField>
          </div>
        </section>
        <!-- STEP 3: IDENTITY & GUARANTOR KYC -->
        <section
          v-else
          class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-xs sm:p-6"
        >
          <div class="space-y-1">
            <h1 class="font-display text-xl font-extrabold text-highlighted sm:text-2xl">
              Identity & Guarantor KYC
            </h1>
            <p class="text-xs text-muted">
              Upload clear photos of your Government ID and face selfie for fast verification.
            </p>
          </div>

          <div class="space-y-3.5">
            <UFormField label="Government ID Type *">
              <USelect v-model="form.kycIdType" size="lg" :items="idTypeOptions" class="w-full" />
            </UFormField>

            <UFormField label="ID Number (NIN / License No.) *">
              <UInput
                v-model="form.kycIdNumber"
                size="lg"
                placeholder="Enter ID number"
                class="w-full"
              />
            </UFormField>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <UFormField label="Government ID Photo / PDF *">
                <label
                  class="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-default bg-elevated/30 p-3 text-center text-xs transition hover:border-primary"
                >
                  <img
                    v-if="idDocPreviewUrl"
                    :src="idDocPreviewUrl"
                    alt="ID preview"
                    class="h-16 w-full rounded-xl object-contain"
                  />
                  <UIcon
                    v-else
                    name="i-mdi-card-account-details-outline"
                    class="size-6 text-primary"
                  />
                  <span class="line-clamp-1 font-bold text-highlighted">
                    {{ idDocFile ? idDocFile.name : 'Tap to upload ID' }}
                  </span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    class="hidden"
                    @change="
                      (e: Event) => (idDocFile = (e.target as HTMLInputElement).files?.[0] ?? null)
                    "
                  />
                </label>
              </UFormField>

              <UFormField label="Clear Face Selfie *">
                <label
                  class="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-default bg-elevated/30 p-3 text-center text-xs transition hover:border-primary"
                >
                  <img
                    v-if="selfiePreviewUrl"
                    :src="selfiePreviewUrl"
                    alt="Selfie preview"
                    class="h-16 w-full rounded-xl object-contain"
                  />
                  <UIcon v-else name="i-mdi-camera-account" class="size-6 text-primary" />
                  <span class="line-clamp-1 font-bold text-highlighted">
                    {{ selfieFile ? selfieFile.name : 'Tap to take selfie' }}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="user"
                    class="hidden"
                    @change="
                      (e: Event) => (selfieFile = (e.target as HTMLInputElement).files?.[0] ?? null)
                    "
                  />
                </label>
              </UFormField>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <UFormField label="Guarantor Full Name">
                <UInput
                  v-model="form.guarantorName"
                  size="lg"
                  placeholder="Guarantor's legal name"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Guarantor Phone Number">
                <UInput
                  v-model="form.guarantorPhone"
                  size="lg"
                  type="tel"
                  placeholder="+234 800 000 0000"
                  class="w-full"
                />
              </UFormField>
            </div>
          </div>
        </section>
      </main>

      <!-- Fixed Thumb-Friendly Mobile Bottom Step Dock -->
      <footer
        class="fixed inset-x-0 bottom-0 z-30 border-t border-default bg-default/95 px-4 py-3 backdrop-blur-md"
      >
        <div class="mx-auto flex max-w-xl items-center gap-2.5">
          <UButton
            v-if="currentStep > 1"
            type="button"
            size="lg"
            color="neutral"
            variant="outline"
            icon="i-mdi-arrow-left"
            label="Back"
            class="min-h-12 rounded-2xl px-4 font-bold"
            @click="handlePrevStep"
          />

          <UButton
            v-if="currentStep < 3"
            type="button"
            size="lg"
            color="primary"
            variant="solid"
            trailing-icon="i-mdi-arrow-right"
            :label="currentStep === 1 ? 'Continue to Vehicle' : 'Continue to KYC'"
            class="min-h-12 flex-1 justify-center rounded-2xl font-extrabold"
            @click="handleNextStep"
          />

          <UButton
            v-else
            type="button"
            size="lg"
            color="success"
            variant="solid"
            icon="i-mdi-shield-check-outline"
            label="Submit Rider Application"
            class="min-h-12 flex-1 justify-center rounded-2xl font-extrabold shadow-sm"
            :loading="isSubmitting"
            :disabled="isSubmitting"
            @click="handleCompleteOnboarding"
          />
        </div>
      </footer>
    </div>
  </UApp>
</template>
