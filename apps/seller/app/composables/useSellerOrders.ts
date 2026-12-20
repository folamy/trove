type OrderItemRow = Database['public']['Tables']['order_items']['Row']
type OrderRow = Database['public']['Tables']['orders']['Row']
type ItemRow = Database['public']['Tables']['items']['Row']

export type FulfillmentFilter = 'all' | 'pending' | 'confirmed' | 'shipped' | 'delivered'

export interface SellerOrderItemWithDetails extends OrderItemRow {
  orders: Pick<OrderRow, 'order_id' | 'status' | 'shipping_details' | 'created_at'> | null
  items: Pick<ItemRow, 'item_id' | 'name' | 'images'> | null
}

export interface SellerOrdersPagination {
  sortBy: string
  descending: boolean
  page: number
  rowsPerPage: number
  rowsNumber: number
}

export function useSellerOrders() {
  const supabase = useSupabaseClient<Database>()
  const user = useSupabaseUser()

  const sellerId = computed(() => user.value?.sub ?? user.value?.id ?? null)

  async function resolveSellerId(): Promise<string | null> {
    if (sellerId.value) {
      return sellerId.value
    }
    const { data } = await supabase.auth.getUser()
    return data.user?.id ?? null
  }

  const filter = ref<FulfillmentFilter>('all')
  const search = ref('')
  const debouncedSearch = ref('')

  const pagination = useState<SellerOrdersPagination>('seller-orders-pagination', () => ({
    sortBy: 'created_at',
    descending: true,
    page: 1,
    rowsPerPage: 15,
    rowsNumber: 0
  }))

  const stats = useState('seller-orders-stats', () => ({
    pending: 0,
    confirmed: 0,
    shipped: 0,
    delivered: 0
  }))

  let searchTimer: ReturnType<typeof setTimeout> | null = null
  watch(search, val => {
    if (searchTimer) {
      clearTimeout(searchTimer)
    }
    searchTimer = setTimeout(() => {
      // debouncedSearch.value = val.trim()
      debouncedSearch.value = (val || '').trim()
      pagination.value.page = 1
    }, 350)
  })

  watch(filter, () => {
    pagination.value.page = 1
  })

  async function fetchStats(uid: string) {
    const statuses = ['pending', 'confirmed', 'shipped', 'delivered'] as const
    const results = await Promise.all(
      statuses.map(st =>
        supabase
          .from('order_items')
          .select('id, orders!inner(status)', { count: 'exact', head: true })
          .eq('seller_id', uid)
          .eq('fulfillment_status', st)
          .neq('orders.status', 'cancelled')
          .neq('orders.status', 'pending')
      )
    )

    stats.value = {
      pending: results[0]?.count ?? 0,
      confirmed: results[1]?.count ?? 0,
      shipped: results[2]?.count ?? 0,
      delivered: results[3]?.count ?? 0
    }
  }

  // Inside apps/seller/app/composables/useSellerOrders.ts
  const {
    data: orderItems,
    status,
    error,
    refresh
  } = useAsyncData<SellerOrderItemWithDetails[]>(
    'seller-incoming-orders',
    async () => {
      const uid = await resolveSellerId()
      if (!uid) {
        return []
      }

      const { page, rowsPerPage, sortBy, descending } = pagination.value
      const offset = (page - 1) * rowsPerPage

      const [{ data, error: fetchError }] = await Promise.all([
        supabase.rpc('search_seller_order_items', {
          p_seller_id: uid,
          p_status: filter.value,
          p_search: debouncedSearch.value,
          p_sort_by: sortBy || 'created_at',
          p_descending: descending,
          p_limit: rowsPerPage,
          p_offset: offset
        }),
        fetchStats(uid)
      ])

      if (fetchError) {
        console.error('Error fetching seller order items:', fetchError.message)
        return []
      }

      const rows = data ?? []
      pagination.value.rowsNumber = Number(rows[0]?.total_count ?? 0)

      return rows.map(row => ({
        id: row.id,
        order_id: row.order_id,
        item_id: row.item_id,
        seller_id: row.seller_id,
        quantity: row.quantity,
        unit_price: row.unit_price,
        selected_color: row.selected_color,
        selected_size: row.selected_size,
        fulfillment_status: row.fulfillment_status,
        created_at: row.created_at,
        orders: {
          order_id: row.order_id,
          status: row.order_status,
          shipping_details: row.shipping_details,
          created_at: row.order_created_at
        },
        items: row.item_id
          ? {
              item_id: row.item_id,
              name: row.item_name ?? 'Product',
              images: row.item_images ?? []
            }
          : null
      })) as unknown as SellerOrderItemWithDetails[]
    },
    {
      default: () => [],
      watch: [
        sellerId,
        filter,
        debouncedSearch,
        () => pagination.value.page,
        () => pagination.value.rowsPerPage,
        () => pagination.value.sortBy,
        () => pagination.value.descending
      ]
    }
  )

  function onTableRequest(props: { pagination: SellerOrdersPagination }) {
    pagination.value.page = props.pagination.page
    pagination.value.rowsPerPage = props.pagination.rowsPerPage
    pagination.value.sortBy = props.pagination.sortBy
    pagination.value.descending = props.pagination.descending
  }

  const updatingIds = reactive<Record<string, boolean>>({})

  async function updateFulfillmentStatus(
    orderItemId: string,
    nextStatus: 'confirmed' | 'shipped' | 'delivered' | 'cancelled'
  ): Promise<boolean> {
    const uid = await resolveSellerId()
    if (!uid) {
      return false
    }

    updatingIds[orderItemId] = true
    try {
      const updates: Database['public']['Tables']['order_items']['Update'] = {
        fulfillment_status: nextStatus,
        ...(nextStatus === 'shipped' ? { shipped_at: new Date().toISOString() } : {})
      }

      const { error: updateError } = await supabase
        .from('order_items')
        .update(updates)
        .eq('id', orderItemId)
        .eq('seller_id', uid)

      if (updateError) {
        throw updateError
      }

      await refresh()
      notify({ message: `Order marked as ${nextStatus}`, type: 'positive' })
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update order status'
      notify({ message, type: 'negative' })
      return false
    } finally {
      updatingIds[orderItemId] = false
    }
  }

  return {
    orderItems,
    status,
    error,
    refresh,
    filter,
    search,
    pagination,
    stats,
    updatingIds,
    onTableRequest,
    updateFulfillmentStatus
  }
}
