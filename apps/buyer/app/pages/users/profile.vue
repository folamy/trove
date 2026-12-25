<script setup lang="ts">
definePageMeta({
  middleware: 'auth',
  layout: 'account'
})

const { pageTitle, setPageTitle } = usePageTitle()
const userStore = useUserStore()
const { user, profile, isLoading, userEmail } = storeToRefs(userStore)
const { fetchProfile, updateProfile } = userStore

if (!profile.value) {
  await fetchProfile()
}

const { data: ngStates, status: statesStatus } = await useGetNgState()
const isSaving = ref(false)

const form = reactive({
  fullName: '',
  phoneNumber: '',
  state: '',
  city: '',
  address: ''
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

watch(
  [profile, user],
  ([p, u]) => {
    if (!form.fullName) {
      form.fullName = p?.full_name || u?.user_metadata?.full_name || u?.user_metadata?.name || ''
    }
    if (!form.phoneNumber && p?.phone_number) {
      form.phoneNumber = p.phone_number
    }
    if (!form.state && p?.state) {
      form.state = p.state
    }
    if (!form.city && p?.city) {
      form.city = p.city
    }
    if (!form.address && p?.address) {
      form.address = p.address
    }
  },
  { immediate: true, deep: true }
)

const stateItems = computed(() => (ngStates.value ?? []).map((s: { state: string }) => s.state))

async function handleSaveProfile() {
  isSaving.value = true
  try {
    await updateProfile({
      full_name: form.fullName.trim(),
      phone_number: form.phoneNumber.trim(),
      state: form.state ? String(form.state) : undefined,
      city: form.city.trim(),
      address: form.address.trim()
    })
  } finally {
    isSaving.value = false
  }
}

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'Personal & Delivery Information',
    caption: 'Complete or edit your delivery details'
  })
})
</script>

<template>
  <div class="mx-auto max-w-4xl p-4 sm:p-6">
    <div class="rounded-2xl border border-default bg-default p-4 sm:p-6">
      <div class="mb-5 border-b border-default pb-3">
        <h2 class="text-base font-bold text-highlighted">Personal & Delivery Information</h2>
        <p class="text-xs text-muted">
          Saved details will automatically pre-fill during checkout
        </p>
      </div>

      <div v-if="isLoading && !profile" class="space-y-4">
        <USkeleton class="h-10 w-full rounded-lg" />
        <USkeleton class="h-10 w-full rounded-lg" />
        <USkeleton class="h-10 w-full rounded-lg" />
      </div>

      <UForm
        v-else
        :schema="userProfileSchema"
        :state="form"
        class="space-y-4"
        @submit="handleSaveProfile"
      >
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <UFormField label="Full Name *" name="fullName">
            <UInput v-model="form.fullName" placeholder="Enter your full name" class="w-full" />
          </UFormField>

          <UFormField label="Email Address" hint="Managed by your Google account">
            <UInput :model-value="userEmail" disabled class="w-full" />
          </UFormField>

          <UFormField label="Phone Number *" name="phoneNumber">
            <UInput
              v-model="form.phoneNumber"
              type="tel"
              placeholder="e.g., +234 800 000 0000"
              class="w-full"
            />
          </UFormField>

          <UFormField label="State *" name="state">
            <USelectMenu
              v-model="form.state"
              :items="stateItems"
              placeholder="Select state"
              :loading="statesStatus === 'pending'"
              class="w-full"
            />
          </UFormField>

          <UFormField label="City / LGA" name="city">
            <USelectMenu
              v-model="form.city"
              :items="ngLocations.combined"
              icon="i-mdi-map-marker-outline"
              :placeholder="form.state ? 'Search or select city / LGA' : 'Select state first'"
              :disabled="!form.state"
              :loading="locationsStatus === 'pending'"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Street Address / Landmark *" name="address">
            <UInput
              v-model="form.address"
              placeholder="Neighborhood, street, or building"
              class="w-full"
            />
          </UFormField>
        </div>

        <div class="flex justify-end pt-2">
          <UButton
            type="submit"
            color="primary"
            variant="solid"
            icon="i-mdi-content-save-outline"
            label="Save Changes"
            class="rounded-full px-6 font-bold"
            :loading="isSaving"
            :disabled="isSaving"
          />
        </div>
      </UForm>
    </div>
  </div>
</template>
