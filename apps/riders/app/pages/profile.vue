<script setup lang="ts">
definePageMeta({
  middleware: 'rider-auth'
})

const supabase = useSupabaseClient()
const toast = useToast()
const { riderProfile, updateRiderProfile } = useRiderProfile()

const isSaving = ref(false)
const form = reactive({
  phone: riderProfile.value?.phone ?? '',
  vehicleModel: riderProfile.value?.vehicle_model ?? '',
  plateNumber: riderProfile.value?.plate_number ?? ''
})

async function handleSave() {
  isSaving.value = true
  try {
    const ok = await updateRiderProfile({
      phone: form.phone.trim(),
      vehicle_model: form.vehicleModel.trim() || null,
      plate_number: form.plateNumber.trim().toUpperCase() || null
    })
    if (ok) {
      toast.add({ title: 'Rider profile updated!', color: 'success' })
    }
  } finally {
    isSaving.value = false
  }
}

async function handleSignOut() {
  await supabase.auth.signOut()
  await navigateTo('/login', { replace: true })
}
</script>

<template>
  <div class="space-y-5">
    <!-- Rider Identity & KYC Status Card -->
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
