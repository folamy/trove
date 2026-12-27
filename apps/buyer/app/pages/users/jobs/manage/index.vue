<script setup lang="ts">
type ApplicationStatus = (typeof APPLICATION_STATUSES)[number]['value']

definePageMeta({
  middleware: ['auth', 'reset-page-title'],
  layout: 'account'
})

const { pay, closeModal } = useFlutterwave()
const { profile, userEmail } = storeToRefs(useUserStore())
const formatPrice = (price: number) => usePriceFormatter(price)

const boostingJobId = ref<string | null>(null)
const { pageTitle, setPageTitle } = usePageTitle()
const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const { confirm } = useConfirmDialog()

const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)
const tab = ref<'applicants' | 'listings'>('applicants')
const selectedJobFilter = ref('all')
const statusFilter = ref('all')
const downloadingCvId = ref<string | null>(null)
const updatingAppId = ref<string | null>(null)
const updatingJobId = ref<string | null>(null)

const expandedCoverIds = reactive<Record<string, boolean>>({})

const editingNoteId = ref<string | null>(null)
const noteDrafts = reactive<Record<string, string>>({})
const savingNoteId = ref<string | null>(null)

const {
  data: employerData,
  status,
  refresh
} = await useAsyncData(
  () => `employer-hub-${uid.value ?? 'guest'}`,
  async () => {
    if (!uid.value) {
      return { listings: [], applications: [] }
    }

    const [listingsRes, appsRes] = await Promise.all([
      supabase
        .from('job_listings')
        .select('*')
        .eq('employer_id', uid.value)
        .order('created_at', { ascending: false }),
      supabase
        .from('job_applications')
        .select('*, job_listings(id, title, slug)')
        .eq('employer_id', uid.value)
        .order('created_at', { ascending: false })
    ])

    return {
      listings: listingsRes.data ?? [],
      applications: appsRes.data ?? []
    }
  },
  {
    default: () => ({ listings: [], applications: [] }),
    watch: [uid]
  }
)

const { data: jobPricing } = await useAsyncData(
  'employer-hub-job-pricing',
  async () => {
    const { data } = await supabase
      .from('platform_settings')
      .select('free_active_jobs_limit, featured_job_boost_fee_ngn')
      .eq('id', 1)
      .maybeSingle()

    return {
      freeLimit: Number(data?.free_active_jobs_limit ?? 1),
      boostFee: Number(data?.featured_job_boost_fee_ngn ?? 4000)
    }
  },
  {
    default: () => ({ freeLimit: 1, boostFee: 4000 })
  }
)

function isCurrentlyFeatured(job: {
  is_featured?: boolean | null
  featured_until?: string | null
}) {
  return Boolean(
    job.is_featured && job.featured_until && new Date(job.featured_until).getTime() > Date.now()
  )
}

const jobFilterOptions = computed(() => [
  { label: 'All Job Postings', value: 'all' },
  ...employerData.value.listings.map(j => ({ label: j.title, value: j.id }))
])

const filteredApplications = computed(() =>
  employerData.value.applications.filter(app => {
    const matchesJob = selectedJobFilter.value === 'all' || app.job_id === selectedJobFilter.value
    const matchesStatus = statusFilter.value === 'all' || app.status === statusFilter.value
    return matchesJob && matchesStatus
  })
)

const kpis = computed(() => ({
  openJobs: employerData.value.listings.filter(j => j.status === 'open').length,
  totalApplicants: employerData.value.applications.length,
  newApplicants: employerData.value.applications.filter(a => a.status === 'applied').length,
  interviews: employerData.value.applications.filter(a => a.status === 'interview').length
}))

async function handleBoostJob(job: { id: string; title: string; company_name?: string | null }) {
  if (!uid.value) {
    return
  }

  const email = profile.value?.email || userEmail.value
  if (!email) {
    notify({ message: 'Missing account email for payment receipt', type: 'negative' })
    return
  }

  boostingJobId.value = job.id
  const txRef = `BOOST-${job.id.slice(0, 8)}-${Date.now()}`

  try {
    await pay({
      tx_ref: txRef,
      amount: jobPricing.value.boostFee,
      currency: 'NGN',
      customerEmail: email,
      customerPhone: profile.value?.phone_number || '',
      customerName: job.company_name || profile.value?.full_name || 'Trove Employer',
      meta: {
        purpose: 'job_boost',
        job_id: job.id,
        employer_id: uid.value,
        title: 'Featured Job Boost (14 Days)',
        description: `Boost "${job.title}" to top of /jobs`
      },
      onSuccess: async response => {
        try {
          await $fetch('/api/jobs/verify-payment', {
            method: 'POST',
            body: {
              action: 'boost',
              jobId: job.id,
              transactionId: String(response.transaction_id),
              txRef
            }
          })

          closeModal()
          notify({
            message: `"${job.title}" is now Featured at the top of search for 14 days!`,
            type: 'positive'
          })
          await refresh()
        } catch (error) {
          notify({
            message: error instanceof Error ? error.message : 'Could not verify boost payment',
            type: 'negative'
          })
        } finally {
          boostingJobId.value = null
        }
      },
      onClose: () => {
        boostingJobId.value = null
      }
    })
  } catch (error) {
    boostingJobId.value = null
    notify({
      message: error instanceof Error ? error.message : 'Could not launch payment',
      type: 'negative'
    })
  }
}

async function handleDownloadCv(app: (typeof employerData.value.applications)[number]) {
  if (!app.cv_url) {
    notify({ message: 'Applicant applied via Quick-Apply without attaching a CV', type: 'info' })
    return
  }
  downloadingCvId.value = app.id
  try {
    const { data, error } = await supabase.storage
      .from('job-cvs')
      .createSignedUrl(app.cv_url, 60 * 10)

    if (error || !data?.signedUrl) {
      throw error ?? new Error('Could not generate CV link')
    }

    window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to open candidate CV'
    notify({ message: msg, type: 'negative' })
  } finally {
    downloadingCvId.value = null
  }
}

function toggleCoverExpand(appId: string) {
  expandedCoverIds[appId] = !expandedCoverIds[appId]
}

async function copyCoverNote(text: string) {
  await navigator.clipboard.writeText(text)
  notify({ message: 'Cover note copied to clipboard', type: 'info' })
}

async function handleApplicationStatusChange(appId: string, nextStatus: string) {
  updatingAppId.value = appId
  try {
    const { error } = await supabase
      .from('job_applications')
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq('id', appId)

    if (error) {
      throw error
    }

    notify({ message: `Candidate moved to ${nextStatus}`, type: 'positive' })
    await refresh()
  } catch (error) {
    if (error instanceof Error) {
      notify({ message: error.message, type: 'negative' })
    } else if (isDbError(error)) {
      notify({ message: error.message, type: 'negative' })
    } else {
      notify({ message: 'Failed to update status', type: 'negative' })
    }
  } finally {
    updatingAppId.value = null
  }
}

async function handleJobStatusChange(jobId: string, nextStatus: 'open' | 'paused' | 'closed') {
  if (nextStatus === 'open' && kpis.value.openJobs >= jobPricing.value.freeLimit) {
    notify({
      message: `You already have ${kpis.value.openJobs} active open job(s). Close an active job first or post a new listing.`,
      type: 'warning'
    })
    return
  }

  updatingJobId.value = jobId
  try {
    const { error } = await supabase
      .from('job_listings')
      .update({
        status: nextStatus,
        published: nextStatus === 'open',
        updated_at: new Date().toISOString()
      })
      .eq('id', jobId)

    if (error) {
      throw error
    }
    notify({ message: `Job listing marked as ${nextStatus}`, type: 'positive' })
    await refresh()
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to update job status'
    notify({ message: msg, type: 'negative' })
  } finally {
    updatingJobId.value = null
  }
}

function openNoteEditor(app: (typeof employerData.value.applications)[number]) {
  noteDrafts[app.id] = app.employer_notes ?? ''
  editingNoteId.value = app.id
}

async function handleSaveNote(appId: string) {
  savingNoteId.value = appId
  try {
    const trimmed = (noteDrafts[appId] ?? '').trim()
    const { error } = await supabase
      .from('job_applications')
      .update({
        employer_notes: trimmed || null,
        updated_at: new Date().toISOString()
      })
      .eq('id', appId)

    if (error) {
      throw error
    }

    notify({ message: 'Private note saved', type: 'positive' })
    editingNoteId.value = null
    await refresh()
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not save note'
    notify({ message: msg, type: 'negative' })
  } finally {
    savingNoteId.value = null
  }
}

async function handleDeleteJob(jobId: string, title: string) {
  const ok = await confirm({
    title: 'Delete Job Listing',
    message: `Are you sure you want to delete "${title}" and all its applications?`,
    confirmLabel: 'Delete',
    confirmColor: 'error'
  })
  if (!ok) {
    return
  }

  const { error } = await supabase.from('job_listings').delete().eq('id', jobId)
  if (error) {
    notify({ message: error.message, type: 'negative' })
    return
  }
  notify({ message: 'Job listing deleted', type: 'info' })
  await refresh()
}

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'Employer Hiring Hub',
    caption: 'Post job openings, review candidate CVs, and manage your hiring pipeline'
  })
})
</script>
<template>
  <div class="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
    <!-- 4 Interactive Hiring KPI Cards -->
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-2xs transition hover:border-secondary/50"
        @click="tab = 'listings'"
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Open Roles</span>
          <UIcon name="i-mdi-briefcase-outline" class="size-4 text-secondary" />
        </div>
        <div class="mt-1 text-2xl font-extrabold text-secondary">{{ kpis.openJobs }}</div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-2xs transition hover:border-primary/50"
        @click="
          () => {
            tab = 'applicants'
            statusFilter = 'all'
          }
        "
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Total Applicants</span>
          <UIcon name="i-mdi-account-group-outline" class="size-4 text-primary" />
        </div>
        <div class="mt-1 text-2xl font-extrabold text-highlighted">{{ kpis.totalApplicants }}</div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-2xs transition hover:border-info/50"
        @click="
          () => {
            tab = 'applicants'
            statusFilter = 'applied'
          }
        "
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>New (Unreviewed)</span>
          <UIcon name="i-mdi-account-clock-outline" class="size-4 text-info" />
        </div>
        <div class="mt-1 text-2xl font-extrabold text-info">{{ kpis.newApplicants }}</div>
      </button>

      <button
        type="button"
        class="rounded-3xl border border-default bg-default p-4 text-left shadow-2xs transition hover:border-warning/50"
        @click="
          () => {
            tab = 'applicants'
            statusFilter = 'interview'
          }
        "
      >
        <div class="flex items-center justify-between text-xs font-semibold text-muted">
          <span>Interviews</span>
          <UIcon name="i-mdi-calendar-account-outline" class="size-4 text-warning" />
        </div>
        <div class="mt-1 text-2xl font-extrabold text-warning">{{ kpis.interviews }}</div>
      </button>
    </div>

    <!-- Header Tabs & Post Job CTA -->
    <div
      class="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-default bg-default p-4 shadow-2xs"
    >
      <div class="flex flex-wrap gap-2">
        <UButton
          size="md"
          :color="tab === 'applicants' ? 'secondary' : 'neutral'"
          :variant="tab === 'applicants' ? 'solid' : 'outline'"
          icon="i-mdi-account-multiple-outline"
          :label="`Applicants (${employerData.applications.length})`"
          class="min-h-10 rounded-full px-4 font-bold"
          @click="tab = 'applicants'"
        />
        <UButton
          size="md"
          :color="tab === 'listings' ? 'secondary' : 'neutral'"
          :variant="tab === 'listings' ? 'solid' : 'outline'"
          icon="i-mdi-briefcase-outline"
          :label="`My Job Postings (${employerData.listings.length})`"
          class="min-h-10 rounded-full px-4 font-bold"
          @click="tab = 'listings'"
        />
      </div>

      <div class="flex items-center gap-2">
        <UButton
          round
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          aria-label="Refresh hub"
          class="min-h-10 min-w-10 justify-center"
          :loading="status === 'pending'"
          @click="refresh()"
        />
        <UButton
          to="/users/jobs/manage/post"
          size="md"
          color="secondary"
          variant="solid"
          icon="i-mdi-plus"
          label="Post a Job"
          class="min-h-10 rounded-full px-5 font-extrabold"
        />
      </div>
    </div>
    <!-- TAB 1: APPLICANTS PIPELINE -->
    <template v-if="tab === 'applicants'">
      <div
        class="grid grid-cols-1 gap-3 rounded-3xl border border-default bg-default p-4 shadow-2xs sm:grid-cols-12"
      >
        <div class="sm:col-span-6">
          <USelect
            v-model="selectedJobFilter"
            size="lg"
            :items="jobFilterOptions"
            value-key="value"
            class="w-full"
          />
        </div>
        <div class="sm:col-span-6">
          <USelect
            v-model="statusFilter"
            size="lg"
            :items="[{ label: 'All Stages', value: 'all' }, ...APPLICATION_STATUSES]"
            value-key="value"
            class="w-full"
          />
        </div>
      </div>

      <div
        v-if="filteredApplications.length === 0"
        class="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-2xs"
      >
        <span class="grid size-14 place-items-center rounded-2xl bg-secondary/10 text-secondary">
          <UIcon name="i-mdi-account-search-outline" class="size-8" />
        </span>
        <h3 class="text-base font-extrabold text-highlighted">No candidate applications yet</h3>
        <p class="max-w-xs text-xs text-muted">
          Applications submitted to your open job postings will appear here.
        </p>
      </div>

      <div v-else class="space-y-3.5">
        <article
          v-for="app in filteredApplications"
          :key="app.id"
          class="space-y-3.5 rounded-3xl border border-default bg-default p-4 shadow-2xs sm:p-5"
        >
          <div class="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-base font-extrabold text-highlighted">{{ app.full_name }}</span>
                <UBadge color="secondary" variant="subtle" size="xs" class="rounded-full font-bold">
                  {{ (app.job_listings as { title?: string } | null)?.title || 'Role' }}
                </UBadge>
              </div>

              <div class="flex flex-wrap items-center gap-3 text-xs text-muted">
                <span>{{ app.email }}</span>
                <span v-if="app.phone">• {{ app.phone }}</span>
                <span>• Applied {{ new Date(app.created_at).toLocaleDateString('en-GB') }}</span>
              </div>

              <div
                v-if="(app.years_experience ?? 0) > 0 || app.trade_skills"
                class="mt-1.5 flex flex-wrap items-center gap-2 text-xs"
              >
                <UBadge
                  v-if="(app.years_experience ?? 0) > 0"
                  color="info"
                  variant="soft"
                  size="xs"
                  icon="i-mdi-briefcase-clock-outline"
                  :label="`${app.years_experience} yr${app.years_experience === 1 ? '' : 's'} experience`"
                  class="rounded-full font-bold"
                />
                <span v-if="app.trade_skills" class="text-default">
                  <strong>Skills:</strong> {{ app.trade_skills }}
                </span>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <UButton
                v-if="app.cv_url"
                size="md"
                color="secondary"
                variant="outline"
                icon="i-mdi-file-download-outline"
                label="View CV"
                class="min-h-10 rounded-full px-4 font-bold"
                :loading="downloadingCvId === app.id"
                @click="handleDownloadCv(app)"
              />
              <UBadge
                v-else
                color="neutral"
                variant="subtle"
                size="sm"
                icon="i-mdi-lightning-bolt"
                label="Quick-Apply (No CV)"
                class="rounded-full font-bold"
              />

              <USelect
                :model-value="app.status as ApplicationStatus"
                :items="[...APPLICATION_STATUSES]"
                value-key="value"
                size="md"
                class="w-42"
                :disabled="updatingAppId === app.id"
                @update:model-value="val => handleApplicationStatusChange(app.id, String(val))"
              />
            </div>
          </div>
          <!-- Cover Letter -->
          <div
            v-if="app.cover_note"
            class="space-y-2 rounded-2xl border border-default bg-elevated/35 p-3.5 sm:p-4"
          >
            <div class="flex items-center justify-between gap-2">
              <div
                class="flex items-center gap-1.5 text-[11px] font-extrabold tracking-wider text-muted uppercase"
              >
                <UIcon name="i-mdi-text-box-outline" class="size-4 text-secondary" />
                <span>Cover Letter / Note</span>
              </div>

              <UButton
                size="xs"
                color="neutral"
                variant="ghost"
                icon="i-mdi-content-copy"
                label="Copy"
                class="min-h-8 rounded-full"
                @click="copyCoverNote(app.cover_note)"
              />
            </div>

            <div
              class="whitespace-pre-line text-sm leading-relaxed text-default"
              :class="{ 'line-clamp-3': !expandedCoverIds[app.id] && app.cover_note.length > 260 }"
            >
              {{ app.cover_note.trim() }}
            </div>

            <UButton
              v-if="app.cover_note.length > 260"
              size="xs"
              color="secondary"
              variant="link"
              :label="expandedCoverIds[app.id] ? 'Show less' : 'Read full cover letter'"
              :trailing-icon="expandedCoverIds[app.id] ? 'i-mdi-chevron-up' : 'i-mdi-chevron-down'"
              class="px-0 font-bold"
              @click="toggleCoverExpand(app.id)"
            />
          </div>

          <!-- Private Employer Notes -->
          <div class="rounded-2xl border border-dashed border-default bg-elevated/30 p-3.5 sm:p-4">
            <div class="flex items-center justify-between gap-2">
              <div
                class="flex items-center gap-1.5 text-[11px] font-extrabold tracking-wider text-muted uppercase"
              >
                <UIcon name="i-mdi-lock-outline" class="size-4 text-warning" />
                <span>Private Employer Notes</span>
              </div>

              <UButton
                v-if="editingNoteId !== app.id"
                size="xs"
                color="neutral"
                variant="ghost"
                :icon="app.employer_notes ? 'i-mdi-pencil-outline' : 'i-mdi-plus'"
                :label="app.employer_notes ? 'Edit Note' : 'Add Note'"
                class="min-h-8 rounded-full"
                @click="openNoteEditor(app)"
              />
            </div>

            <!-- Inline Note Editor -->
            <div v-if="editingNoteId === app.id" class="mt-2.5 space-y-2.5">
              <UTextarea
                v-model="noteDrafts[app.id]"
                :rows="3"
                placeholder="Jot down interview feedback, availability, or expected salary (only visible to you)..."
                class="w-full"
              />

              <div class="flex justify-end gap-2">
                <UButton
                  size="sm"
                  color="neutral"
                  variant="ghost"
                  label="Cancel"
                  class="min-h-9 rounded-full"
                  :disabled="savingNoteId === app.id"
                  @click="editingNoteId = null"
                />
                <UButton
                  size="sm"
                  color="secondary"
                  variant="solid"
                  icon="i-mdi-check"
                  label="Save Note"
                  class="min-h-9 rounded-full px-4 font-bold"
                  :loading="savingNoteId === app.id"
                  @click="handleSaveNote(app.id)"
                />
              </div>
            </div>

            <!-- Saved Note Display -->
            <p
              v-else-if="app.employer_notes"
              class="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-default"
            >
              {{ app.employer_notes }}
            </p>

            <p v-else class="mt-1 text-xs text-muted">No private notes added yet.</p>
          </div>
        </article>
      </div>
    </template>
    <!-- TAB 2: MY JOB POSTINGS -->
    <template v-else>
      <div
        v-if="employerData.listings.length === 0"
        class="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-2xs"
      >
        <span class="grid size-14 place-items-center rounded-2xl bg-secondary/10 text-secondary">
          <UIcon name="i-mdi-briefcase-plus-outline" class="size-8" />
        </span>
        <h3 class="text-base font-extrabold text-highlighted">No job postings yet</h3>
        <UButton
          to="/users/jobs/manage/post"
          size="lg"
          color="secondary"
          label="Post Your First Job"
          class="mt-1 min-h-11 rounded-full px-6 font-extrabold"
        />
      </div>

      <div v-else class="space-y-3.5">
        <article
          v-for="job in employerData.listings"
          :key="job.id"
          class="flex flex-col justify-between gap-3.5 rounded-3xl border border-default bg-default p-4 shadow-2xs sm:flex-row sm:items-center sm:p-5"
        >
          <div class="space-y-1.5">
            <div class="flex flex-wrap items-center gap-2">
              <NuxtLink
                :to="`/jobs/${job.slug}`"
                class="text-base font-extrabold text-highlighted transition hover:text-secondary"
              >
                {{ job.title }}
              </NuxtLink>
              <UBadge
                :color="getJobListingStatusBadge(job.status).color"
                variant="subtle"
                size="xs"
                :icon="getJobListingStatusBadge(job.status).icon"
                :label="getJobListingStatusBadge(job.status).label"
                class="rounded-full font-bold"
              />
              <UBadge
                :color="getJobTrackBadge(job.job_track).color"
                variant="subtle"
                size="xs"
                :label="getJobTrackBadge(job.job_track).shortLabel"
                class="rounded-full font-bold"
              />
              <UBadge
                color="neutral"
                variant="soft"
                size="xs"
                icon="i-mdi-account-group-outline"
                :label="`${job.filled_count ?? 0} / ${job.openings_count ?? 1}`"
                class="rounded-full font-bold"
              />
              <UBadge
                v-if="isCurrentlyFeatured(job)"
                color="warning"
                variant="subtle"
                size="xs"
                icon="i-mdi-star-circle"
                class="rounded-full font-bold"
              >
                Featured until {{ new Date(job.featured_until!).toLocaleDateString('en-GB') }}
              </UBadge>
            </div>
            <div class="text-xs text-muted">
              <strong class="font-semibold text-default">{{ job.company_name }}</strong> •
              {{ [job.city, job.state].filter(Boolean).join(', ') }} •
              <span class="font-bold text-success">{{ formatJobSalary(job) }}</span>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 sm:justify-end">
            <UButton
              v-if="job.status === 'open'"
              size="md"
              color="warning"
              variant="outline"
              label="Pause"
              class="min-h-10 rounded-full px-4 font-bold"
              :loading="updatingJobId === job.id"
              @click="handleJobStatusChange(job.id, 'paused')"
            />
            <UButton
              v-else-if="job.status === 'paused'"
              size="md"
              color="success"
              variant="outline"
              label="Reopen"
              class="min-h-10 rounded-full px-4 font-bold"
              :loading="updatingJobId === job.id"
              @click="handleJobStatusChange(job.id, 'open')"
            />
            <UButton
              v-if="job.status !== 'closed'"
              size="md"
              color="neutral"
              variant="outline"
              label="Close Role"
              class="min-h-10 rounded-full px-4 font-bold"
              :loading="updatingJobId === job.id"
              @click="handleJobStatusChange(job.id, 'closed')"
            />
            <UButton
              size="md"
              color="secondary"
              variant="outline"
              icon="i-mdi-pencil-outline"
              label="Edit"
              :to="`/users/jobs/manage/${job.id}`"
              class="min-h-10 rounded-full px-4 font-bold"
            />
            <UButton
              v-if="job.status === 'open' && !isCurrentlyFeatured(job)"
              size="md"
              color="warning"
              variant="soft"
              icon="i-mdi-rocket-launch-outline"
              :label="`Boost (${formatPrice(jobPricing.boostFee)})`"
              class="min-h-10 rounded-full px-4 font-extrabold"
              :loading="boostingJobId === job.id"
              @click="handleBoostJob(job)"
            />
            <UButton
              round
              size="md"
              color="error"
              variant="ghost"
              icon="i-mdi-delete-outline"
              aria-label="Delete job"
              class="min-h-10 min-w-10 justify-center"
              @click="handleDeleteJob(job.id, job.title)"
            />
          </div>
        </article>
      </div>
    </template>
  </div>
</template>
