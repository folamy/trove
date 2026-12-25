export function useGetNgLocations(stateName: MaybeRefOrGetter<string | null | undefined>) {
  const client = useSupabaseClient<Database>()
  const resolvedState = computed(() => String(toValue(stateName) ?? '').trim())

  return useAsyncData(
    () => `ng-locations-${resolvedState.value || 'none'}`,
    async () => {
      if (!resolvedState.value) {
        return { lgas: [] as string[], towns: [] as string[], combined: [] as string[] }
      }

      const { data: stateRow } = await client
        .from('ng_states')
        .select('id, towns')
        .ilike('state', resolvedState.value)
        .maybeSingle()

      if (!stateRow?.id) {
        return { lgas: [] as string[], towns: [] as string[], combined: [] as string[] }
      }

      const { data: lgaRows } = await client
        .from('ng_lgas')
        .select('name')
        .eq('state_id', stateRow.id)
        .order('name', { ascending: true })

      const lgas = (lgaRows ?? []).map(r => r.name)
      const towns = Array.isArray(stateRow.towns) ? stateRow.towns : []
      const combined = [...new Set([...lgas, ...towns])].sort((a, b) => a.localeCompare(b))

      return { lgas, towns, combined }
    },
    {
      default: () => ({ lgas: [], towns: [], combined: [] }),
      watch: [resolvedState]
    }
  )
}
