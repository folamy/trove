// packages/shared/server/api/item.get.ts
import { serverSupabaseClient } from '#supabase/server'

export default defineEventHandler(async event => {
  try {
    const { slug } = getQuery(event)

    if (typeof slug !== 'string' || !slug.trim()) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Invalid or empty slug parameter'
      })
    }

    const client = await serverSupabaseClient<Database>(event)
    const { data, error } = await client
      .rpc('get_viewing_item', { item_slug: slug.trim() })
      .maybeSingle()

    if (error) {
      throw createError({ statusCode: 500, statusMessage: error.message })
    }

    if (!data) {
      throw createError({ statusCode: 404, statusMessage: 'Item not found' })
    }

    // Safely parse only if Postgres returned a raw JSON string
    // @ts-ignore
    const { specifications } = data
    if (typeof specifications === 'string') {
      // @ts-ignore
      data.specifications = JSON.parse(specifications)
    }

    return data
  } catch (error) {
    handleUnexpectedError(error, 'GET /api/item')
  }
})
