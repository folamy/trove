<script setup lang="ts">
definePageMeta({
  middleware: 'auth',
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
  <div class="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
    <!-- Top Tabs & Actions -->
    <div
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-default bg-default p-4"
    >
      <div class="flex gap-2">
        <UButton
          size="sm"
          :color="tab === 'applied' ? 'primary' : 'neutral'"
          :variant="tab === 'applied' ? 'solid' : 'ghost'"
          :label="`Applied (${applications.length})`"
          class="rounded-full"
          @click="tab = 'applied'"
        />
        <UButton
          size="sm"
          :color="tab === 'saved' ? 'primary' : 'neutral'"
          :variant="tab === 'saved' ? 'solid' : 'ghost'"
          :label="`Saved Jobs (${savedJobsCount})`"
          class="rounded-full"
          @click="tab = 'saved'"
        />
      </div>

      <div class="flex items-center gap-2">
        <UButton
          round
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          :loading="status === 'pending' || savedStatus === 'pending'"
          @click="tab === 'applied' ? refresh() : refreshSaved()"
        />
        <UButton
          size="sm"
          color="primary"
          variant="solid"
          label="Browse Jobs"
          to="/jobs"
          class="rounded-full"
        />
      </div>
    </div>

    <!-- TAB 1: SUBMITTED APPLICATIONS -->
    <template v-if="tab === 'applied'">
      <div v-if="status === 'pending'" class="space-y-3">
        <USkeleton v-for="n in 3" :key="n" class="h-24 rounded-2xl" />
      </div>

      <div
        v-else-if="applications.length === 0"
        class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-default bg-default px-4 py-16 text-center"
      >
        <UIcon name="i-mdi-briefcase-outline" class="size-12 text-dimmed" />
        <h3 class="text-base font-bold text-highlighted">No job applications yet</h3>
        <p class="text-xs text-muted">Explore open positions and apply in minutes.</p>
        <UButton to="/jobs" color="primary" label="Explore Jobs" class="mt-2 rounded-full" />
      </div>

      <div v-else class="space-y-3">
        <article
          v-for="app in applications"
          :key="app.id"
          class="flex flex-col justify-between gap-3 rounded-2xl border border-default bg-default p-4 sm:flex-row sm:items-center"
        >
          <div class="flex min-w-0 items-center gap-3">
            <UAvatar
              :src="
                (app.job_listings as { company_logo_url?: string } | null)?.company_logo_url ||
                undefined
              "
              :alt="
                (app.job_listings as { company_name?: string } | null)?.company_name || 'Employer'
              "
              size="lg"
              class="shrink-0 rounded-xl"
            />
            <div class="min-w-0">
              <NuxtLink
                :to="`/jobs/${(app.job_listings as { slug?: string } | null)?.slug}`"
                class="block truncate text-base font-bold text-highlighted hover:text-primary"
              >
                {{ (app.job_listings as { title?: string } | null)?.title || 'Job Role' }}
              </NuxtLink>
              <div class="text-xs text-muted">
                {{ (app.job_listings as { company_name?: string } | null)?.company_name }} • Applied
                {{ new Date(app.created_at).toLocaleDateString('en-NG') }}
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
            />
            <UBadge :color="getStatusBadge(app.status).color" variant="solid" class="uppercase">
              {{ getStatusBadge(app.status).label }}
            </UBadge>
          </div>
        </article>
      </div>
    </template>

    <!-- TAB 2: SAVED / BOOKMARKED JOBS -->
    <template v-else>
      <div v-if="savedStatus === 'pending'" class="space-y-3">
        <USkeleton v-for="n in 3" :key="n" class="h-24 rounded-2xl" />
      </div>

      <div
        v-else-if="savedJobs.length === 0"
        class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-default bg-default px-4 py-16 text-center"
      >
        <UIcon name="i-mdi-bookmark-outline" class="size-12 text-dimmed" />
        <h3 class="text-base font-bold text-highlighted">No saved jobs yet</h3>
        <p class="text-xs text-muted">
          Bookmark interesting job openings while browsing so you can apply later.
        </p>
        <UButton to="/jobs" color="primary" label="Browse Jobs" class="mt-2 rounded-full" />
      </div>

      <div v-else class="space-y-3">
        <article
          v-for="job in savedJobs"
          :key="job.id"
          class="flex flex-col justify-between gap-3 rounded-2xl border border-default bg-default p-4 sm:flex-row sm:items-center"
        >
          <div class="flex min-w-0 items-center gap-3">
            <UAvatar
              :src="job.company_logo_url || undefined"
              :alt="job.company_name || 'Employer'"
              size="lg"
              class="shrink-0 rounded-xl"
            />
            <div class="min-w-0">
              <NuxtLink
                :to="`/jobs/${job.slug}`"
                class="block truncate text-base font-bold text-highlighted hover:text-primary"
              >
                {{ job.title }}
              </NuxtLink>
              <div class="text-xs text-muted">
                {{ job.company_name }} • {{ [job.city, job.state].filter(Boolean).join(', ') }} •
                <span class="font-semibold text-success">{{ formatJobSalary(job) }}</span>
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2 self-start sm:self-center">
            <UBadge
              :color="getJobListingStatusBadge(job.status).color"
              variant="subtle"
              size="xs"
              :label="getJobListingStatusBadge(job.status).label"
            />
            <UButton
              size="xs"
              color="primary"
              variant="solid"
              label="View & Apply"
              :to="`/jobs/${job.slug}`"
              class="rounded-full"
            />
            <UButton
              round
              size="xs"
              color="error"
              variant="ghost"
              icon="i-mdi-bookmark-remove-outline"
              aria-label="Remove saved job"
              @click="toggleSavedJob(job.id, job.title)"
            />
          </div>
        </article>
      </div>
    </template>
  </div>
</template>
