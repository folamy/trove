// packages/shared/app/composables/useIslands.ts
export function useGetNgState() {
  const client = useSupabaseClient<Database>()

  return useAsyncData(
    'ng-state',
    async () => {
      const { data, error } = await client
        .from('ng_states')
        .select()
        .order('capital', { ascending: true })

      if (error) {
        throw createError({
          statusCode: 500,
          statusMessage: error.message
        })
      }
      return data ?? []
    },
    {
      default: () => []
    }
  )
}
