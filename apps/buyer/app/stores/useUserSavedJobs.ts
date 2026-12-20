export const useUserSavedJobs = defineStore('user-saved-jobs', () => {
  const savedJobIds = useCookie<string[]>('saved_job_ids', {
    default: () => [],
    path: '/',
    maxAge: 60 * 60 * 24 * 60, // 60 days
    sameSite: 'lax'
  })

  const savedJobsCount = computed(() => savedJobIds.value.length)

  function isJobSaved(jobId: string): boolean {
    return savedJobIds.value.includes(jobId)
  }

  function toggleSavedJob(jobId: string, jobTitle?: string) {
    if (!jobId) {
      return
    }

    if (isJobSaved(jobId)) {
      savedJobIds.value = savedJobIds.value.filter(id => id !== jobId)
      notify({
        message: jobTitle ? `Removed "${jobTitle}" from saved jobs` : 'Removed from saved jobs',
        type: 'info',
        icon: 'i-mdi-bookmark-off-outline'
      })
    } else {
      savedJobIds.value = [jobId, ...savedJobIds.value]
      notify({
        message: jobTitle ? `Saved "${jobTitle}" for later` : 'Job saved for later',
        type: 'positive',
        icon: 'i-mdi-bookmark-check'
      })
    }
  }

  function clearSavedJobs() {
    savedJobIds.value = []
    notify({ message: 'Cleared all saved jobs', type: 'info' })
  }

  return {
    savedJobIds,
    savedJobsCount,
    isJobSaved,
    toggleSavedJob,
    clearSavedJobs
  }
})
