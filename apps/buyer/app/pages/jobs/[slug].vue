<script setup lang="ts">
const route = useRoute()
const slug = computed(() => String(route.params.slug ?? ''))
const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const userStore = useUserStore()
const { profile, userEmail } = storeToRefs(userStore)
const { fetchProfile } = userStore

const { isJobSaved, toggleSavedJob } = useUserSavedJobs()
const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)

definePageMeta({
  middleware: ['reset-page-title']
})

const { data: job, status } = await useAsyncData(
  () => `job-detail-${slug.value}`,
  async () => {
    const { data, error } = await supabase
      .from('job_listings')
      .select('*')
      .eq('slug', slug.value)
      .maybeSingle()

    if (error) {
      return null
    }
    return data
  },
  { watch: [slug] }
)

const { data: existingApplication, refresh: refreshApplication } = await useAsyncData(
  () => `job-app-check-${job.value?.id ?? 'none'}-${uid.value ?? 'guest'}`,
  async () => {
    if (!job.value?.id || !uid.value) {
      return null
    }
    const { data } = await supabase
      .from('job_applications')
      .select('*')
      .eq('job_id', job.value.id)
      .eq('applicant_id', uid.value)
      .maybeSingle()

    return data
  },
  { watch: [() => job.value?.id, uid] }
)

const isCvRequired = computed(() => job.value?.require_cv !== false)
const isBlueCollar = computed(() => job.value?.job_track === 'blue_collar')

const applyModalOpen = ref(false)
const submitting = ref(false)
const cvInputRef = ref<HTMLInputElement | null>(null)
const selectedCvFile = ref<File | null>(null)
const useSavedCv = ref(true)
const saveAsDefaultCv = ref(true)

const savedDefaultCv = computed(
  () => (profile.value as { default_cv_url?: string | null } | null)?.default_cv_url ?? null
)

const applyForm = reactive({
  fullName: '',
  email: '',
  phone: '',
  coverNote: '',
  yearsExperience: 1,
  tradeSkills: ''
})

watch(
  [profile, userEmail],
  ([p, mail]) => {
    if (!applyForm.fullName && p?.full_name) {
      applyForm.fullName = p.full_name
    }
    if (!applyForm.email && (p?.email || mail)) {
      applyForm.email = p?.email || mail
    }
    if (!applyForm.phone && p?.phone_number) {
      applyForm.phone = p.phone_number
    }
  },
  { immediate: true }
)

async function openApplyModal() {
  if (!uid.value) {
    notify({
      message: 'Please sign in to apply for this job',
      type: 'warning'
    })
    await navigateTo(`/users?redirect=/jobs/${slug.value}`)
    return
  }
  useSavedCv.value = Boolean(savedDefaultCv.value)
  applyModalOpen.value = true
}

function handleCvSelect(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) {
    return
  }
  const allowed = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
  if (!allowed.includes(file.type)) {
    notify({ message: 'Please upload a PDF, DOC, or DOCX file', type: 'negative' })
    return
  }
  if (file.size > 5 * 1024 * 1024) {
    notify({ message: 'CV file must be smaller than 5 MB', type: 'negative' })
    return
  }
  selectedCvFile.value = file
  useSavedCv.value = false
}

async function handleSubmitApplication() {
  if (!job.value || !uid.value) {
    return
  }
  if (!applyForm.fullName.trim() || !applyForm.email.trim()) {
    notify({ message: 'Full name and email are required', type: 'warning' })
    return
  }
  if ((isBlueCollar.value || !isCvRequired.value) && !applyForm.phone.trim()) {
    notify({
      message: 'Phone / WhatsApp number is required for quick-apply roles',
      type: 'warning'
    })
    return
  }

  submitting.value = true
  try {
    let finalCvPath = useSavedCv.value && savedDefaultCv.value ? savedDefaultCv.value : ''

    if (!finalCvPath && selectedCvFile.value) {
      const ext = selectedCvFile.value.name.split('.').pop() || 'pdf'
      const storagePath = `${uid.value}/${Date.now()}-${slug.value}.${ext}`

      const { error: uploadErr } = await supabase.storage
        .from('job-cvs')
        .upload(storagePath, selectedCvFile.value, { upsert: true })

      if (uploadErr) {
        throw uploadErr
      }
      finalCvPath = storagePath
    }

    if (isCvRequired.value && !finalCvPath) {
      notify({ message: 'Please upload your CV (PDF or DOCX)', type: 'warning' })
      submitting.value = false
      return
    }

    const profilePayload: Database['public']['Tables']['profiles']['Insert'] = {
      id: uid.value,
      full_name: applyForm.fullName.trim(),
      email: applyForm.email.trim(),
      phone_number: applyForm.phone.trim() || null,
      ...(saveAsDefaultCv.value && finalCvPath ? { default_cv_url: finalCvPath } : {})
    }

    const { error: profileErr } = await supabase
      .from('profiles')
      .upsert(profilePayload, { onConflict: 'id' })

    if (profileErr) {
      throw profileErr
    }

    await fetchProfile()

    const { error } = await supabase.from('job_applications').insert({
      job_id: job.value.id,
      employer_id: job.value.employer_id,
      applicant_id: uid.value,
      full_name: applyForm.fullName.trim(),
      email: applyForm.email.trim(),
      phone: applyForm.phone.trim() || null,
      cv_url: finalCvPath || null,
      // oxlint-disable-next-line unicorn/max-nested-calls
      years_experience: Math.max(0, Math.floor(Number(applyForm.yearsExperience) || 0)),
      trade_skills: applyForm.tradeSkills.trim() || null,
      cover_note: applyForm.coverNote.trim() || null
    })

    if (error) {
      throw error
    }

    notify({
      message: 'Application submitted! The employer will contact you shortly.',
      type: 'positive'
    })
    applyModalOpen.value = false
    selectedCvFile.value = null
    applyForm.coverNote = ''
    applyForm.tradeSkills = ''
    await refreshApplication()
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to submit application'
    notify({ message: msg, type: 'negative' })
  } finally {
    submitting.value = false
  }
}

const jobShareTitle = computed(() =>
  job.value
    ? `${job.value.title} at ${job.value.company_name} (${formatJobSalary(job.value)}) | Trove Jobs`
    : 'Job Opening | Trove Jobs'
)

const config = useRuntimeConfig()
const buyerBaseUrl = computed(() => String(config.public.buyerUrl || '').replace(/\/$/, ''))

const jobShareImage = computed(() =>
  job.value?.company_logo_url && /^https?:\/\//i.test(job.value.company_logo_url)
    ? job.value.company_logo_url
    : `${buyerBaseUrl.value}/icons/favicon-512.png`
)

async function handleShareJob() {
  if (!import.meta.client || !job.value) {
    return
  }
  const shareUrl = `${buyerBaseUrl.value || globalThis.window.location.origin}/jobs/${job.value.slug}`
  if (navigator.share) {
    try {
      await navigator.share({
        title: jobShareTitle.value,
        text: job.value.description?.slice(0, 140) || 'Check out this role on Trove Jobs',
        url: shareUrl
      })
      return
    } catch {
      // Fallback to clipboard
    }
  }
  await navigator.clipboard.writeText(shareUrl)
  notify({ message: 'Job link copied to clipboard', type: 'positive' })
}

useSeoMeta({
  title: () => jobShareTitle.value,
  ogTitle: () => jobShareTitle.value,
  description: () =>
    job.value?.description?.slice(0, 160) || 'Apply for verified roles on Trove Jobs.',
  ogDescription: () =>
    job.value?.description?.slice(0, 160) || 'Apply for verified roles on Trove Jobs.',
  ogImage: () => jobShareImage.value,
  twitterCard: 'summary_large_image',
  twitterTitle: () => jobShareTitle.value,
  twitterImage: () => jobShareImage.value
})
</script>
<template>
  <div class="mx-auto max-w-6xl space-y-5 p-4 pb-24 sm:p-6 lg:pb-8">
    <!-- Top Breadcrumb & Share Bar -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <UButton
        to="/jobs"
        size="md"
        color="neutral"
        variant="outline"
        icon="i-mdi-arrow-left"
        label="Back to Jobs"
        class="min-h-10 rounded-full px-4 font-bold"
      />

      <UButton
        v-if="job"
        size="md"
        color="neutral"
        variant="ghost"
        icon="i-mdi-share-variant-outline"
        label="Share Role"
        class="min-h-10 rounded-full px-4 font-bold"
        @click="handleShareJob"
      />
    </div>

    <div v-if="status === 'pending'" class="space-y-4">
      <USkeleton class="h-48 rounded-3xl" />
      <USkeleton class="h-80 rounded-3xl" />
    </div>

    <div
      v-else-if="!job"
      class="flex flex-col items-center justify-center gap-3 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-xs"
    >
      <span class="grid size-14 place-items-center rounded-2xl bg-secondary/10 text-secondary">
        <UIcon name="i-mdi-briefcase-remove-outline" class="size-8" />
      </span>
      <h2 class="text-lg font-extrabold text-highlighted">Job listing not found</h2>
      <p class="max-w-sm text-xs text-muted">This position may have been filled or closed.</p>
      <UButton
        to="/jobs"
        size="lg"
        color="secondary"
        label="Browse Open Jobs"
        class="mt-2 min-h-11 rounded-full px-6 font-extrabold"
      />
    </div>

    <div v-else class="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <!-- Left: Role Description & Requirements (8 cols) -->
      <div class="space-y-4 lg:col-span-8">
        <div class="space-y-5 rounded-3xl border border-default bg-default p-5 shadow-2xs sm:p-7">
          <div class="flex flex-wrap items-center gap-2">
            <UBadge
              :color="getJobListingStatusBadge(job.status).color"
              variant="subtle"
              size="sm"
              :icon="getJobListingStatusBadge(job.status).icon"
              :label="getJobListingStatusBadge(job.status).label"
              class="rounded-full font-bold"
            />
            <UBadge
              :color="getJobTrackBadge(job.job_track).color"
              variant="subtle"
              size="sm"
              :icon="getJobTrackBadge(job.job_track).icon"
              :label="getJobTrackBadge(job.job_track).label"
              class="rounded-full font-bold"
            />
            <UBadge color="primary" variant="subtle" size="sm" class="rounded-full font-bold">
              {{ getJobTypeLabel(job.job_type) }}
            </UBadge>
            <UBadge color="accent" variant="subtle" size="sm" class="rounded-full font-bold">
              {{ getWorkModeLabel(job.work_mode) }}
            </UBadge>
            <UBadge color="neutral" variant="outline" size="sm" class="rounded-full font-semibold">
              {{ getAnyJobCategoryLabel(job.category) }}
            </UBadge>
            <UBadge
              color="neutral"
              variant="soft"
              size="sm"
              icon="i-mdi-account-group-outline"
              :label="formatJobOpenings(job)"
              class="rounded-full font-bold"
            />
            <UBadge
              v-if="!isCvRequired"
              color="success"
              variant="soft"
              size="sm"
              icon="i-mdi-lightning-bolt"
              label="No CV Required"
              class="rounded-full font-bold"
            />
          </div>

          <div class="space-y-1.5">
            <h1 class="text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl">
              {{ job.title }}
            </h1>
            <p class="flex items-center gap-1.5 text-sm font-semibold text-muted">
              <UIcon name="i-mdi-map-marker-outline" class="size-4.5 shrink-0 text-secondary" />
              <span>{{
                [job.city, job.state].filter(Boolean).join(', ') || 'Verified Location'
              }}</span>
            </p>
          </div>

          <div
            class="inline-flex items-center gap-2 rounded-2xl border border-success/30 bg-success/10 px-4 py-2 text-base font-extrabold text-success sm:text-lg"
          >
            <UIcon name="i-mdi-cash-multiple" class="size-5" />
            <span>{{ formatJobSalary(job) }}</span>
          </div>

          <USeparator />

          <div class="space-y-2.5">
            <h2 class="text-base font-extrabold text-highlighted">Role Description</h2>
            <p class="whitespace-pre-line text-sm leading-relaxed text-default">
              {{ job.description }}
            </p>
          </div>

          <div
            v-if="Array.isArray(job.requirements) && job.requirements.length > 0"
            class="space-y-2.5 pt-2"
          >
            <h2 class="text-base font-extrabold text-highlighted">Requirements & Qualifications</h2>
            <ul class="space-y-2 text-sm text-default">
              <li
                v-for="(req, idx) in job.requirements"
                :key="idx"
                class="flex items-start gap-2.5"
              >
                <UIcon name="i-mdi-check-circle" class="mt-0.5 size-4.5 shrink-0 text-secondary" />
                <span>{{ req }}</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <!-- Right: Apply Card & Employer Profile (4 cols) -->
      <div class="space-y-4 lg:sticky lg:top-20 lg:col-span-4">
        <div class="space-y-3 rounded-3xl border border-default bg-default p-5 shadow-md">
          <!-- Owner View -->
          <template v-if="uid && job.employer_id === uid">
            <UAlert
              color="info"
              variant="subtle"
              icon="i-mdi-briefcase-account-outline"
              title="Your Job Posting"
              description="You posted this opening. Manage incoming applications from your Employer Hub."
            />

            <UButton
              block
              size="lg"
              to="/users/jobs/manage"
              color="secondary"
              variant="solid"
              icon="i-mdi-account-group-outline"
              label="Manage Applicants"
              class="min-h-11 rounded-full font-extrabold"
            />
          </template>

          <!-- Candidate View -->
          <template v-else>
            <UAlert
              v-if="existingApplication"
              color="success"
              variant="subtle"
              icon="i-mdi-check-circle"
              title="Application Submitted"
              :description="`Status: ${existingApplication.status.toUpperCase()}`"
            />

            <UAlert
              v-else-if="job.status !== 'open'"
              :color="getJobListingStatusBadge(job.status).color"
              variant="subtle"
              :icon="getJobListingStatusBadge(job.status).icon"
              :title="getJobListingStatusBadge(job.status).label"
              :description="
                job.status === 'closed'
                  ? 'This role is no longer accepting applications.'
                  : 'The employer has temporarily paused applications for this role.'
              "
            />

            <template v-else>
              <UButton
                block
                size="xl"
                color="secondary"
                variant="solid"
                :icon="isCvRequired ? 'i-mdi-send' : 'i-mdi-lightning-bolt'"
                :label="isCvRequired ? 'Apply Now on Trove' : 'Quick Apply (No CV Needed)'"
                class="min-h-12 rounded-full font-extrabold shadow-sm"
                @click="openApplyModal"
              />

              <UButton
                block
                size="lg"
                :color="isJobSaved(job.id) ? 'primary' : 'neutral'"
                :variant="isJobSaved(job.id) ? 'soft' : 'outline'"
                :icon="isJobSaved(job.id) ? 'i-mdi-bookmark' : 'i-mdi-bookmark-outline'"
                :label="isJobSaved(job.id) ? 'Saved for Later' : 'Save Job for Later'"
                class="min-h-11 rounded-full font-bold"
                @click="toggleSavedJob(job.id, job.title)"
              />

              <UButton
                v-if="job.application_whatsapp"
                block
                size="lg"
                color="success"
                variant="outline"
                icon="i-mdi-whatsapp"
                label="Apply via WhatsApp"
                :href="`https://wa.me{job.application_whatsapp.replace(/\D/g, '')}`"
                target="_blank"
                rel="noopener noreferrer"
                class="min-h-11 rounded-full font-bold"
              />

              <UButton
                v-if="job.application_email"
                block
                size="lg"
                color="neutral"
                variant="outline"
                icon="i-mdi-email-outline"
                label="Apply via Email"
                :href="`mailto:${job.application_email}?subject=${encodeURIComponent(`Application: ${job.title}`)}`"
                class="min-h-11 rounded-full font-bold"
              />
            </template>
          </template>
        </div>

        <!-- Employer Card -->
        <div
          v-if="job.employer_id"
          class="space-y-3 rounded-3xl border border-default bg-default p-5 shadow-2xs"
        >
          <p class="text-[11px] font-extrabold tracking-wider text-muted uppercase">
            About Employer
          </p>

          <NuxtLink
            :to="{ path: '/jobs', query: { q: job.company_name } }"
            class="group flex items-center gap-3.5 hover:opacity-90"
          >
            <UAvatar
              :src="job.company_logo_url || undefined"
              :alt="job.company_name || 'Employer'"
              size="xl"
              class="shrink-0 rounded-2xl"
            />
            <div class="min-w-0 flex-1">
              <div
                class="truncate text-sm font-extrabold text-highlighted group-hover:text-secondary"
              >
                {{ job.company_name }}
              </div>
              <div class="text-xs text-muted">
                {{ [job.city, job.state].filter(Boolean).join(', ') || 'Verified Employer' }}
              </div>
            </div>
            <UIcon
              name="i-mdi-chevron-right"
              class="size-5 shrink-0 text-muted group-hover:text-secondary"
            />
          </NuxtLink>
        </div>
      </div>
    </div>

    <!-- Fixed Mobile Bottom Apply Bar (< 1024px) -->
    <div
      v-if="
        job && !(uid && job.employer_id === uid) && !existingApplication && job.status === 'open'
      "
      class="fixed inset-x-0 bottom-17 z-30 flex items-center gap-2.5 border-t border-default bg-default/95 px-4 py-3 backdrop-blur-md md:bottom-0 lg:hidden"
    >
      <UButton
        size="lg"
        :color="isJobSaved(job.id) ? 'primary' : 'neutral'"
        :variant="isJobSaved(job.id) ? 'soft' : 'outline'"
        :icon="isJobSaved(job.id) ? 'i-mdi-bookmark' : 'i-mdi-bookmark-outline'"
        aria-label="Save job"
        class="min-h-12 min-w-12 justify-center rounded-2xl"
        @click="toggleSavedJob(job.id, job.title)"
      />
      <UButton
        size="lg"
        color="secondary"
        variant="solid"
        :icon="isCvRequired ? 'i-mdi-send' : 'i-mdi-lightning-bolt'"
        :label="isCvRequired ? 'Apply Now' : 'Quick Apply'"
        class="min-h-12 flex-1 justify-center rounded-2xl font-extrabold shadow-sm"
        @click="openApplyModal"
      />
    </div>

    <!-- Apply Modal -->
    <UModal v-model:open="applyModalOpen" :title="`Apply for ${job?.title ?? ''}`">
      <template #body>
        <form class="space-y-4" @submit.prevent="handleSubmitApplication">
          <UFormField label="Full Name *">
            <UInput v-model="applyForm.fullName" size="lg" class="w-full" />
          </UFormField>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <UFormField label="Email Address *">
              <UInput v-model="applyForm.email" size="lg" type="email" class="w-full" />
            </UFormField>

            <UFormField
              :label="isBlueCollar || !isCvRequired ? 'Phone / WhatsApp *' : 'Phone Number'"
            >
              <UInput
                v-model="applyForm.phone"
                size="lg"
                type="tel"
                placeholder="+234..."
                class="w-full"
              />
            </UFormField>
          </div>

          <!-- Trade Experience & Skills (Shown for Blue-Collar / Quick-Apply roles) -->
          <div
            v-if="isBlueCollar || !isCvRequired"
            class="grid grid-cols-1 gap-3 rounded-2xl border border-secondary/25 bg-secondary/5 p-3.5 sm:grid-cols-3"
          >
            <UFormField label="Years of Experience *">
              <UInput
                v-model.number="applyForm.yearsExperience"
                size="lg"
                type="number"
                min="0"
                max="50"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Your Trade / Practical Skills" class="sm:col-span-2">
              <UInput
                v-model="applyForm.tradeSkills"
                size="lg"
                placeholder="e.g., Valid driver license, AC repairs, delivery rider..."
                class="w-full"
              />
            </UFormField>
          </div>

          <!-- CV Selection / Upload -->
          <div class="space-y-2.5 rounded-2xl border border-default bg-muted/20 p-4">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-extrabold text-highlighted">
                {{
                  isCvRequired
                    ? 'Upload Resume / CV (PDF or DOCX, max 5MB) *'
                    : 'Upload Resume / CV (Optional — PDF or DOCX, max 5MB)'
                }}
              </span>
              <input
                ref="cvInputRef"
                type="file"
                accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                class="hidden"
                @change="handleCvSelect"
              />
              <UButton
                size="md"
                color="secondary"
                variant="outline"
                icon="i-mdi-upload"
                :label="isCvRequired ? 'Upload CV' : 'Attach CV'"
                class="min-h-10 shrink-0 rounded-full px-4 font-bold"
                @click="cvInputRef?.click()"
              />
            </div>

            <div
              v-if="savedDefaultCv && !selectedCvFile"
              class="flex items-center justify-between pt-1"
            >
              <UCheckbox v-model="useSavedCv" label="Use my saved profile CV" />
            </div>

            <div v-if="selectedCvFile" class="space-y-2 pt-1">
              <div class="flex items-center gap-2 text-xs font-bold text-success">
                <UIcon name="i-mdi-file-check-outline" class="size-4" />
                <span class="truncate">{{ selectedCvFile.name }}</span>
              </div>
              <UCheckbox
                v-model="saveAsDefaultCv"
                label="Save as my default CV for future applications"
              />
            </div>
          </div>

          <UFormField label="Cover Note (Optional)">
            <UTextarea
              v-model="applyForm.coverNote"
              :rows="3"
              placeholder="Briefly highlight your relevant experience..."
              class="w-full"
            />
          </UFormField>

          <div class="grid grid-cols-2 gap-2.5 pt-1 sm:flex sm:justify-end">
            <UButton
              size="lg"
              color="neutral"
              variant="outline"
              label="Cancel"
              class="min-h-11 justify-center rounded-2xl px-5 font-bold"
              @click="applyModalOpen = false"
            />
            <UButton
              type="submit"
              size="lg"
              color="secondary"
              variant="solid"
              label="Submit Application"
              class="min-h-11 justify-center rounded-2xl px-6 font-extrabold"
              :loading="submitting"
            />
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
