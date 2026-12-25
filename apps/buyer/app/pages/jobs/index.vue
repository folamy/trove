<script setup lang="ts">
const route = useRoute()
const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const { data: states } = await useGetNgState()

const search = ref(typeof route.query.q === 'string' ? route.query.q : '')
const debouncedSearch = ref(search.value.trim())
const selectedCategory = ref('all')
const selectedJobType = ref('all')
const selectedWorkMode = ref('all')
const selectedState = ref<string | undefined>(undefined)
const page = ref(1)
const pageSize = 12

let searchTimer: ReturnType<typeof setTimeout> | null = null

const savedJobsStore = useUserSavedJobs()
const { savedJobsCount } = storeToRefs(savedJobsStore)
const { isJobSaved, toggleSavedJob } = savedJobsStore

watch(search, val => {
  if (searchTimer) {
    clearTimeout(searchTimer)
  }
  searchTimer = setTimeout(() => {
    debouncedSearch.value = val.trim()
    page.value = 1
  }, 350)
})

watch([selectedCategory, selectedJobType, selectedWorkMode, selectedState], () => {
  page.value = 1
})

const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)

const { data: appliedJobIds } = await useAsyncData<string[]>(
  () => `buyer-applied-jobs-${uid.value ?? 'guest'}`,
  async () => {
    if (!uid.value) {
      return []
    }
    const { data } = await supabase
      .from('job_applications')
      .select('job_id')
      .eq('applicant_id', uid.value)

    return (data ?? []).map((row: { job_id: string }) => row.job_id)
  },
  { default: () => [], watch: [uid] }
)

const stateItems = computed(() => (states.value ?? []).map((s: { state: string }) => s.state))

const selectedTrack = ref<'all' | JobTrack>(
  route.query.track === 'blue_collar' || route.query.track === 'corporate'
    ? route.query.track
    : 'all'
)

const {
  data: jobsData,
  status,
  refresh
} = await useAsyncData(
  () =>
    `public-jobs-${page.value}-${selectedCategory.value}-${selectedJobType.value}-${selectedWorkMode.value}-${selectedState.value ?? 'all'}-${debouncedSearch.value}-${selectedTrack.value}`,
  async () => {
    const from = (page.value - 1) * pageSize
    const to = from + pageSize - 1

    let query = supabase.from('job_listings').select('*', { count: 'exact' }).eq('published', true)
    // .eq('status', 'open')

    if (selectedCategory.value !== 'all') {
      query = query.eq('category', selectedCategory.value)
    }
    if (selectedJobType.value !== 'all') {
      query = query.eq('job_type', selectedJobType.value)
    }
    if (selectedWorkMode.value !== 'all') {
      query = query.eq('work_mode', selectedWorkMode.value)
    }
    if (selectedState.value) {
      query = query.eq('state', selectedState.value)
    }
    if (debouncedSearch.value) {
      query = query.or(
        `title.ilike.%${debouncedSearch.value}%,company_name.ilike.%${debouncedSearch.value}%,description.ilike.%${debouncedSearch.value}%,city.ilike.%${debouncedSearch.value}%`
      )
    }
    if (selectedTrack.value !== 'all') {
      query = query.eq('job_track', selectedTrack.value)
    }
    const { data, count, error } = await query
      .order('is_featured', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) {
      console.error('Error fetching jobs:', error.message)
      return { jobs: [], totalCount: 0 }
    }

    const sortedJobs = [...(data ?? [])].sort((a, b) => {
      const aFeatured = isActivelyFeatured(a) ? 1 : 0
      const bFeatured = isActivelyFeatured(b) ? 1 : 0
      if (aFeatured !== bFeatured) {
        return bFeatured - aFeatured
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })

    return {
      jobs: sortedJobs,
      totalCount: count ?? 0
    }
  },
  {
    default: () => ({ jobs: [], totalCount: 0 }),
    watch: [
      page,
      selectedCategory,
      selectedJobType,
      selectedWorkMode,
      selectedState,
      debouncedSearch,
      selectedTrack
    ]
  }
)

const visibleCategoryOptions = computed(() => {
  if (selectedTrack.value === 'blue_collar') {
    return [...BLUE_COLLAR_CATEGORIES]
  }
  if (selectedTrack.value === 'corporate') {
    return [...JOB_CATEGORIES]
  }
  return [...JOB_CATEGORIES, ...BLUE_COLLAR_CATEGORIES]
})

watch(selectedTrack, () => {
  selectedCategory.value = 'all'
  page.value = 1
})

function isActivelyFeatured(job: {
  is_featured?: boolean | null
  featured_until?: string | null
}): boolean {
  return Boolean(
    job.is_featured && job.featured_until && new Date(job.featured_until).getTime() > Date.now()
  )
}

function resetFilters() {
  search.value = ''
  debouncedSearch.value = ''
  selectedCategory.value = 'all'
  selectedJobType.value = 'all'
  selectedWorkMode.value = 'all'
  selectedTrack.value = 'all'
  selectedState.value = undefined
  page.value = 1
}

function formatPostedAgo(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60 * 24))
  if (days <= 0) {
    return 'Posted today'
  }
  if (days === 1) {
    return '1 day ago'
  }
  if (days < 30) {
    return `${days} days ago`
  }
  return new Intl.DateTimeFormat('en-NG', { day: '2-digit', month: 'short' }).format(new Date(iso))
}

useSeoMeta({
  title: 'Jobs & Careers Across Nigeria | Trove',
  description:
    'Find verified full-time, part-time, remote, and contract opportunities from businesses across Nigeria.'
})
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-highlighted sm:text-3xl">Jobs & Opportunities</h1>
        <p class="mt-0.5 text-xs text-muted">
          Showing {{ jobsData.totalCount }} open roles from verified Nigerian businesses
        </p>
      </div>

      <div class="flex items-center flex-wrap gap-px sm:gap-2">
        <UButton
          round
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          label="Refresh"
          aria-label="Refresh jobs"
          :loading="status === 'pending'"
          @click="refresh()"
        />
        <UButton
          v-if="uid"
          to="/users/jobs/manage/post"
          color="primary"
          variant="outline"
          icon="i-mdi-file-document-check-outline"
          label="Post a Job"
          class="rounded-full"
        />
        <UButton
          to="/users/jobs/applications?tab=saved"
          color="neutral"
          variant="outline"
          icon="i-mdi-bookmark-outline"
          :label="savedJobsCount > 0 ? `Saved (${savedJobsCount})` : 'Saved'"
          class="rounded-full"
        />

        <UButton
          v-if="uid"
          to="/users/jobs/applications"
          color="primary"
          variant="outline"
          icon="i-mdi-file-document-check-outline"
          label="My Applications"
          class="rounded-full"
        />
      </div>
    </div>

    <!-- Search & Filter Toolbar -->
    <div class="space-y-3 rounded-2xl border border-default bg-default p-4">
      <div class="flex flex-wrap items-center gap-2">
        <UButton
          size="md"
          :color="selectedTrack === 'all' ? 'primary' : 'neutral'"
          :variant="selectedTrack === 'all' ? 'solid' : 'outline'"
          icon="i-mdi-briefcase-outline"
          label="All Opportunities"
          class="rounded-full"
          @click="selectedTrack = 'all'"
        />
        <UButton
          v-for="track in JOB_TRACKS"
          :key="track.value"
          size="md"
          :color="selectedTrack === track.value ? 'primary' : 'neutral'"
          :variant="selectedTrack === track.value ? 'solid' : 'outline'"
          :icon="track.icon"
          :label="track.label"
          class="rounded-full"
          @click="selectedTrack = track.value"
        />
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-12 items-center gap-3">
        <div class="col-span-12 sm:col-span-5">
          <UInput
            v-model="search"
            icon="i-mdi-magnify"
            placeholder="Job title, skill, or city (e.g., Lagos, Abuja)..."
            class="w-full"
          />
        </div>

        <div class="col-span-12 sm:col-span-3 flex items-center gap-1.5">
          <USelect
            v-model="selectedState"
            :items="stateItems"
            icon="i-mdi-map-marker-outline"
            placeholder="All States"
            class="w-full"
          />
          <UButton
            v-if="selectedState"
            round
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-mdi-close"
            class="shrink-0"
            @click="selectedState = undefined"
          />
        </div>

        <div class="col-span-12 sm:col-span-2">
          <USelect
            v-model="selectedJobType"
            :items="[{ label: 'All Types', value: 'all' }, ...JOB_TYPES]"
            value-key="value"
            class="w-full"
          />
        </div>
        <div class="col-span-12 sm:col-span-2">
          <USelect
            v-model="selectedWorkMode"
            :items="[{ label: 'All Modes', value: 'all' }, ...WORK_MODES]"
            value-key="value"
            class="w-full"
          />
        </div>
      </div>

      <!-- Department / Category Chips -->
      <div class="flex flex-wrap gap-1.5 border-t border-default pt-3">
        <UButton
          size="sm"
          :color="selectedCategory === 'all' ? 'primary' : 'neutral'"
          :variant="selectedCategory === 'all' ? 'solid' : 'outline'"
          class="rounded-full"
          @click="selectedCategory = 'all'"
        >
          All Roles
        </UButton>
        <UButton
          v-for="cat in visibleCategoryOptions"
          :key="cat.value"
          size="sm"
          :color="selectedCategory === cat.value ? 'primary' : 'neutral'"
          :variant="selectedCategory === cat.value ? 'solid' : 'outline'"
          class="rounded-full"
          @click="selectedCategory = cat.value"
        >
          {{ cat.label }}
        </UButton>
      </div>
    </div>

    <!-- Loading Skeletons -->
    <div v-if="status === 'pending'" class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <USkeleton v-for="n in 6" :key="n" class="h-52 rounded-2xl" />
    </div>

    <!-- Empty State -->
    <div
      v-else-if="jobsData.jobs.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-default bg-default px-4 py-16 text-center"
    >
      <UIcon name="i-mdi-briefcase-search-outline" class="size-12 text-dimmed" />
      <h3 class="text-base font-bold text-highlighted">No open roles matched your filters</h3>
      <p class="text-xs text-muted">
        Try clearing your search keywords, state, or job type filters.
      </p>
      <UButton
        color="primary"
        variant="outline"
        label="Reset Filters"
        class="mt-2 rounded-full"
        @click="resetFilters"
      />
    </div>

    <!-- Job Cards Grid -->
    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <NuxtLink
        v-for="job in jobsData.jobs"
        :key="job.id"
        :to="`/jobs/${job.slug}`"
        class="group flex flex-col justify-between rounded-2xl border border-default bg-default p-5 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
        :class="
          isActivelyFeatured(job)
            ? 'border-warning/60 bg-warning/5 hover:border-warning'
            : 'border-default bg-default hover:border-primary/40'
        "
      >
        <div class="space-y-3">
          <div class="flex items-start justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3">
              <UAvatar
                :src="job.company_logo_url || undefined"
                :alt="job.company_name || 'Employer'"
                size="lg"
                class="shrink-0 rounded-xl"
              />
              <div class="min-w-0">
                <h2 class="truncate text-base font-bold text-highlighted group-hover:text-primary">
                  {{ job.title }}
                </h2>
                <div class="flex items-center gap-1 text-xs text-muted">
                  <span class="truncate">
                    {{ job.company_name || 'Trove Employer' }}
                  </span>
                  <UBadge
                    color="success"
                    variant="soft"
                    size="xs"
                    icon="i-mdi-account-group-outline"
                    :label="formatJobOpenings(job)"
                  />

                  <!-- <UIcon
                    v-if="job.is_verified"
                    name="i-mdi-check-decagram"
                    class="size-4 shrink-0 text-primary"
                  /> -->
                </div>
              </div>
            </div>
            <div class="flex shrink-0 items-center gap-1.5">
              <UBadge
                :color="getJobListingStatusBadge(job.status).color"
                variant="subtle"
                size="xs"
                :icon="getJobListingStatusBadge(job.status).icon"
                :label="getJobListingStatusBadge(job.status).label"
              />
              <UBadge
                v-if="appliedJobIds.includes(job.id)"
                color="primary"
                variant="solid"
                size="xs"
                icon="i-mdi-check-circle"
                label="Applied"
              />
              <UBadge
                v-if="isActivelyFeatured(job)"
                color="warning"
                variant="solid"
                size="xs"
                icon="i-mdi-star-circle"
                label="Featured"
              />

              <UButton
                round
                size="xs"
                :color="isJobSaved(job.id) ? 'primary' : 'neutral'"
                :variant="isJobSaved(job.id) ? 'soft' : 'ghost'"
                :icon="isJobSaved(job.id) ? 'i-mdi-bookmark' : 'i-mdi-bookmark-outline'"
                :aria-label="isJobSaved(job.id) ? 'Unsave job' : 'Save job'"
                @click.prevent.stop="toggleSavedJob(job.id, job.title)"
              />
            </div>
          </div>

          <div class="flex flex-wrap gap-1.5">
            <UBadge
              :color="getJobTrackBadge(job.job_track).color"
              variant="subtle"
              size="xs"
              :icon="getJobTrackBadge(job.job_track).icon"
              :label="getJobTrackBadge(job.job_track).shortLabel"
            />
            <UBadge color="primary" variant="subtle" size="xs">
              {{ getJobTypeLabel(job.job_type) }}
            </UBadge>
            <UBadge color="accent" variant="subtle" size="xs">
              {{ getWorkModeLabel(job.work_mode) }}
            </UBadge>
            <UBadge color="neutral" variant="outline" size="xs">
              {{ getAnyJobCategoryLabel(job.category) }}
            </UBadge>
            <UBadge
              v-if="job.require_cv === false"
              color="success"
              variant="soft"
              size="xs"
              icon="i-mdi-lightning-bolt"
              label="Quick Apply"
            />
          </div>

          <p class="line-clamp-2 text-xs leading-relaxed text-muted">
            {{ job.description }}
          </p>
        </div>

        <div>
          <USeparator class="my-3.5" />
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div class="flex items-center gap-1 text-muted">
              <UIcon name="i-mdi-map-marker-outline" class="size-4 text-primary" />
              <span>{{ [job.city, job.state].filter(Boolean).join(', ') || 'Nigeria' }}</span>
              <span>• {{ formatPostedAgo(job.created_at) }}</span>
            </div>

            <span class="font-bold text-success">{{ formatJobSalary(job) }}</span>
          </div>
        </div>
      </NuxtLink>
    </div>

    <!-- Pagination -->
    <div v-if="jobsData.totalCount > pageSize" class="flex justify-center pt-2">
      <UPagination v-model:page="page" :total="jobsData.totalCount" :items-per-page="pageSize" />
    </div>
  </div>
</template>
