<script setup lang="ts">
definePageMeta({
  middleware: ['auth', 'reset-page-title'],
  layout: 'account'
})

type JobCategory =
  | (typeof JOB_CATEGORIES)[number]['value']
  | (typeof BLUE_COLLAR_CATEGORIES)[number]['value']

type JobType = (typeof JOB_TYPES)[number]['value']
type WorkMode = (typeof WORK_MODES)[number]['value']

const route = useRoute()
const jobId = computed(() => String(route.params.id ?? ''))
const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const { pageTitle, setPageTitle } = usePageTitle()
const { data: states, status: statesStatus } = await useGetNgState()

const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)
const saving = ref(false)
const logoInputRef = ref<HTMLInputElement | null>(null)
const existingLogoUrl = ref<string | null>(null)

const { pay, closeModal } = useFlutterwave()
const { profile, userEmail } = storeToRefs(useUserStore())
const formatPrice = (price: number) => usePriceFormatter(price)
const boosting = ref(false)

const LOGO_VALIDATOR: ValidatorConfig = {
  minDimensions: { width: 150, height: 150 },
  maxDimensions: { width: 6000, height: 6000 },
  maxFileSize: 5 * 1024 * 1024,
  acceptedTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
  maxFilesCount: 1,
  existFilesLength: 0
}

const {
  data: job,
  status: loadStatus,
  refresh: refreshJob
} = await useAsyncData(
  () => `edit-job-${jobId.value}-${uid.value ?? 'guest'}`,
  async () => {
    if (!jobId.value || !uid.value) {
      return null
    }
    const { data, error } = await supabase
      .from('job_listings')
      .select('*')
      .eq('id', jobId.value)
      .eq('employer_id', uid.value)
      .maybeSingle()

    if (error) {
      return null
    }
    return data
  },
  { watch: [jobId, uid] }
)

const { data: boostPricing, refresh: refreshPricing } = await useAsyncData(
  () => `edit-job-pricing-${uid.value ?? 'anon'}`,
  async () => {
    const [settingsRes, countRes] = await Promise.all([
      supabase
        .from('platform_settings')
        .select('free_active_jobs_limit, extra_job_post_fee_ngn, featured_job_boost_fee_ngn')
        .eq('id', 1)
        .maybeSingle(),
      uid.value
        ? supabase
            .from('job_listings')
            .select('*', { count: 'exact', head: true })
            .eq('employer_id', uid.value)
            .eq('status', 'open')
        : Promise.resolve({ count: 0 })
    ])

    return {
      freeLimit: Number(settingsRes.data?.free_active_jobs_limit ?? 1),
      extraJobFee: Number(settingsRes.data?.extra_job_post_fee_ngn ?? 2500),
      featuredBoostFee: Number(settingsRes.data?.featured_job_boost_fee_ngn ?? 4000),
      openCount: countRes.count ?? 0
    }
  },
  {
    default: () => ({ freeLimit: 1, extraJobFee: 2500, featuredBoostFee: 4000, openCount: 0 }),
    watch: [uid]
  }
)

const isCurrentlyFeatured = computed(() =>
  Boolean(
    job.value?.is_featured &&
    job.value?.featured_until &&
    new Date(job.value.featured_until).getTime() > Date.now()
  )
)

const isReopeningOverLimit = computed(() => {
  if (!job.value) {
    return false
  }
  const wasClosedOrPaused = job.value.status !== 'open'
  const wantsOpen = form.status === 'open'
  return (
    wasClosedOrPaused && wantsOpen && boostPricing.value.openCount >= boostPricing.value.freeLimit
  )
})

const isHydrating = ref(true)

const form = reactive({
  company_name: '',
  title: '',
  job_track: 'corporate' as JobTrack,
  require_cv: true,
  category: 'retail_sales' as JobCategory,
  job_type: 'full_time' as JobType,
  work_mode: 'on_site' as WorkMode,
  state: 'Lagos',
  city: '',
  salary_min: null as number | null,
  salary_max: null as number | null,
  salary_period: 'month',
  hide_salary: false,
  description: '',
  requirementsText: '',
  application_email: '',
  application_whatsapp: '',
  openings_count: 1,
  status: 'open' as 'open' | 'paused' | 'closed',
  pendingLogoFile: null as File | null
})

const activeCategoryOptions = computed<{ label: string; value: JobCategory }[]>(() =>
  form.job_track === 'blue_collar' ? [...BLUE_COLLAR_CATEGORIES] : [...JOB_CATEGORIES]
)

watch(
  () => form.job_track,
  nextTrack => {
    if (isHydrating.value) {
      return
    }
    if (nextTrack === 'blue_collar') {
      form.require_cv = false
      form.category = 'drivers_dispatch'
    } else {
      form.require_cv = true
      form.category = 'retail_sales'
    }
  }
)

watch(
  job,
  row => {
    if (!row) {
      return
    }
    isHydrating.value = true
    form.company_name = row.company_name ?? ''
    form.title = row.title ?? ''
    form.job_track = (row.job_track as JobTrack) || 'corporate'
    form.require_cv = row.require_cv !== false
    form.category = (row.category as JobCategory) || 'retail_sales'
    form.job_type = (row.job_type as JobType) || 'full_time'
    form.work_mode = (row.work_mode as WorkMode) || 'on_site'
    form.state = row.state ?? 'Lagos'
    form.city = row.city ?? ''
    form.salary_min = row.salary_min !== null ? Number(row.salary_min) : null
    form.salary_max = row.salary_max !== null ? Number(row.salary_max) : null
    form.salary_period = row.salary_period ?? 'month'
    form.hide_salary = Boolean(row.hide_salary)
    form.description = row.description ?? ''
    form.requirementsText = Array.isArray(row.requirements) ? row.requirements.join('\n') : ''
    form.application_email = row.application_email ?? ''
    form.application_whatsapp = row.application_whatsapp ?? ''
    form.status = (row.status as 'open' | 'paused' | 'closed') || 'open'
    existingLogoUrl.value = row.company_logo_url ?? null
    form.openings_count = Number(row.openings_count ?? 1)
    nextTick(() => {
      isHydrating.value = false
    })
  },
  { immediate: true }
)

const logoPreview = computed(() =>
  form.pendingLogoFile ? URL.createObjectURL(form.pendingLogoFile) : existingLogoUrl.value || ''
)

const stateItems = computed(() => (states.value ?? []).map((s: { state: string }) => s.state))

const salaryPeriods = [
  { label: 'Per Month', value: 'month' },
  { label: 'Per Week', value: 'week' },
  { label: 'Per Day', value: 'day' },
  { label: 'Per Hour', value: 'hour' },
  { label: 'Per Year', value: 'year' }
]

const statusOptions = [
  { label: 'Open (Accepting CVs)', value: 'open' },
  { label: 'Paused (Hidden)', value: 'paused' },
  { label: 'Closed (Filled)', value: 'closed' }
]

async function handleLogoChange(e: Event) {
  const input = e.target as HTMLInputElement
  const rawFiles = [...(input.files ?? [])]
  input.value = ''
  if (!rawFiles.length) {
    return
  }

  const { validFiles, errors } = await useValidateUploadedImages(rawFiles, LOGO_VALIDATOR)
  const [firstValid] = validFiles
  if (errors.length > 0 || !firstValid) {
    const [firstError] = errors
    notify({ message: firstError ?? 'Invalid company logo', type: 'negative' })
    return
  }

  form.pendingLogoFile = await compressImageForUpload(firstValid, 500, 350 * 1024)
}

async function handleSave() {
  if (!uid.value || !job.value) {
    return
  }
  if (isReopeningOverLimit.value) {
    notify({
      message: `You already have ${boostPricing.value.openCount} active open job(s). Close an active job first or post a new listing.`,
      type: 'warning'
    })
    return
  }
  saving.value = true
  try {
    let nextLogoUrl = existingLogoUrl.value

    if (form.pendingLogoFile) {
      const path = `${uid.value}/${Date.now()}.jpg`
      const { error: uploadErr } = await supabase.storage
        .from('company-logos')
        .upload(path, form.pendingLogoFile, { upsert: true })

      if (uploadErr) {
        throw uploadErr
      }
      const { data: pub } = supabase.storage.from('company-logos').getPublicUrl(path)
      nextLogoUrl = pub.publicUrl
    }

    const requirements = form.requirementsText
      .split('\n')
      .map(line => line.replace(/^[-•*]\s*/, '').trim())
      .filter(Boolean)

    const { error } = await supabase
      .from('job_listings')
      .update({
        company_name: form.company_name.trim(),
        company_logo_url: nextLogoUrl,
        title: form.title.trim(),
        job_track: form.job_track,
        require_cv: form.require_cv,
        category: form.category,
        job_type: form.job_type,
        work_mode: form.work_mode,
        state: form.state || null,
        city: form.city.trim() || null,
        salary_min: form.hide_salary || !form.salary_min ? null : Number(form.salary_min),
        salary_max: form.hide_salary || !form.salary_max ? null : Number(form.salary_max),
        salary_period: form.salary_period,
        hide_salary: form.hide_salary,
        description: form.description.trim(),
        requirements,
        application_email: form.application_email.trim() || null,
        application_whatsapp: form.application_whatsapp.trim() || null,
        status: form.status,
        published: form.status === 'open',
        // oxlint-disable-next-line unicorn/max-nested-calls
        openings_count: Math.max(1, Math.floor(Number(form.openings_count) || 1)),
        updated_at: new Date().toISOString()
      })
      .eq('id', job.value.id)
      .eq('employer_id', uid.value)

    if (error) {
      throw error
    }

    notify({ message: 'Job posting updated!', type: 'positive' })
    await navigateTo('/users/jobs/manage', { replace: true })
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not update job posting'
    notify({ message: msg, type: 'negative' })
  } finally {
    saving.value = false
  }
}

async function handleBoostThisJob() {
  if (!uid.value || !job.value) {
    return
  }

  const email = profile.value?.email || userEmail.value
  if (!email) {
    notify({ message: 'Missing account email for payment receipt', type: 'negative' })
    return
  }

  boosting.value = true
  const txRef = `BOOST-${job.value.id.slice(0, 8)}-${Date.now()}`

  try {
    await pay({
      tx_ref: txRef,
      amount: boostPricing.value.featuredBoostFee,
      currency: 'NGN',
      customerEmail: email,
      customerPhone: profile.value?.phone_number || form.application_whatsapp || '',
      customerName: form.company_name.trim() || profile.value?.full_name || 'Trove Employer',
      meta: {
        purpose: 'job_boost',
        job_id: job.value.id,
        employer_id: uid.value,
        title: 'Featured Job Boost (14 Days)',
        description: `Boost "${job.value.title}" to top of /jobs`
      },
      onSuccess: async response => {
        try {
          await $fetch('/api/jobs/verify-payment', {
            method: 'POST',
            body: {
              action: 'boost',
              jobId: job.value!.id,
              transactionId: String(response.transaction_id),
              txRef
            }
          })

          closeModal()
          notify({
            message: `"${job.value!.title}" is now Featured at the top of search for 14 days!`,
            type: 'positive'
          })
          await Promise.all([refreshJob(), refreshPricing()])
        } catch (error) {
          notify({
            message: error instanceof Error ? error.message : 'Could not verify boost payment',
            type: 'negative'
          })
        } finally {
          boosting.value = false
        }
      },
      onClose: () => {
        boosting.value = false
      }
    })
  } catch (error) {
    boosting.value = false
    notify({
      message: error instanceof Error ? error.message : 'Could not launch payment',
      type: 'negative'
    })
  }
}

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: job.value ? `Edit: ${job.value.title}` : 'Edit Job Posting',
    caption: 'Update salary, requirements, role description, or listing status'
  })
})
</script>

<template>
  <div class="mx-auto max-w-5xl p-4 pb-24 sm:p-6 lg:pb-6">
    <!-- Loading State -->
    <div v-if="loadStatus === 'pending'" class="space-y-4">
      <USkeleton class="h-12 rounded-2xl" />
      <USkeleton class="h-96 rounded-3xl" />
    </div>

    <!-- Not Found / Unauthorized State -->
    <div
      v-else-if="!job"
      class="flex flex-col items-center justify-center gap-3 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-2xs"
    >
      <UIcon name="i-mdi-briefcase-remove-outline" class="size-12 text-error" />
      <h2 class="text-lg font-extrabold text-highlighted">Job posting not found</h2>
      <p class="text-xs text-muted">
        This job posting does not exist or belongs to another account.
      </p>
      <UButton
        to="/users/jobs/manage"
        size="lg"
        color="secondary"
        label="Back to Employer Hub"
        class="mt-1 min-h-11 rounded-full px-6 font-extrabold"
      />
    </div>

    <!-- Edit Form -->
    <UForm v-else :schema="jobPostingSchema" :state="form" class="space-y-5" @submit="handleSave">
      <!-- Top Action Bar -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <UButton
          to="/users/jobs/manage"
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-arrow-left"
          label="Back to Employer Hub"
          class="min-h-10 rounded-full px-4 font-bold"
        />

        <div class="flex items-center gap-2">
          <UButton
            :to="`/jobs/${job.slug}`"
            size="md"
            color="neutral"
            variant="outline"
            icon="i-mdi-open-in-new"
            label="View Public Page"
            class="min-h-10 rounded-full px-4 font-bold"
          />
          <UButton
            type="submit"
            size="lg"
            color="secondary"
            variant="solid"
            icon="i-mdi-content-save-outline"
            label="Save Changes"
            class="min-h-11 rounded-full px-6 font-extrabold"
            :loading="saving"
            :disabled="saving"
          />
        </div>
      </div>

      <div class="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <!-- Left Column (8 cols): Company, Role & Description -->
        <div class="space-y-5 lg:col-span-8">
          <div class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-2xs sm:p-6">
            <h2 class="text-base font-extrabold text-highlighted">Company or Organization</h2>

            <div class="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div class="flex items-center gap-3">
                <UAvatar
                  :src="logoPreview || undefined"
                  :alt="form.company_name || 'Company'"
                  size="2xl"
                  class="shrink-0 rounded-2xl"
                />
                <div>
                  <input
                    ref="logoInputRef"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    class="hidden"
                    @change="handleLogoChange"
                  />
                  <UButton
                    type="button"
                    size="sm"
                    color="secondary"
                    variant="outline"
                    icon="i-mdi-upload"
                    label="Change Logo"
                    class="min-h-9 rounded-full px-4 font-bold"
                    @click="logoInputRef?.click()"
                  />
                  <p class="mt-1 text-[11px] text-muted">Square PNG or JPG recommended</p>
                </div>
              </div>

              <UFormField label="Company / Business Name *" name="company_name" class="flex-1">
                <UInput v-model="form.company_name" size="lg" class="w-full" />
              </UFormField>
            </div>
          </div>
          <div class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-2xs sm:p-6">
            <h2 class="text-base font-extrabold text-highlighted">Role Details</h2>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                v-for="track in JOB_TRACKS"
                :key="track.value"
                type="button"
                class="flex cursor-pointer items-start gap-3 rounded-2xl border p-4 text-left transition"
                :class="
                  form.job_track === track.value
                    ? 'border-secondary bg-secondary/10 ring-1 ring-secondary/30'
                    : 'border-default bg-elevated/30 hover:border-secondary/40'
                "
                @click="form.job_track = track.value"
              >
                <UIcon :name="track.icon" class="mt-0.5 size-5 shrink-0 text-secondary" />
                <div>
                  <div class="text-sm font-extrabold text-highlighted">{{ track.label }}</div>
                  <p class="mt-0.5 text-xs text-muted">{{ track.description }}</p>
                </div>
              </button>
            </div>

            <div
              class="flex items-center justify-between rounded-2xl border border-default bg-elevated/35 px-4 py-3.5"
            >
              <div>
                <div class="text-xs font-extrabold text-highlighted">
                  Require PDF / DOCX Resume (CV)
                </div>
                <p class="text-[11px] text-muted">
                  {{
                    form.require_cv
                      ? 'Applicants must upload a CV file to apply'
                      : 'Quick-Apply enabled: applicants can apply with phone, experience & trade skills (CV optional)'
                  }}
                </p>
              </div>
              <USwitch v-model="form.require_cv" color="secondary" />
            </div>

            <UFormField label="Job Title *" name="title">
              <UInput v-model="form.title" size="lg" class="w-full" />
            </UFormField>

            <UFormField
              label="Number of Openings (Headcount) *"
              name="openings_count"
              hint="Auto-closes once all spots are offered"
            >
              <UInput
                v-model.number="form.openings_count"
                size="lg"
                type="number"
                min="1"
                max="500"
                icon="i-mdi-account-multiple-plus-outline"
                class="w-full"
              />
            </UFormField>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <UFormField label="Department / Category *" name="category">
                <USelect
                  v-model="form.category"
                  size="lg"
                  :items="activeCategoryOptions"
                  value-key="value"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Employment Type *" name="job_type">
                <USelect
                  v-model="form.job_type"
                  size="lg"
                  :items="[...JOB_TYPES]"
                  value-key="value"
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Work Mode *" name="work_mode">
                <USelect
                  v-model="form.work_mode"
                  size="lg"
                  :items="[...WORK_MODES]"
                  value-key="value"
                  class="w-full"
                />
              </UFormField>
            </div>

            <UFormField label="Role Description *" name="description">
              <UTextarea v-model="form.description" :rows="10" class="w-full" />
            </UFormField>

            <UFormField
              label="Key Requirements (One per line)"
              name="requirementsText"
              hint="Each new line becomes a bullet point on the job page"
            >
              <UTextarea v-model="form.requirementsText" :rows="5" class="w-full" />
            </UFormField>
          </div>
        </div>
        <!-- Right Column (4 cols): Status, Location, Salary & Contact -->
        <div class="space-y-5 lg:col-span-4">
          <div class="space-y-3 rounded-3xl border border-default bg-default p-5 shadow-2xs">
            <h2 class="text-base font-extrabold text-highlighted">Listing Status</h2>
            <UFormField label="Visibility" name="status">
              <USelect
                v-model="form.status"
                size="lg"
                :items="statusOptions"
                value-key="value"
                class="w-full"
              />
            </UFormField>
          </div>

          <!-- Featured Promotion Card -->
          <div class="space-y-3 rounded-3xl border border-default bg-default p-5 shadow-2xs">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-base font-extrabold text-highlighted">Featured Promotion</h2>
              <UBadge
                :color="isCurrentlyFeatured ? 'warning' : 'neutral'"
                variant="subtle"
                size="xs"
                class="rounded-full font-bold"
              >
                {{ isCurrentlyFeatured ? 'Active Boost' : 'Standard' }}
              </UBadge>
            </div>

            <p v-if="isCurrentlyFeatured" class="text-xs text-muted">
              Pinned at the top of search until
              <strong class="text-highlighted">
                {{ new Date(job.featured_until!).toLocaleDateString('en-GB') }} </strong
              >.
            </p>
            <template v-else>
              <p class="text-xs text-muted">
                Pin this job above standard listings for 14 days with a Featured badge.
              </p>
              <UButton
                type="button"
                block
                size="lg"
                color="warning"
                variant="soft"
                icon="i-mdi-rocket-launch-outline"
                :label="`Boost to Featured (${formatPrice(boostPricing.featuredBoostFee)})`"
                class="min-h-11 rounded-full font-extrabold"
                :loading="boosting"
                :disabled="form.status !== 'open'"
                @click="handleBoostThisJob"
              />
              <p v-if="form.status !== 'open'" class="text-[11px] text-muted">
                Set listing status to <strong>Open</strong> to boost.
              </p>
            </template>
          </div>

          <div class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-2xs">
            <h2 class="text-base font-extrabold text-highlighted">Location</h2>

            <UFormField label="Island / State *" name="state">
              <USelect
                v-model="form.state"
                size="lg"
                :items="stateItems"
                icon="i-mdi-map-marker-outline"
                :loading="statesStatus === 'pending'"
                class="w-full"
              />
            </UFormField>

            <UFormField label="City / Area *" name="city">
              <UInput v-model="form.city" size="lg" class="w-full" />
            </UFormField>
          </div>
          <div class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-2xs">
            <div class="flex items-center justify-between">
              <h2 class="text-base font-extrabold text-highlighted">Compensation</h2>
              <USwitch v-model="form.hide_salary" label="Hide" size="sm" />
            </div>

            <template v-if="!form.hide_salary">
              <div class="grid grid-cols-2 gap-2">
                <UFormField label="Min Salary" name="salary_min">
                  <UInput
                    v-model.number="form.salary_min"
                    size="lg"
                    type="number"
                    min="0"
                    class="w-full"
                  />
                </UFormField>
                <UFormField label="Max Salary" name="salary_max">
                  <UInput
                    v-model.number="form.salary_max"
                    size="lg"
                    type="number"
                    min="0"
                    class="w-full"
                  />
                </UFormField>
              </div>

              <UFormField label="Pay Period" name="salary_period">
                <USelect
                  v-model="form.salary_period"
                  size="lg"
                  :items="salaryPeriods"
                  value-key="value"
                  class="w-full"
                />
              </UFormField>
            </template>
            <p v-else class="text-xs text-muted">
              Salary will be displayed publicly as "Competitive Salary".
            </p>
          </div>

          <div class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-2xs">
            <h2 class="text-base font-extrabold text-highlighted">Direct Apply Channels</h2>

            <UFormField label="WhatsApp Number" name="application_whatsapp">
              <UInput v-model="form.application_whatsapp" size="lg" type="tel" class="w-full" />
            </UFormField>

            <UFormField label="Application Email" name="application_email">
              <UInput v-model="form.application_email" size="lg" type="email" class="w-full" />
            </UFormField>
          </div>
        </div>
      </div>

      <!-- Fixed Mobile Bottom Save Bar (< 1024px) -->
      <div
        class="fixed inset-x-0 bottom-16 z-30 border-t border-default bg-default/95 px-4 py-3 shadow-lg backdrop-blur-md lg:hidden"
      >
        <div class="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="text-[11px] font-semibold text-muted">Status</div>
            <div class="truncate text-sm font-extrabold text-highlighted capitalize">
              {{ form.status }}
            </div>
          </div>

          <UButton
            type="submit"
            size="lg"
            color="secondary"
            variant="solid"
            icon="i-mdi-content-save-outline"
            label="Save Changes"
            class="min-h-12 rounded-full px-7 font-extrabold shadow-xs"
            :loading="saving"
            :disabled="saving"
          />
        </div>
      </div>
    </UForm>
  </div>
</template>
