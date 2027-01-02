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

const popularRoleChips = ['Sales', 'Driver', 'Developer', 'Designer', 'Chef', 'Remote']

let searchTimer: ReturnType<typeof setTimeout> | null = null

const savedJobsStore = useUserSavedJobs()
const { savedJobsCount } = storeToRefs(savedJobsStore)
const { isJobSaved, toggleSavedJob } = savedJobsStore

definePageMeta({
  middleware: ['reset-page-title']
})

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

    const query = supabase
      .from('job_listings')
      .select('*', { count: 'exact' })
      .eq('published', true)

    let filteredQuery = query
    if (selectedCategory.value !== 'all') {
      filteredQuery = filteredQuery.eq('category', selectedCategory.value)
    }
    if (selectedJobType.value !== 'all') {
      filteredQuery = filteredQuery.eq('job_type', selectedJobType.value)
    }
    if (selectedWorkMode.value !== 'all') {
      filteredQuery = filteredQuery.eq('work_mode', selectedWorkMode.value)
    }
    if (selectedState.value) {
      filteredQuery = filteredQuery.eq('state', selectedState.value)
    }
    if (debouncedSearch.value) {
      filteredQuery = filteredQuery.or(
        `title.ilike.%${debouncedSearch.value}%,company_name.ilike.%${debouncedSearch.value}%,description.ilike.%${debouncedSearch.value}%,city.ilike.%${debouncedSearch.value}%`
      )
    }
    if (selectedTrack.value !== 'all') {
      filteredQuery = filteredQuery.eq('job_track', selectedTrack.value)
    }

    const { data, count, error } = await filteredQuery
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

const { setPageTitle } = usePageTitle()
setPageTitle({ title: 'Jobs & Careers' })

const filterDrawerOpen = ref(false)
const activeFilterCount = computed(() => {
  let count = 0
  if (selectedCategory.value !== 'all') {
    count += 1
  }
  if (selectedJobType.value !== 'all') {
    count += 1
  }
  if (selectedWorkMode.value !== 'all') {
    count += 1
  }
  if (selectedTrack.value !== 'all') {
    count += 1
  }
  if (selectedState.value) {
    count += 1
  }
  return count
})

const visibleCategoryOptions = computed(() => {
  if (selectedTrack.value === 'blue_collar') {
    return [...BLUE_COLLAR_CATEGORIES]
  }
  if (selectedTrack.value === 'corporate') {
    return [...JOB_CATEGORIES]
  }
  return [...JOB_CATEGORIES, ...BLUE_COLLAR_CATEGORIES]
})

const hasActiveFilters = computed(
  () =>
    Boolean(debouncedSearch.value) ||
    selectedCategory.value !== 'all' ||
    selectedJobType.value !== 'all' ||
    selectedWorkMode.value !== 'all' ||
    selectedTrack.value !== 'all' ||
    Boolean(selectedState.value)
)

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

function applyQuickRole(term: string) {
  search.value = term
  debouncedSearch.value = term
  page.value = 1
  nextTick(() => {
    document.getElementById('jobs-board')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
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
  <div>
    <!-- STICKY MOBILE JOBS SEARCH, FILTER & TRENDING CHIPS BAR (< md) -->
    <div
      class="sticky top-[calc(56px+env(safe-area-inset-top))] z-30 space-y-2 border-b border-default bg-default/95 px-3.5 py-2.5 backdrop-blur-xl md:hidden"
    >
      <div class="flex items-center gap-2">
        <UInput
          v-model="search"
          size="lg"
          icon="i-mdi-magnify"
          placeholder="Search roles, companies, cities..."
          class="min-w-0 flex-1"
          :ui="{
            base: 'rounded-full focus:outline-none focus:ring-1 focus:ring-muted focus-visible:ring-muted border-neutral'
          }"
        >
          <template v-if="search" #trailing>
            <UButton
              round
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-mdi-close"
              aria-label="Clear search"
              @click="search = ''"
            />
          </template>
        </UInput>

        <UButton
          type="button"
          size="lg"
          :color="activeFilterCount > 0 ? 'secondary' : 'neutral'"
          :variant="activeFilterCount > 0 ? 'solid' : 'outline'"
          icon="i-mdi-tune-variant"
          aria-label="Filter jobs"
          class="relative min-h-12 min-w-12 shrink-0 justify-center rounded-xl"
          @click="filterDrawerOpen = true"
        >
          <span
            v-if="activeFilterCount > 0"
            class="absolute -top-1.5 -right-1.5 grid min-w-4.5 place-items-center rounded-full bg-primary px-1 text-[10px] font-extrabold text-white"
          >
            {{ activeFilterCount }}
          </span>
        </UButton>
      </div>

      <!-- One-Tap Trending Role Chips -->
      <div
        class="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]"
      >
        <span
          class="inline-flex shrink-0 items-center gap-1 text-[11px] font-extrabold text-secondary"
        >
          <UIcon name="i-mdi-fire" class="size-3.5" />
          <span>Trending:</span>
        </span>
        <button
          v-for="chip in popularRoleChips"
          :key="chip"
          type="button"
          class="min-h-7.5 shrink-0 cursor-pointer rounded-full border border-default bg-elevated/60 px-3 text-[11px] font-bold text-highlighted transition active:scale-95"
          @click="applyQuickRole(chip)"
        >
          {{ chip }}
        </button>
      </div>
    </div>

    <!-- Mobile Job Filters & Quick Career Links Bottom Slideover (< md) -->
    <USlideover v-model:open="filterDrawerOpen" title="Filter Jobs & Careers" side="bottom">
      <template #body>
        <div class="space-y-4 pb-4">
          <UFormField label="Location (State)">
            <div class="flex items-center gap-1.5">
              <USelect
                v-model="selectedState"
                size="lg"
                :items="stateItems"
                icon="i-mdi-map-marker-outline"
                placeholder="All States"
                class="w-full"
              />
              <UButton
                v-if="selectedState"
                round
                size="sm"
                color="neutral"
                variant="ghost"
                icon="i-mdi-close"
                class="shrink-0"
                @click="selectedState = undefined"
              />
            </div>
          </UFormField>

          <div class="grid grid-cols-2 gap-3">
            <UFormField label="Job Type">
              <USelect
                v-model="selectedJobType"
                size="lg"
                :items="[{ label: 'All Types', value: 'all' }, ...JOB_TYPES]"
                value-key="value"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Work Mode">
              <USelect
                v-model="selectedWorkMode"
                size="lg"
                :items="[{ label: 'All Modes', value: 'all' }, ...WORK_MODES]"
                value-key="value"
                class="w-full"
              />
            </UFormField>
          </div>

          <!-- Quick Career Links (ClientOnly prevents SSR savedJobsCount / uid mismatch) -->
          <ClientOnly>
            <div class="flex flex-wrap gap-2 border-t border-default pt-3">
              <UButton
                v-if="uid"
                to="/users/jobs/applications"
                size="md"
                color="neutral"
                variant="soft"
                icon="i-mdi-file-document-check-outline"
                :label="`My Applications (${appliedJobIds.length})`"
                class="min-h-10 rounded-full px-4 font-bold"
                @click="filterDrawerOpen = false"
              />
              <UButton
                to="/users/jobs/applications?tab=saved"
                size="md"
                color="neutral"
                variant="soft"
                icon="i-mdi-bookmark-outline"
                :label="`Saved Jobs (${savedJobsCount})`"
                class="min-h-10 rounded-full px-4 font-bold"
                @click="filterDrawerOpen = false"
              />
              <UButton
                v-if="uid"
                to="/users/jobs/manage/post"
                size="md"
                color="secondary"
                variant="soft"
                icon="i-mdi-plus-circle-outline"
                label="Post a Job"
                class="min-h-10 rounded-full px-4 font-bold"
                @click="filterDrawerOpen = false"
              />
            </div>
          </ClientOnly>

          <div class="grid grid-cols-2 gap-2.5 border-t border-default pt-3">
            <UButton
              block
              size="lg"
              color="neutral"
              variant="outline"
              label="Reset All"
              class="min-h-12 rounded-full font-bold"
              @click="resetFilters"
            />
            <UButton
              block
              size="lg"
              color="secondary"
              variant="solid"
              :label="`Show ${jobsData.totalCount} Roles`"
              class="min-h-12 rounded-full font-extrabold"
              @click="filterDrawerOpen = false"
            />
          </div>
        </div>
      </template>
    </USlideover>

    <!-- Asymmetric Careers & Talent Hero Stage (Desktop >= md) -->
    <section
      class="relative hidden overflow-hidden border-b border-default bg-linear-to-br from-secondary/10 via-elevated/40 to-default py-10 sm:py-14 md:block"
    >
      <div
        aria-hidden="true"
        class="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-secondary/15 blur-3xl"
      />

      <div
        class="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 sm:px-6 lg:grid-cols-12"
      >
        <!-- Left Careers Copy (6 cols) -->
        <div class="min-w-0 space-y-5 lg:col-span-6">
          <div class="flex flex-wrap items-center gap-2">
            <div
              class="inline-flex items-center gap-2 rounded-full border border-secondary/30 bg-default/90 px-4 py-1.5 text-xs font-extrabold tracking-wider text-secondary shadow-2xs backdrop-blur-md"
            >
              <UIcon name="i-mdi-briefcase-outline" class="size-4" />
              <span>TROVE JOBS & CAREERS</span>
            </div>
            <span class="text-xs font-bold text-muted">
              {{ jobsData.totalCount }} open role(s)
            </span>
          </div>

          <h1
            class="font-display text-4xl font-extrabold tracking-tight text-highlighted sm:text-5xl lg:leading-[1.08]"
          >
            Verified roles & gigs,
            <span class="block text-secondary">built for your next step.</span>
          </h1>

          <p class="max-w-lg text-sm leading-relaxed text-muted sm:text-base">
            Explore corporate careers, skilled trades, remote contracts, and quick-apply openings
            from trusted employers.
          </p>

          <!-- Thumb-Friendly Career Action Pills -->
          <div class="flex flex-wrap items-center gap-2.5 pt-1">
            <ClientOnly>
              <UButton
                v-if="uid"
                to="/users/jobs/manage/post"
                size="xl"
                color="secondary"
                variant="solid"
                icon="i-mdi-plus-circle-outline"
                label="Post a Job"
                class="min-h-12 rounded-full px-6 font-extrabold shadow-sm"
              />

              <UButton
                v-if="uid"
                to="/users/jobs/applications"
                size="xl"
                color="neutral"
                variant="outline"
                icon="i-mdi-file-document-check-outline"
                label="My Applications"
                class="min-h-12 rounded-full bg-default px-5 font-bold"
              >
                <template v-if="appliedJobIds.length > 0" #trailing>
                  <UBadge color="primary" size="sm" class="font-extrabold">
                    {{ appliedJobIds.length }}
                  </UBadge>
                </template>
              </UButton>

              <UButton
                to="/users/jobs/applications?tab=saved"
                size="xl"
                color="neutral"
                variant="outline"
                icon="i-mdi-bookmark-outline"
                :label="savedJobsCount > 0 ? `Saved (${savedJobsCount})` : 'Saved'"
                class="min-h-12 rounded-full bg-default px-5 font-bold"
              />
            </ClientOnly>
          </div>
        </div>

        <!-- Right Interactive Role Search & Location Capsule (6 cols) -->
        <div class="min-w-0 lg:col-span-6">
          <div
            class="space-y-4 rounded-3xl border border-default bg-default/95 p-5 shadow-xl backdrop-blur-xl sm:p-6"
          >
            <div class="flex items-center justify-between">
              <div class="text-sm font-extrabold text-highlighted">
                Search Open Roles & Locations
              </div>
              <UButton
                round
                size="md"
                color="neutral"
                variant="ghost"
                icon="i-mdi-refresh"
                aria-label="Refresh jobs"
                class="min-h-10 min-w-10 justify-center"
                :loading="status === 'pending'"
                @click="refresh()"
              />
            </div>

            <UInput
              v-model="search"
              size="xl"
              icon="i-mdi-magnify"
              placeholder="Job title, company, skill, or city..."
              class="w-full"
            >
              <template v-if="search" #trailing>
                <UButton
                  round
                  size="sm"
                  color="neutral"
                  variant="ghost"
                  icon="i-mdi-close"
                  @click="search = ''"
                />
              </template>
            </UInput>

            <!-- One-Tap Role Chips -->
            <div
              class="no-scrollbar flex items-center gap-2 overflow-x-auto [scrollbar-width:none]"
            >
              <span class="shrink-0 text-xs font-extrabold text-secondary">Trending:</span>
              <button
                v-for="chip in popularRoleChips"
                :key="chip"
                type="button"
                class="min-h-9 shrink-0 cursor-pointer rounded-full border border-default bg-elevated/60 px-3.5 text-xs font-bold text-highlighted transition hover:border-secondary hover:bg-secondary hover:text-white active:scale-95"
                @click="applyQuickRole(chip)"
              >
                {{ chip }}
              </button>
            </div>

            <div class="grid grid-cols-1 gap-3 border-t border-default pt-3 sm:grid-cols-3">
              <div class="flex items-center gap-1.5">
                <USelect
                  v-model="selectedState"
                  size="lg"
                  :items="stateItems"
                  icon="i-mdi-map-marker-outline"
                  placeholder="All States"
                  class="w-full"
                />
                <UButton
                  v-if="selectedState"
                  round
                  size="sm"
                  color="neutral"
                  variant="ghost"
                  icon="i-mdi-close"
                  class="shrink-0"
                  @click="selectedState = undefined"
                />
              </div>

              <USelect
                v-model="selectedJobType"
                size="lg"
                :items="[{ label: 'All Types', value: 'all' }, ...JOB_TYPES]"
                value-key="value"
                class="w-full"
              />

              <USelect
                v-model="selectedWorkMode"
                size="lg"
                :items="[{ label: 'All Modes', value: 'all' }, ...WORK_MODES]"
                value-key="value"
                class="w-full"
              />
            </div>
          </div>
        </div>
      </div>
    </section>

    <div
      id="jobs-board"
      class="mx-auto max-w-7xl scroll-mt-24 space-y-6 px-3.5 py-4 sm:px-6 sm:py-10"
    >
      <!-- Track & Department Filter Strip -->
      <div class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-2xs">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="no-scrollbar flex items-center gap-2 overflow-x-auto [scrollbar-width:none]">
            <UButton
              size="lg"
              :color="selectedTrack === 'all' ? 'secondary' : 'neutral'"
              :variant="selectedTrack === 'all' ? 'solid' : 'outline'"
              icon="i-mdi-briefcase-outline"
              label="All Types"
              class="min-h-11 shrink-0 rounded-full px-5 font-bold"
              @click="selectedTrack = 'all'"
            />
            <UButton
              v-for="track in JOB_TRACKS"
              :key="track.value"
              size="lg"
              :color="selectedTrack === track.value ? 'secondary' : 'neutral'"
              :variant="selectedTrack === track.value ? 'solid' : 'outline'"
              :icon="track.icon"
              :label="track.label"
              class="min-h-11 shrink-0 rounded-full px-5 font-bold"
              @click="selectedTrack = track.value"
            />
          </div>

          <UButton
            v-if="hasActiveFilters"
            size="md"
            color="error"
            variant="ghost"
            icon="i-mdi-filter-remove-outline"
            label="Reset"
            class="min-h-10 rounded-full px-4 font-bold"
            @click="resetFilters"
          />
        </div>

        <!-- Horizontal Swipeable Mobile / Wrapped Desktop Role Chips -->
        <div
          class="no-scrollbar flex items-center gap-2 overflow-x-auto border-t border-default pt-3 sm:flex-wrap sm:overflow-visible [scrollbar-width:none]"
        >
          <UButton
            size="md"
            :color="selectedCategory === 'all' ? 'primary' : 'neutral'"
            :variant="selectedCategory === 'all' ? 'solid' : 'outline'"
            label="All Roles"
            class="min-h-10 shrink-0 rounded-full px-4 font-bold"
            @click="selectedCategory = 'all'"
          />
          <UButton
            v-for="cat in visibleCategoryOptions"
            :key="cat.value"
            size="md"
            :color="selectedCategory === cat.value ? 'primary' : 'neutral'"
            :variant="selectedCategory === cat.value ? 'solid' : 'outline'"
            :label="cat.label"
            class="min-h-10 shrink-0 rounded-full px-4 font-semibold"
            @click="selectedCategory = cat.value"
          />
        </div>
      </div>

      <!-- Loading Skeletons -->
      <div v-if="status === 'pending'" class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <USkeleton v-for="n in 6" :key="n" class="h-56 rounded-3xl" />
      </div>

      <!-- Empty State -->
      <div
        v-else-if="jobsData.jobs.length === 0"
        class="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-default bg-elevated/30 px-4 py-16 text-center"
      >
        <span class="grid size-14 place-items-center rounded-2xl bg-secondary/10 text-secondary">
          <UIcon name="i-mdi-briefcase-search-outline" class="size-8" />
        </span>
        <h3 class="text-base font-extrabold text-highlighted"
          >No open roles matched your filters</h3
        >
        <p class="max-w-sm text-xs text-muted">
          Try clearing your search keywords, state, or job type filters.
        </p>
        <UButton
          size="lg"
          color="secondary"
          variant="solid"
          label="Reset All Filters"
          class="mt-2 min-h-11 rounded-full px-6 font-extrabold"
          @click="resetFilters"
        />
      </div>

      <!-- Job Cards Grid -->
      <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <NuxtLink
          v-for="job in jobsData.jobs"
          :key="job.id"
          :to="`/jobs/${job.slug}`"
          class="group flex flex-col justify-between rounded-3xl border p-5 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md sm:p-6"
          :class="
            isActivelyFeatured(job)
              ? 'border-warning/60 bg-warning/5 hover:border-warning'
              : 'border-default bg-default hover:border-secondary/50'
          "
        >
          <div class="space-y-3.5">
            <div class="flex items-start justify-between gap-3">
              <div class="flex min-w-0 items-center gap-3.5">
                <UAvatar
                  :src="job.company_logo_url || undefined"
                  :alt="job.company_name || 'Employer'"
                  size="xl"
                  class="shrink-0 rounded-2xl"
                />
                <div class="min-w-0">
                  <h2
                    class="truncate text-base font-extrabold text-highlighted transition group-hover:text-secondary sm:text-lg"
                  >
                    {{ job.title }}
                  </h2>
                  <div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                    <span class="truncate font-semibold">
                      {{ job.company_name || 'Trove Employer' }}
                    </span>
                    <UBadge
                      color="success"
                      variant="soft"
                      size="xs"
                      icon="i-mdi-account-group-outline"
                      :label="formatJobOpenings(job)"
                      class="rounded-full font-bold"
                    />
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
                  class="rounded-full font-bold"
                />
                <UBadge
                  v-if="isActivelyFeatured(job)"
                  color="warning"
                  variant="solid"
                  size="xs"
                  icon="i-mdi-star-circle"
                  label="Featured"
                  class="rounded-full font-extrabold"
                />

                <ClientOnly>
                  <UBadge
                    v-if="appliedJobIds.includes(job.id)"
                    color="primary"
                    variant="solid"
                    size="xs"
                    icon="i-mdi-check-circle"
                    label="Applied"
                    class="rounded-full font-bold"
                  />
                  <UButton
                    round
                    size="md"
                    :color="isJobSaved(job.id) ? 'primary' : 'neutral'"
                    :variant="isJobSaved(job.id) ? 'soft' : 'ghost'"
                    :icon="isJobSaved(job.id) ? 'i-mdi-bookmark' : 'i-mdi-bookmark-outline'"
                    :aria-label="isJobSaved(job.id) ? 'Unsave job' : 'Save job'"
                    class="min-h-10 min-w-10 justify-center"
                    @click.prevent.stop="toggleSavedJob(job.id, job.title)"
                  />
                </ClientOnly>
              </div>
            </div>

            <div class="flex flex-wrap gap-1.5">
              <UBadge
                :color="getJobTrackBadge(job.job_track).color"
                variant="subtle"
                size="xs"
                :icon="getJobTrackBadge(job.job_track).icon"
                :label="getJobTrackBadge(job.job_track).shortLabel"
                class="rounded-full font-bold"
              />
              <UBadge color="primary" variant="subtle" size="xs" class="rounded-full font-bold">
                {{ getJobTypeLabel(job.job_type) }}
              </UBadge>
              <UBadge color="accent" variant="subtle" size="xs" class="rounded-full font-bold">
                {{ getWorkModeLabel(job.work_mode) }}
              </UBadge>
              <UBadge
                color="neutral"
                variant="outline"
                size="xs"
                class="rounded-full font-semibold"
              >
                {{ getAnyJobCategoryLabel(job.category) }}
              </UBadge>
              <UBadge
                v-if="job.require_cv === false"
                color="success"
                variant="soft"
                size="xs"
                icon="i-mdi-lightning-bolt"
                label="Quick Apply"
                class="rounded-full font-bold"
              />
            </div>

            <p class="line-clamp-2 text-xs leading-relaxed text-muted sm:text-sm">
              {{ job.description }}
            </p>
          </div>

          <div>
            <USeparator class="my-4" />
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div class="flex items-center gap-1 text-muted">
                <UIcon name="i-mdi-map-marker-outline" class="size-4 text-secondary" />
                <span>{{
                  [job.city, job.state].filter(Boolean).join(', ') || 'Verified Location'
                }}</span>
                <span>• {{ formatPostedAgo(job.created_at) }}</span>
              </div>

              <span class="text-sm font-extrabold text-success">{{ formatJobSalary(job) }}</span>
            </div>
          </div>
        </NuxtLink>
      </div>

      <!-- Pagination -->
      <div v-if="jobsData.totalCount > pageSize" class="flex justify-center pt-2">
        <UPagination v-model:page="page" :total="jobsData.totalCount" :items-per-page="pageSize" />
      </div>
    </div>
  </div>
</template>
