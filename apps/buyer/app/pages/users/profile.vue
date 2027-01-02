<script setup lang="ts">
definePageMeta({
  middleware: ['auth', 'reset-page-title'],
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
  <div class="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
    <section
      class="flex flex-col justify-between gap-4 rounded-3xl border border-default bg-default p-5 shadow-2xs sm:flex-row sm:items-center sm:p-6"
    >
      <div class="flex min-w-0 items-center gap-4">
        <UAvatar
          :src="profile?.picture || user?.user_metadata?.avatar_url || undefined"
          :alt="form.fullName || userEmail || 'Trove User'"
          size="2xl"
          class="shrink-0 rounded-2xl"
        />
        <div class="min-w-0 space-y-0.5">
          <div class="flex items-center gap-2">
            <h1 class="truncate text-lg font-extrabold text-highlighted sm:text-xl">
              {{ form.fullName || 'Trove Member' }}
            </h1>
            <UBadge
              color="primary"
              variant="subtle"
              size="xs"
              icon="i-mdi-shield-check-outline"
              label="Verified Account"
              class="rounded-full font-bold"
            />
          </div>
          <p class="truncate text-xs text-muted">{{ userEmail }}</p>
        </div>
      </div>

      <div class="flex flex-wrap gap-2">
        <UButton
          to="/users/orders"
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-package-variant-closed"
          label="Orders"
          class="min-h-10 rounded-full px-4 font-bold"
        />
        <UButton
          to="/users/wishlist"
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-heart-outline"
          label="Wishlist"
          class="min-h-10 rounded-full px-4 font-bold"
        />
      </div>
    </section>

    <!-- Delivery Profile Form -->
    <section class="rounded-3xl border border-default bg-default p-5 shadow-2xs sm:p-7">
      <div class="mb-5 border-b border-default pb-4">
        <h2 class="text-base font-extrabold text-highlighted sm:text-lg">
          Personal & Default Delivery Address
        </h2>
        <p class="mt-0.5 text-xs text-muted">
          Saved details automatically pre-fill during Retail and Kitchen checkout
        </p>
      </div>

      <div v-if="isLoading && !profile" class="space-y-4">
        <USkeleton class="h-11 w-full rounded-2xl" />
        <USkeleton class="h-11 w-full rounded-2xl" />
        <USkeleton class="h-11 w-full rounded-2xl" />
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
            <UInput
              v-model="form.fullName"
              size="lg"
              placeholder="Enter your full name"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Email Address" hint="Managed by Google">
            <UInput :model-value="userEmail" size="lg" disabled class="w-full" />
          </UFormField>

          <UFormField label="Phone Number *" name="phoneNumber">
            <UInput
              v-model="form.phoneNumber"
              size="lg"
              type="tel"
              placeholder="+234 900 0000"
              class="w-full"
            />
          </UFormField>

          <UFormField label="State *" name="state">
            <USelectMenu
              v-model="form.state"
              size="lg"
              :items="stateItems"
              placeholder="Select a state"
              :loading="statesStatus === 'pending'"
              class="w-full"
            />
          </UFormField>

          <UFormField label="City / Area" name="city">
            <USelectMenu
              v-model="form.city"
              size="lg"
              :items="ngLocations.combined"
              icon="i-mdi-map-marker-outline"
              :placeholder="form.state ? 'Search or select city / area' : 'Select state first'"
              :disabled="!form.state"
              :loading="locationsStatus === 'pending'"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Street Address / Landmark *" name="address">
            <UInput
              v-model="form.address"
              size="lg"
              placeholder="House number, street name, or landmark..."
              class="w-full"
            />
          </UFormField>
        </div>

        <div class="flex justify-end pt-3">
          <UButton
            type="submit"
            size="lg"
            color="primary"
            variant="solid"
            icon="i-mdi-content-save-outline"
            label="Save Changes"
            class="min-h-12 w-full justify-center rounded-full px-7 font-extrabold shadow-xs sm:w-auto"
            :loading="isSaving"
            :disabled="isSaving"
          />
        </div>
      </UForm>
    </section>
  </div>
</template>
