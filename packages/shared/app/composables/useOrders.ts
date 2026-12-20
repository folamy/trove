// packages/shared/app/composables/useOrders.ts

const BUYER_ORDERS_SELECT = `
  *,
  order_items (
    id,
    order_id,
    item_id,
    seller_id,
    quantity,
    unit_price,
    subtotal,
    fulfillment_status,
    selected_color,
    selected_size,
    items (
      item_id,
      name,
      slug,
      images
    ),
    sellers (
      business_name,
      slug
    )
  )
` as const

export function useOrders() {
  const client = useSupabaseClient<Database>()
  const user = useSupabaseUser()

  return useAsyncData(
    'user-orders',
    async () => {
      const userId = user.value?.sub ?? user.value?.id
      if (!userId) {
        return [] as OrderWithItems[]
      }

      const { data, error } = await client
        .from('orders')
        .select(BUYER_ORDERS_SELECT)
        .eq('user_id', userId)
        .order('created_at', { ascending: false })

      if (error) {
        console.log(error)
        throw createError({
          statusCode: 500,
          statusMessage: error.message
        })
      }
      return (data as unknown as OrderWithItems[]) ?? []
    },
    {
      default: () => [] as OrderWithItems[]
    }
  )
}
