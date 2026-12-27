<script setup lang="ts">
type JobCategory =
  | (typeof JOB_CATEGORIES)[number]['value']
  | (typeof BLUE_COLLAR_CATEGORIES)[number]['value']

type JobType = (typeof JOB_TYPES)[number]['value']
type WorkMode = (typeof WORK_MODES)[number]['value']

definePageMeta({
  middleware: ['auth', 'reset-page-title'],
  layout: 'account'
})

const { pay, closeModal } = useFlutterwave()
const formatPrice = (price: number) => usePriceFormatter(price)
const { pageTitle, setPageTitle } = usePageTitle()
const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const { profile, userEmail } = storeToRefs(useUserStore())
const { data: states, status: statesStatus } = await useGetNgState()

const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)
const saving = ref(false)
const logoInputRef = ref<HTMLInputElement | null>(null)

const { data: jobPricing, refresh: refreshPricing } = await useAsyncData(
  () => `job-post-pricing-${uid.value ?? 'anon'}`,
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
      freeLimit: Math.max(0, Number(settingsRes.data?.free_active_jobs_limit ?? 1)),
      extraJobFee: Number(settingsRes.data?.extra_job_post_fee_ngn) || 2500,
      featuredBoostFee: Number(settingsRes.data?.featured_job_boost_fee_ngn) || 4000,
      openCount: countRes.count ?? 0
    }
  },
  {
    getCachedData: () => undefined,
    default: () => ({
      freeLimit: 1,
      extraJobFee: 2500,
      featuredBoostFee: 4000,
      openCount: 0
    }),
    watch: [uid]
  }
)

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
  published: true,
  pendingLogoFile: null as File | null,
  is_featured: false
})

const logoPreview = computed(() =>
  form.pendingLogoFile ? URL.createObjectURL(form.pendingLogoFile) : ''
)

const activeCategoryOptions = computed<{ label: string; value: JobCategory }[]>(() =>
  form.job_track === 'blue_collar' ? [...BLUE_COLLAR_CATEGORIES] : [...JOB_CATEGORIES]
)

const requiresExtraSlotFee = computed(
  () => jobPricing.value.openCount >= jobPricing.value.freeLimit
)
const extraSlotCharge = computed(() =>
  requiresExtraSlotFee.value ? jobPricing.value.extraJobFee : 0
)
const featuredCharge = computed(() => (form.is_featured ? jobPricing.value.featuredBoostFee : 0))
const totalPostCost = computed(() => extraSlotCharge.value + featuredCharge.value)

watch(
  () => form.job_track,
  nextTrack => {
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
  [profile, userEmail],
  ([p, mail]) => {
    if (!form.application_email && (p?.email || mail)) {
      form.application_email = p?.email || mail
    }
    if (!form.application_whatsapp && p?.phone_number) {
      form.application_whatsapp = p.phone_number
    }
    if (p?.state && form.state === 'Lagos') {
      form.state = String(p.state)
    }
    if (!form.city && p?.city) {
      form.city = p.city
    }
  },
  { immediate: true }
)

const stateItems = computed(() => (states.value ?? []).map((s: { state: string }) => s.state))

const salaryPeriods = [
  { label: 'Per Month', value: 'month' },
  { label: 'Per Week', value: 'week' },
  { label: 'Per Day', value: 'day' },
  { label: 'Per Hour', value: 'hour' },
  { label: 'Per Year', value: 'year' }
]

const LOGO_VALIDATOR: ValidatorConfig = {
  minDimensions: { width: 150, height: 150 },
  maxDimensions: { width: 6000, height: 6000 },
  maxFileSize: 5 * 1024 * 1024,
  acceptedTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
  maxFilesCount: 1,
  existFilesLength: 0
}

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

async function handleSubmit() {
  if (!uid.value) {
    return
  }

  saving.value = true
  try {
    let companyLogoUrl: string | null = null

    if (form.pendingLogoFile) {
      const path = `${uid.value}/${Date.now()}.jpg`
      const { error: uploadErr } = await supabase.storage
        .from('company-logos')
        .upload(path, form.pendingLogoFile, { upsert: true })

      if (uploadErr) {
        throw uploadErr
      }
      const { data: pub } = supabase.storage.from('company-logos').getPublicUrl(path)
      companyLogoUrl = pub.publicUrl
    }

    const slug = `${slugify(form.title)}-${Date.now().toString(36)}`
    const requirements = form.requirementsText
      .split('\n')
      .map(line => line.replace(/^[-•*]\s*/, '').trim())
      .filter(Boolean)

    const jobPayload: Database['public']['Tables']['job_listings']['Insert'] = {
      employer_id: uid.value,
      company_name: form.company_name.trim(),
      company_logo_url: companyLogoUrl,
      title: form.title.trim(),
      slug,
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
      openings_count: Math.max(1, Math.floor(Number(form.openings_count) || 1)),
      published: form.published,
      status: 'open'
    }

    // 1. FREE QUOTA PATH
    if (totalPostCost.value <= 0) {
      const { error } = await supabase.from('job_listings').insert(jobPayload)
      if (error) {
        throw error
      }

      notify({ message: 'Job listing published!', type: 'positive' })
      await navigateTo('/users/jobs/manage', { replace: true })
      return
    }

    // 2. PAID SLOT / FEATURED BOOST PATH
    const email = profile.value?.email || userEmail.value
    if (!email) {
      throw new Error('Missing account email for payment receipt')
    }

    const txRef = `JOB-${uid.value.slice(0, 8)}-${Date.now()}`

    await pay({
      tx_ref: txRef,
      amount: totalPostCost.value,
      currency: 'NGN',
      customerEmail: email,
      customerPhone: profile.value?.phone_number || form.application_whatsapp || '',
      customerName: form.company_name.trim() || profile.value?.full_name || 'Trove Employer',
      meta: {
        purpose: 'job_listing',
        employer_id: uid.value,
        title: form.is_featured ? 'Featured Job Listing (14 Days)' : 'Extra Job Listing Slot',
        description: `${form.title.trim()} — ${form.company_name.trim()}`
      },
      onSuccess: async response => {
        try {
          await $fetch('/api/jobs/verify-payment', {
            method: 'POST',
            body: {
              action: 'publish',
              transactionId: String(response.transaction_id),
              txRef,
              isFeatured: form.is_featured,
              jobPayload
            }
          })

          closeModal()
          notify({
            message: form.is_featured
              ? 'Payment confirmed! Your Featured job opening is now LIVE.'
              : 'Payment confirmed! Your job opening is now LIVE.',
            type: 'positive'
          })
          await navigateTo('/users/jobs/manage', { replace: true })
        } catch (error) {
          notify({
            message: error instanceof Error ? error.message : 'Could not verify job payment',
            type: 'negative'
          })
        } finally {
          saving.value = false
        }
      },
      onClose: () => {
        saving.value = false
      }
    })
  } catch (error) {
    saving.value = false
    const msg = error instanceof Error ? error.message : 'Could not publish job listing'
    notify({ message: msg, type: 'negative' })
  }
}

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'Post a Job',
    caption: 'Reach corporate professionals and skilled tradespeople across Nigeria'
  })
})

onMounted(() => {
  refreshPricing()
})
</script>

<template>
  <div class="mx-auto max-w-5xl p-4 pb-24 sm:p-6 lg:pb-6">
    <UForm :schema="jobPostingSchema" :state="form" class="space-y-5" @submit="handleSubmit">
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

        <UButton
          type="submit"
          size="lg"
          color="secondary"
          variant="solid"
          icon="i-mdi-rocket-launch-outline"
          :label="
            totalPostCost > 0
              ? `Pay ${formatPrice(totalPostCost)} & Publish`
              : 'Publish Job Opening'
          "
          class="min-h-11 rounded-full px-6 font-extrabold shadow-xs"
          :loading="saving"
          :disabled="saving"
        />
      </div>

      <div class="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <!-- Left Column (8 cols): Company, Role & Description -->
        <div class="space-y-5 lg:col-span-8">
          <div class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-2xs sm:p-6">
            <h2 class="text-base font-extrabold text-highlighted">Company or Organization</h2>

            <div class="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div class="flex items-center gap-3">
                <img
                  :src="logoPreview || '/icons/logo-light1.png'"
                  alt="Company logo"
                  class="size-16 shrink-0 rounded-2xl border border-default bg-white object-contain p-1"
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
                    :label="form.pendingLogoFile ? 'Change Logo' : 'Upload Logo (Optional)'"
                    class="min-h-9 rounded-full px-4 font-bold"
                    @click="logoInputRef?.click()"
                  />
                  <p class="mt-1 text-[11px] text-muted">Square PNG or JPG recommended</p>
                </div>
              </div>

              <UFormField label="Company / Business Name *" name="company_name" class="flex-1">
                <UInput
                  v-model="form.company_name"
                  size="lg"
                  placeholder="e.g., Praia Logistics Ltd or Personal Household"
                  class="w-full"
                />
              </UFormField>
            </div>
          </div>
          <div class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-2xs sm:p-6">
            <h2 class="text-base font-extrabold text-highlighted">Role Details</h2>

            <div class="space-y-2">
              <label class="block text-xs font-extrabold text-highlighted">Hiring Track *</label>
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
            </div>

            <div
              class="flex items-center justify-between gap-3 rounded-2xl border border-default bg-elevated/35 px-4 py-3.5"
            >
              <div>
                <div class="text-xs font-extrabold text-highlighted">
                  Require PDF / DOCX Resume (CV)
                </div>
                <p class="text-[11px] text-muted">
                  {{
                    form.require_cv
                      ? 'Applicants must attach a CV file to submit'
                      : 'Quick-Apply enabled: applicants can apply with phone, experience & trade skills (CV optional)'
                  }}
                </p>
              </div>
              <USwitch v-model="form.require_cv" color="secondary" />
            </div>

            <UFormField label="Job Title *" name="title">
              <UInput
                v-model="form.title"
                size="lg"
                :placeholder="
                  form.job_track === 'blue_collar'
                    ? 'e.g., Dispatch Rider, AC Technician, Executive Driver, Chef'
                    : 'e.g., Store Sales Supervisor, Accountant, Frontend Developer'
                "
                class="w-full"
              />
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
              <UFormField label="Department / Trade *" name="category">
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
              <UTextarea
                v-model="form.description"
                :rows="10"
                placeholder="Describe day-to-day responsibilities, working hours, and site/team environment..."
                class="w-full"
              />
            </UFormField>

            <UFormField
              label="Key Requirements (One per line)"
              name="requirementsText"
              hint="Each new line becomes a bullet point on the job page"
            >
              <UTextarea
                v-model="form.requirementsText"
                :rows="4"
                placeholder="Minimum 2 years hands-on experience&#10;Valid driver's license / trade certificate&#10;Lives within Praia city center"
                class="w-full"
              />
            </UFormField>
          </div>
        </div>
        <!-- Right Column (4 cols): Location, Compensation & Direct Contact -->
        <div class="space-y-5 lg:col-span-4">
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
              <UInput
                v-model="form.city"
                size="lg"
                placeholder="e.g., Praia, Mindelo, Sal"
                class="w-full"
              />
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
                    placeholder="45000"
                    class="w-full"
                  />
                </UFormField>
                <UFormField label="Max Salary" name="salary_max">
                  <UInput
                    v-model.number="form.salary_max"
                    size="lg"
                    type="number"
                    min="0"
                    placeholder="75000"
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
            <h2 class="text-base font-extrabold text-highlighted"
              >Direct Apply Channels (Optional)</h2
            >
            <p class="text-xs text-muted">
              In addition to Trove applications, candidates can reach you via:
            </p>
            <ClientOnly>
              <UFormField label="WhatsApp Number" name="application_whatsapp">
                <UInput
                  v-model="form.application_whatsapp"
                  size="lg"
                  type="tel"
                  placeholder="+238..."
                  class="w-full"
                />
              </UFormField>

              <UFormField label="Application Email" name="application_email">
                <UInput
                  v-model="form.application_email"
                  size="lg"
                  type="email"
                  placeholder="hr@company.com"
                  class="w-full"
                />
              </UFormField>
            </ClientOnly>
          </div>
          <!-- Listing Tier & Featured Boost Card -->
          <div class="space-y-4 rounded-3xl border border-default bg-default p-5 shadow-2xs">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-base font-extrabold text-highlighted">Listing Visibility</h2>
              <UBadge
                :color="requiresExtraSlotFee ? 'warning' : 'success'"
                variant="subtle"
                size="xs"
                class="rounded-full font-bold"
              >
                {{
                  requiresExtraSlotFee
                    ? `Extra Slot (${formatPrice(jobPricing.extraJobFee)})`
                    : `${jobPricing.openCount}/${jobPricing.freeLimit} Free Slot`
                }}
              </UBadge>
            </div>

            <div
              class="flex items-start justify-between gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4"
            >
              <div class="space-y-0.5">
                <div class="flex items-center gap-1.5 text-xs font-extrabold text-highlighted">
                  <UIcon name="i-mdi-star-circle" class="size-4 text-warning" />
                  <span>Feature at Top of Search (14 Days)</span>
                </div>
                <p class="text-[11px] text-muted">
                  Pinned above standard jobs with a Featured badge (+{{
                    formatPrice(jobPricing.featuredBoostFee)
                  }})
                </p>
              </div>
              <USwitch v-model="form.is_featured" color="warning" />
            </div>

            <div class="space-y-2 rounded-2xl border border-default bg-elevated/35 p-3.5 text-xs">
              <div class="flex justify-between text-muted">
                <span>Standard Job Slot</span>
                <span class="font-bold text-highlighted">
                  {{ extraSlotCharge > 0 ? formatPrice(extraSlotCharge) : 'Free' }}
                </span>
              </div>
              <div v-if="form.is_featured" class="flex justify-between text-muted">
                <span>14-Day Featured Boost</span>
                <span class="font-bold text-highlighted">
                  {{ formatPrice(featuredCharge) }}
                </span>
              </div>
              <USeparator />
              <div class="flex justify-between text-sm font-extrabold text-highlighted">
                <span>Total Due</span>
                <span :class="totalPostCost > 0 ? 'text-primary' : 'text-success'">
                  {{ totalPostCost > 0 ? formatPrice(totalPostCost) : 'Free' }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Fixed Mobile Bottom Save Bar (< 1024px) -->
      <div
        class="fixed inset-x-0 bottom-16 z-30 border-t border-default bg-default/95 px-4 py-3 shadow-lg backdrop-blur-md lg:hidden"
      >
        <div class="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div>
            <div class="text-[11px] font-semibold text-muted">Listing Fee</div>
            <div
              class="text-base font-extrabold"
              :class="totalPostCost > 0 ? 'text-primary' : 'text-success'"
            >
              {{ totalPostCost > 0 ? formatPrice(totalPostCost) : 'Free' }}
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
