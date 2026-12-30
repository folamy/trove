<script setup lang="ts">
definePageMeta({
  middleware: 'rider-auth'
})

const supabase = useSupabaseClient()
const user = useSupabaseUser()
const { uid, riderProfile, updateRiderProfile, refresh } = useRiderProfile()
const { triggerHaptic } = useNativeBridge()

const isSaving = ref(false)
const form = reactive({
  phone: riderProfile.value?.phone ?? '',
  vehicleModel: riderProfile.value?.vehicle_model ?? '',
  plateNumber: riderProfile.value?.plate_number ?? ''
})

const idTypeOptions = [
  'National ID (NIN Slip / Card)',
  "Driver's License",
  "Voter's Card",
  'International Passport'
]

const kycForm = reactive({
  kycIdType: riderProfile.value?.kyc_id_type || 'National ID (NIN Slip / Card)',
  kycIdNumber: riderProfile.value?.kyc_id_number || ''
})

const newIdDocFile = ref<File | null>(null)
const newSelfieFile = ref<File | null>(null)
const idPreviewUrl = ref<string | null>(null)
const selfiePreviewUrl = ref<string | null>(null)
const isResubmittingKyc = ref(false)

const hasEmailPasswordIdentity = computed(() => {
  const identities = user.value?.identities ?? []
  return identities.some((identity: { provider: string }) => identity.provider === 'email')
})

const passwordForm = reactive({
  currentPassword: '',
  newPassword: '',
  confirmPassword: ''
})
const isUpdatingPassword = ref(false)

watch(newIdDocFile, file => {
  if (idPreviewUrl.value) {
    URL.revokeObjectURL(idPreviewUrl.value)
  }
  idPreviewUrl.value = file && file.type.startsWith('image/') ? URL.createObjectURL(file) : null
})

watch(newSelfieFile, file => {
  if (selfiePreviewUrl.value) {
    URL.revokeObjectURL(selfiePreviewUrl.value)
  }
  selfiePreviewUrl.value = file && file.type.startsWith('image/') ? URL.createObjectURL(file) : null
})

onBeforeUnmount(() => {
  if (idPreviewUrl.value) {
    URL.revokeObjectURL(idPreviewUrl.value)
  }
  if (selfiePreviewUrl.value) {
    URL.revokeObjectURL(selfiePreviewUrl.value)
  }
})

async function uploadKycReplacement(file: File, prefix: string): Promise<string | null> {
  if (!uid.value) {
    return null
  }
  const ext = file.name.split('.').pop() || 'jpg'
  const path = `${uid.value}/${prefix}-${Date.now()}.${ext}`
  const { error } = await supabase.storage.from('rider-kyc').upload(path, file, { upsert: true })
  if (error) {
    throw error
  }
  return path
}

async function handleResubmitKyc() {
  if (!uid.value || !riderProfile.value) {
    return
  }
  if (!kycForm.kycIdNumber.trim()) {
    notify({ message: 'Please enter your valid ID number', type: 'warning' })
    return
  }
  if (!newIdDocFile.value && !newSelfieFile.value) {
    notify({
      message: 'Please select a replacement Government ID or Selfie photo to resubmit',
      type: 'warning'
    })
    return
  }

  isResubmittingKyc.value = true
  try {
    const [uploadedIdPath, uploadedSelfiePath] = await Promise.all([
      newIdDocFile.value
        ? uploadKycReplacement(newIdDocFile.value, 'gov-id')
        : Promise.resolve(null),
      newSelfieFile.value
        ? uploadKycReplacement(newSelfieFile.value, 'selfie')
        : Promise.resolve(null)
    ])

    const ok = await updateRiderProfile({
      kyc_status: 'pending',
      kyc_rejection_reason: null,
      kyc_id_type: kycForm.kycIdType,
      kyc_id_number: kycForm.kycIdNumber.trim(),
      ...(uploadedIdPath ? { kyc_id_doc_url: uploadedIdPath } : {}),
      ...(uploadedSelfiePath ? { kyc_selfie_url: uploadedSelfiePath } : {})
    })

    if (!ok) {
      return
    }

    await triggerHaptic('heavy')
    newIdDocFile.value = null
    newSelfieFile.value = null
    await refresh()

    notify({
      message: 'KYC documents resubmitted! Our team will review them shortly.',
      type: 'positive'
    })
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not resubmit KYC documents',
      type: 'negative'
    })
  } finally {
    isResubmittingKyc.value = false
  }
}

async function handleSave() {
  isSaving.value = true
  try {
    const ok = await updateRiderProfile({
      phone: form.phone.trim(),
      vehicle_model: form.vehicleModel.trim() || null,
      plate_number: form.plateNumber.trim().toUpperCase() || null
    })
    if (ok) {
      await triggerHaptic('light')
      notify({ message: 'Rider profile updated!', type: 'positive' })
    }
  } finally {
    isSaving.value = false
  }
}

async function handleChangePassword() {
  const nextPwd = passwordForm.newPassword
  if (nextPwd.length < 6) {
    notify({ message: 'New password must be at least 6 characters long', type: 'warning' })
    return
  }
  if (nextPwd !== passwordForm.confirmPassword) {
    notify({ message: 'New passwords do not match', type: 'warning' })
    return
  }

  isUpdatingPassword.value = true
  try {
    if (hasEmailPasswordIdentity.value && user.value?.email) {
      if (!passwordForm.currentPassword) {
        notify({ message: 'Enter your current password to confirm', type: 'warning' })
        return
      }
      const { error: verifyErr } = await supabase.auth.signInWithPassword({
        email: user.value.email,
        password: passwordForm.currentPassword
      })
      if (verifyErr) {
        throw new Error('Current password is incorrect')
      }
    }

    const { error } = await supabase.auth.updateUser({
      password: nextPwd
    })
    if (error) {
      throw error
    }

    await triggerHaptic('medium')
    passwordForm.currentPassword = ''
    passwordForm.newPassword = ''
    passwordForm.confirmPassword = ''
    notify({ message: 'Password updated successfully!', type: 'positive' })
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not update password',
      type: 'negative'
    })
  } finally {
    isUpdatingPassword.value = false
  }
}

async function handleSignOut() {
  await supabase.auth.signOut()
  await navigateTo('/login', { replace: true })
}
</script>

<template>
  <div class="space-y-5">
    <section
      class="flex items-center justify-between gap-4 rounded-3xl border border-default bg-default p-5 shadow-xs"
    >
      <div class="flex min-w-0 items-center gap-3.5">
        <span
          class="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"
        >
          <UIcon name="i-mdi-account-badge-outline" class="size-7" />
        </span>
        <div class="min-w-0">
          <h1 class="truncate text-lg font-extrabold text-highlighted">
            {{ riderProfile?.full_name }}
          </h1>
          <div class="text-xs text-muted">
            {{ riderProfile?.city }}, {{ riderProfile?.state }} • ★
            {{ Number(riderProfile?.rating ?? 5).toFixed(1) }}
          </div>
        </div>
      </div>

      <UBadge
        :color="
          riderProfile?.kyc_status === 'verified'
            ? 'success'
            : riderProfile?.kyc_status === 'rejected'
              ? 'error'
              : 'warning'
        "
        variant="solid"
        size="sm"
        class="font-extrabold uppercase"
      >
        {{ riderProfile?.kyc_status }}
      </UBadge>
    </section>

    <!-- KYC Re-Upload Card (Visible ONLY when KYC was Rejected by Admin) -->
    <section
      v-if="riderProfile?.kyc_status === 'rejected'"
      class="space-y-4 rounded-3xl border border-error/40 bg-error/5 p-5 shadow-xs"
    >
      <div class="space-y-1">
        <div class="flex items-center gap-2 text-sm font-extrabold text-error">
          <UIcon name="i-mdi-shield-alert-outline" class="size-5 shrink-0" />
          <span>KYC Application Rejected — Re-Upload Required</span>
        </div>
        <p class="text-xs leading-relaxed text-default">
          <strong>Admin Note:</strong>
          {{
            riderProfile.kyc_rejection_reason ||
            'Your previous KYC documents were unclear. Please upload clear replacements below.'
          }}
        </p>
      </div>

      <form class="space-y-3.5" @submit.prevent="handleResubmitKyc">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <UFormField label="Government ID Type *">
            <USelect v-model="kycForm.kycIdType" size="lg" :items="idTypeOptions" class="w-full" />
          </UFormField>

          <UFormField label="ID Number *">
            <UInput v-model="kycForm.kycIdNumber" size="lg" class="w-full" />
          </UFormField>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <UFormField label="New Government ID Photo / PDF">
            <label
              class="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-error/40 bg-default p-3 text-center text-xs transition hover:border-primary"
            >
              <img
                v-if="idPreviewUrl"
                :src="idPreviewUrl"
                alt="New ID preview"
                class="h-16 w-full rounded-xl object-contain"
              />
              <UIcon v-else name="i-mdi-card-account-details-outline" class="size-6 text-primary" />
              <span class="line-clamp-1 font-bold text-highlighted">
                {{ newIdDocFile ? newIdDocFile.name : 'Tap to replace ID' }}
              </span>
              <input
                type="file"
                accept="image/*,.pdf"
                class="hidden"
                @change="
                  (e: Event) => (newIdDocFile = (e.target as HTMLInputElement).files?.[0] ?? null)
                "
              />
            </label>
          </UFormField>

          <UFormField label="New Clear Face Selfie">
            <label
              class="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-error/40 bg-default p-3 text-center text-xs transition hover:border-primary"
            >
              <img
                v-if="selfiePreviewUrl"
                :src="selfiePreviewUrl"
                alt="New selfie preview"
                class="h-16 w-full rounded-xl object-contain"
              />
              <UIcon v-else name="i-mdi-camera-account" class="size-6 text-primary" />
              <span class="line-clamp-1 font-bold text-highlighted">
                {{ newSelfieFile ? newSelfieFile.name : 'Tap to retake selfie' }}
              </span>
              <input
                type="file"
                accept="image/*"
                capture="user"
                class="hidden"
                @change="
                  (e: Event) => (newSelfieFile = (e.target as HTMLInputElement).files?.[0] ?? null)
                "
              />
            </label>
          </UFormField>
        </div>

        <UButton
          type="submit"
          block
          size="lg"
          color="primary"
          variant="solid"
          icon="i-mdi-upload-outline"
          label="Resubmit KYC for Review"
          class="min-h-12 rounded-2xl font-extrabold"
          :loading="isResubmittingKyc"
          :disabled="isResubmittingKyc"
        />
      </form>
    </section>

    <!-- Editable Contact & Vehicle Details -->
    <section class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-xs">
      <h2 class="text-base font-extrabold text-highlighted">Contact & Vehicle Info</h2>

      <form class="space-y-3.5" @submit.prevent="handleSave">
        <UFormField label="Phone Number">
          <UInput v-model="form.phone" size="lg" type="tel" class="w-full" />
        </UFormField>

        <UFormField label="Vehicle Make / Model">
          <UInput v-model="form.vehicleModel" size="lg" class="w-full" />
        </UFormField>

        <UFormField label="Plate Number">
          <UInput v-model="form.plateNumber" size="lg" class="w-full uppercase" />
        </UFormField>

        <UButton
          type="submit"
          block
          size="lg"
          color="primary"
          variant="solid"
          label="Save Changes"
          class="min-h-11 rounded-2xl font-extrabold"
          :loading="isSaving"
        />
      </form>
    </section>

    <!-- Account Password & Security -->
    <section class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-xs">
      <div>
        <h2 class="text-base font-extrabold text-highlighted">
          {{ hasEmailPasswordIdentity ? 'Change Login Password' : 'Set Backup Login Password' }}
        </h2>
        <p class="text-xs text-muted">
          {{
            hasEmailPasswordIdentity
              ? 'Confirm your current password to set a new one'
              : 'Add a password so you can also sign in with email & password'
          }}
        </p>
      </div>

      <form class="space-y-3.5" @submit.prevent="handleChangePassword">
        <UFormField label="Current Password *">
          <UInput
            v-model="passwordForm.currentPassword"
            size="lg"
            type="password"
            placeholder="Enter current password"
            class="w-full"
          />
        </UFormField>

        <UFormField label="New Password (Min 6 chars) *">
          <UInput
            v-model="passwordForm.newPassword"
            size="lg"
            type="password"
            placeholder="Enter new password"
            class="w-full"
          />
        </UFormField>

        <UFormField label="Confirm New Password *">
          <UInput
            v-model="passwordForm.confirmPassword"
            size="lg"
            type="password"
            placeholder="Repeat new password"
            class="w-full"
          />
        </UFormField>
      </form>
    </section>

    <UButton
      block
      size="lg"
      color="error"
      variant="outline"
      icon="i-mdi-logout"
      label="Sign Out"
      class="min-h-12 rounded-2xl font-extrabold"
      @click="handleSignOut"
    />
  </div>
</template>
