<script setup lang="ts">
definePageMeta({
  middleware: ['auth', 'reset-page-title'],
  layout: 'account'
})

const route = useRoute()
const { pageTitle, setPageTitle } = usePageTitle()
const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const savedJobsStore = useUserSavedJobs()
const { savedJobIds, savedJobsCount } = storeToRefs(savedJobsStore)
const { toggleSavedJob } = savedJobsStore

const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)
const tab = ref<'applied' | 'saved'>(route.query.tab === 'saved' ? 'saved' : 'applied')

watch(
  () => route.query.tab,
  val => {
    if (val === 'saved' || val === 'applied') {
      tab.value = val
    }
  }
)

const {
  data: applications,
  status,
  refresh
} = await useAsyncData(
  () => `my-job-applications-${uid.value ?? 'guest'}`,
  async () => {
    if (!uid.value) {
      return []
    }
    const { data, error } = await supabase
      .from('job_applications')
      .select(`
        *,
        job_listings ( id, title, slug, city, state, job_type, work_mode, status, company_name, company_logo_url )
      `)
      .eq('applicant_id', uid.value)
      .order('created_at', { ascending: false })

    if (error) {
      return []
    }
    return data ?? []
  },
  { default: () => [], watch: [uid] }
)

const {
  data: savedJobs,
  status: savedStatus,
  refresh: refreshSaved
} = await useAsyncData(
  () => `my-saved-jobs-${savedJobIds.value.join(',') || 'empty'}`,
  async () => {
    if (savedJobIds.value.length === 0) {
      return []
    }
    const { data, error } = await supabase
      .from('job_listings')
      .select('*')
      .in('id', savedJobIds.value)
      .order('created_at', { ascending: false })

    if (error) {
      return []
    }
    return data ?? []
  },
  { default: () => [], watch: [savedJobIds] }
)

function getStatusBadge(st: string) {
  return (
    APPLICATION_STATUSES.find(s => s.value === st) ?? {
      label: st,
      color: 'neutral' as const
    }
  )
}

function formatAppliedDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(new Date(iso))
}

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'My Jobs & Applications',
    caption: 'Track your submitted applications and bookmarked job openings'
  })
})
</script>
<template>
  <div class="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
    <!-- Top Tabs & Quick Actions -->
    <div
      class="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-default bg-default p-4 shadow-2xs"
    >
      <div class="flex flex-wrap gap-2">
        <UButton
          size="md"
          :color="tab === 'applied' ? 'secondary' : 'neutral'"
          :variant="tab === 'applied' ? 'solid' : 'outline'"
          icon="i-mdi-file-document-check-outline"
          :label="`Applied (${applications.length})`"
          class="min-h-10 rounded-full px-4 font-bold"
          @click="tab = 'applied'"
        />
        <UButton
          size="md"
          :color="tab === 'saved' ? 'secondary' : 'neutral'"
          :variant="tab === 'saved' ? 'solid' : 'outline'"
          icon="i-mdi-bookmark-outline"
          :label="`Saved Jobs (${savedJobsCount})`"
          class="min-h-10 rounded-full px-4 font-bold"
          @click="tab = 'saved'"
        />
      </div>

      <div class="flex items-center gap-2">
        <UButton
          round
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          aria-label="Refresh jobs"
          class="min-h-10 min-w-10 justify-center"
          :loading="status === 'pending' || savedStatus === 'pending'"
          @click="tab === 'applied' ? refresh() : refreshSaved()"
        />
        <UButton
          size="md"
          color="secondary"
          variant="solid"
          icon="i-mdi-briefcase-search-outline"
          label="Browse Jobs"
          to="/jobs"
          class="min-h-10 rounded-full px-5 font-extrabold"
        />
      </div>
    </div>

    <!-- TAB 1: SUBMITTED APPLICATIONS -->
    <template v-if="tab === 'applied'">
      <div v-if="status === 'pending'" class="space-y-3">
        <USkeleton v-for="n in 3" :key="n" class="h-24 rounded-3xl" />
      </div>

      <div
        v-else-if="applications.length === 0"
        class="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-2xs"
      >
        <span class="grid size-14 place-items-center rounded-2xl bg-secondary/10 text-secondary">
          <UIcon name="i-mdi-briefcase-outline" class="size-8" />
        </span>
        <h3 class="text-base font-extrabold text-highlighted">No job applications yet</h3>
        <p class="max-w-xs text-xs text-muted">
          Explore open positions across Trove and apply in minutes.
        </p>
        <UButton
          to="/jobs"
          size="lg"
          color="secondary"
          label="Explore Jobs"
          class="mt-2 min-h-11 rounded-full px-6 font-extrabold"
        />
      </div>

      <div v-else class="space-y-3.5">
        <article
          v-for="app in applications"
          :key="app.id"
          class="flex flex-col justify-between gap-3.5 rounded-3xl border border-default bg-default p-4 shadow-2xs transition hover:border-secondary/40 sm:flex-row sm:items-center sm:p-5"
        >
          <div class="flex min-w-0 items-center gap-3.5">
            <UAvatar
              :src="
                (app.job_listings as { company_logo_url?: string } | null)?.company_logo_url ||
                undefined
              "
              :alt="
                (app.job_listings as { company_name?: string } | null)?.company_name || 'Employer'
              "
              size="xl"
              class="shrink-0 rounded-2xl"
            />
            <div class="min-w-0 space-y-0.5">
              <NuxtLink
                :to="`/jobs/${(app.job_listings as { slug?: string } | null)?.slug}`"
                class="block truncate text-base font-extrabold text-highlighted transition hover:text-secondary"
              >
                {{ (app.job_listings as { title?: string } | null)?.title || 'Job Role' }}
              </NuxtLink>
              <div class="text-xs text-muted">
                <strong class="font-semibold text-default">
                  {{ (app.job_listings as { company_name?: string } | null)?.company_name }}
                </strong>
                • Applied {{ formatAppliedDate(app.created_at) }}
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 self-start sm:self-center">
            <UBadge
              :color="
                getJobListingStatusBadge((app.job_listings as { status?: string } | null)?.status)
                  .color
              "
              variant="subtle"
              size="xs"
              :label="
                getJobListingStatusBadge((app.job_listings as { status?: string } | null)?.status)
                  .label
              "
              class="rounded-full font-bold"
            />
            <UBadge
              :color="getStatusBadge(app.status).color"
              variant="solid"
              size="sm"
              class="rounded-full font-extrabold uppercase"
            >
              {{ getStatusBadge(app.status).label }}
            </UBadge>
          </div>
        </article>
      </div>
    </template>

    <!-- TAB 2: SAVED / BOOKMARKED JOBS -->
    <template v-else>
      <div v-if="savedStatus === 'pending'" class="space-y-3">
        <USkeleton v-for="n in 3" :key="n" class="h-24 rounded-3xl" />
      </div>

      <div
        v-else-if="savedJobs.length === 0"
        class="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-2xs"
      >
        <span class="grid size-14 place-items-center rounded-2xl bg-secondary/10 text-secondary">
          <UIcon name="i-mdi-bookmark-outline" class="size-8" />
        </span>
        <h3 class="text-base font-extrabold text-highlighted">No saved jobs yet</h3>
        <p class="max-w-xs text-xs text-muted">
          Bookmark interesting job openings while browsing so you can apply later.
        </p>
        <UButton
          to="/jobs"
          size="lg"
          color="secondary"
          label="Browse Jobs"
          class="mt-2 min-h-11 rounded-full px-6 font-extrabold"
        />
      </div>

      <div v-else class="space-y-3.5">
        <article
          v-for="job in savedJobs"
          :key="job.id"
          class="flex flex-col justify-between gap-3.5 rounded-3xl border border-default bg-default p-4 shadow-2xs transition hover:border-secondary/40 sm:flex-row sm:items-center sm:p-5"
        >
          <div class="flex min-w-0 items-center gap-3.5">
            <UAvatar
              :src="job.company_logo_url || undefined"
              :alt="job.company_name || 'Employer'"
              size="xl"
              class="shrink-0 rounded-2xl"
            />
            <div class="min-w-0 space-y-0.5">
              <NuxtLink
                :to="`/jobs/${job.slug}`"
                class="block truncate text-base font-extrabold text-highlighted transition hover:text-secondary"
              >
                {{ job.title }}
              </NuxtLink>
              <div class="text-xs text-muted">
                <strong class="font-semibold text-default">{{ job.company_name }}</strong>
                <template v-if="job.city || job.state">
                  • {{ [job.city, job.state].filter(Boolean).join(', ') }}
                </template>
                • <span class="font-extrabold text-success">{{ formatJobSalary(job) }}</span>
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 self-start sm:self-center">
            <UBadge
              :color="getJobListingStatusBadge(job.status).color"
              variant="subtle"
              size="xs"
              :label="getJobListingStatusBadge(job.status).label"
              class="rounded-full font-bold"
            />
            <UButton
              size="md"
              color="secondary"
              variant="solid"
              label="View & Apply"
              :to="`/jobs/${job.slug}`"
              class="min-h-10 rounded-full px-4 font-extrabold"
            />
            <UButton
              round
              size="md"
              color="error"
              variant="ghost"
              icon="i-mdi-bookmark-remove-outline"
              aria-label="Remove saved job"
              class="min-h-10 min-w-10 justify-center"
              @click="toggleSavedJob(job.id, job.title)"
            />
          </div>
        </article>
      </div>
    </template>
  </div>
</template>
