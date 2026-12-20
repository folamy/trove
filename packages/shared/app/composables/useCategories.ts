// packages/shared/app/composables/useCategories.ts
export function useCategories() {
  const supabase = useSupabaseClient()

  return useAsyncData(
    'get-navigation-categories',
    async () => {
      const [categoriesResult, subCategoriesResult, groupCategoriesResult] = await Promise.all([
        supabase.from('categories').select('*'),
        supabase.from('sub_categories').select('*'),
        supabase.from('group_categories').select('*'),
        supabase.from('makers').select('*')
      ])

      const queryError =
        categoriesResult.error || subCategoriesResult.error || groupCategoriesResult.error

      if (queryError) {
        throw createError({ statusCode: 500, statusMessage: queryError.message })
      }

      return {
        categories: categoriesResult.data ?? [],
        subCategories: subCategoriesResult.data ?? [],
        groupCategories: groupCategoriesResult.data ?? []
      }
    },
    {
      // server: false,
      default: () => ({
        categories: [],
        subCategories: [],
        groupCategories: []
      })
    }
  )
}

export function useItemMakers() {
  const supabase = useSupabaseClient()
  return useAsyncData(
    'get-manufacturers',
    async () => {
      const { data, error } = await supabase.from('makers').select('*')

      if (error) {
        throw createError({ statusCode: 500, statusMessage: error.message })
      }

      return data ?? []
    },
    {
      default: () => []
    }
  )
}
