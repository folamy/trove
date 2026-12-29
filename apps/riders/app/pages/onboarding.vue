<script setup lang="ts">
definePageMeta({
  middleware: 'rider-auth',
  layout: false
})

const supabase = useSupabaseClient()
const user = useSupabaseUser()
const toast = useToast()
const { riderProfile, refresh } = useRiderProfile()
const { data: ngStates, status: statesStatus } = await useGetNgState()

if (riderProfile.value) {
  await navigateTo('/', { replace: true })
}

const vehicleOptions = [
  { label: 'Dispatch Motorcycle (Okada)', value: 'motorcycle', icon: 'i-mdi-moped-outline' },
  { label: 'Bicycle / E-Bike', value: 'bicycle', icon: 'i-mdi-bicycle' },
  { label: 'Tricycle (Keke)', value: 'tricycle', icon: 'i-mdi-rickshaw' },
  { label: 'Mini Van / Pickup', value: 'van', icon: 'i-mdi-van-utility' }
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
  guarantorPhone: ''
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
const isSubmitting = ref(false)

const stateItems = computed(() => (ngStates.value ?? []).map((s: { state: string }) => s.state))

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
  if (!uid) {
    return
  }

  if (!form.fullName.trim() || !form.phone.trim() || !form.state || !form.city) {
    toast.add({ title: 'Please fill in your name, phone, state, and city/LGA', color: 'warning' })
    return
  }

  if (form.vehicleType !== 'bicycle' && !form.plateNumber.trim()) {
    toast.add({
      title: 'Vehicle plate number is required for motorized vehicles',
      color: 'warning'
    })
    return
  }

  if (!form.kycIdNumber.trim() || !idDocFile.value || !selfieFile.value) {
    toast.add({
      title: 'Please enter your ID number and upload both your Government ID and a clear selfie',
      color: 'warning'
    })
    return
  }

  isSubmitting.value = true
  try {
    const [idDocPath, selfiePath] = await Promise.all([
      uploadKycFile(idDocFile.value, 'gov-id'),
      uploadKycFile(selfieFile.value, 'selfie')
    ])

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

    await refresh()
    toast.add({
      title: 'Application submitted! Our compliance team is reviewing your KYC.',
      color: 'success',
      icon: 'i-mdi-check-decagram'
    })
    await navigateTo('/', { replace: true })
  } catch (error) {
    toast.add({
      title: error instanceof Error ? error.message : 'Could not submit rider registration',
      color: 'error',
      icon: 'i-mdi-alert-circle-outline'
    })
  } finally {
    isSubmitting.value = false
  }
}
</script>
<template>
  <UApp>
    <div class="mx-auto max-w-2xl space-y-6 px-4 py-6 pb-28">
      <div class="space-y-1">
        <UBadge
          color="primary"
          variant="subtle"
          size="sm"
          label="RIDER ONBOARDING & KYC"
          class="font-bold"
        />
        <h1
          class="font-display text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl"
        >
          Complete Your Rider Profile
        </h1>
        <p class="text-xs text-muted sm:text-sm">
          Verified riders receive live Kitchen & Retail Express delivery requests across Nigeria.
        </p>
      </div>

      <form class="space-y-5" @submit.prevent="handleCompleteOnboarding">
        <!-- 1. Personal & Zone -->
        <section class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-xs">
          <h2 class="text-base font-extrabold text-highlighted">1. Personal & Dispatch Zone</h2>

          <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <UFormField label="Full Legal Name *">
              <UInput
                v-model="form.fullName"
                size="lg"
                placeholder="Enter full name"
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

        <!-- 2. Vehicle Selection -->
        <section class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-xs">
          <h2 class="text-base font-extrabold text-highlighted">2. Vehicle Details</h2>

          <div class="grid grid-cols-2 gap-2.5">
            <button
              v-for="v in vehicleOptions"
              :key="v.value"
              type="button"
              class="flex min-h-16 cursor-pointer flex-col justify-between gap-1.5 rounded-2xl border p-3.5 text-left transition"
              :class="
                form.vehicleType === v.value
                  ? 'border-primary bg-primary/10 text-highlighted'
                  : 'border-default hover:border-primary/40'
              "
              @click="form.vehicleType = v.value"
            >
              <UIcon
                :name="v.icon"
                class="size-6"
                :class="form.vehicleType === v.value ? 'text-primary' : 'text-muted'"
              />
              <span class="text-xs font-extrabold">{{ v.label }}</span>
            </button>
          </div>

          <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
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

        <section class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-xs">
          <h2 class="text-base font-extrabold text-highlighted">3. Identity & Guarantor KYC</h2>

          <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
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

            <UFormField label="Upload Government ID Photo *">
              <input
                type="file"
                accept="image/*,.pdf"
                class="block w-full rounded-xl border border-default p-2.5 text-xs"
                @change="
                  (e: Event) => (idDocFile = (e.target as HTMLInputElement).files?.[0] ?? null)
                "
              />
            </UFormField>

            <UFormField label="Upload Clear Face Selfie *">
              <input
                type="file"
                accept="image/*"
                capture="user"
                class="block w-full rounded-xl border border-default p-2.5 text-xs"
                @change="
                  (e: Event) => (selfieFile = (e.target as HTMLInputElement).files?.[0] ?? null)
                "
              />
            </UFormField>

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
        </section>

        <UButton
          type="submit"
          block
          size="xl"
          color="primary"
          variant="solid"
          icon="i-mdi-shield-check-outline"
          label="Submit Rider Application"
          class="min-h-13 rounded-2xl font-extrabold shadow-sm"
          :loading="isSubmitting"
          :disabled="isSubmitting"
        />
      </form>
    </div>
  </UApp>
</template>
