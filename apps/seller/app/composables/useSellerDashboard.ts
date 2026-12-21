type ItemRow = Database['public']['Tables']['items']['Row']

export interface DashboardOrderPreview {
  id: string
  order_id: string
  quantity: number | null
  unit_price: number | null
  fulfillment_status: string | null
  created_at: string
  item_name: string
  item_image: string | null
  customer_name: string
  customer_state: string
}

export interface DashboardRentalPreview {
  id: string
  booking_code: string
  start_at: string
  end_at: string
  total_amount: number
  status: string
  payment_status: string
  rental_listings: {
    title: string
    images: string[] | null
  } | null
}

export interface SellerDashboardSummary {
  totalRevenue: number
  retailRevenue: number
  paidOrdersCount: number
  pendingFulfillmentCount: number
  activeProductsCount: number
  recentOrdersToFulfill: DashboardOrderPreview[]
  lowStockItems: Pick<ItemRow, 'item_id' | 'name' | 'qty_in_store' | 'price' | 'images'>[]
  paidRentalRevenue: number
  activeRentalsCount: number
  pendingRentalsCount: number
  recentRentals: DashboardRentalPreview[]
}

const EMPTY_SUMMARY: SellerDashboardSummary = {
  totalRevenue: 0,
  retailRevenue: 0,
  paidOrdersCount: 0,
  pendingFulfillmentCount: 0,
  activeProductsCount: 0,
  recentOrdersToFulfill: [],
  lowStockItems: [],
  paidRentalRevenue: 0,
  activeRentalsCount: 0,
  pendingRentalsCount: 0,
  recentRentals: []
}
export function useSellerDashboard() {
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

  const {
    data: summary,
    status,
    error,
    refresh
  } = useAsyncData<SellerDashboardSummary>(
    'seller-dashboard-summary',
    async () => {
      const uid = await resolveSellerId()
      if (!uid) {
        return EMPTY_SUMMARY
      }

      const [
        paidItemsRes,
        pendingRes,
        activeProductsRes,
        lowStockRes,
        rentalStatsRes,
        recentRentalsRes
      ] = await Promise.all([
        // 1. All paid order items for revenue & order count
        supabase
          .from('order_items')
          .select('order_id, quantity, unit_price, orders!order_items_order_id_fkey!inner(status)')
          .eq('seller_id', uid)
          .neq('orders.status', 'cancelled')
          .neq('orders.status', 'pending'),

        // 2. Top 5 recent orders awaiting confirmation or shipment
        supabase
          .from('order_items')
          .select(`
            id,
            order_id,
            quantity,
            unit_price,
            fulfillment_status,
            created_at,
            orders!order_items_order_id_fkey!inner ( status, shipping_details ),
            items!order_items_item_id_fkey ( name, images )
          `)
          .eq('seller_id', uid)
          .in('fulfillment_status', ['pending', 'confirmed'])
          .neq('orders.status', 'cancelled')
          .neq('orders.status', 'pending')
          .order('created_at', { ascending: false })
          .limit(5),

        // 3. Active published products count
        supabase
          .from('items')
          .select('item_id', { count: 'exact', head: true })
          .eq('seller_id', uid)
          .eq('published', true),

        // 4. Low-stock items (qty_in_store <= 5)
        supabase
          .from('items')
          .select('item_id, name, qty_in_store, price, images')
          .eq('seller_id', uid)
          .lte('qty_in_store', 5)
          .order('qty_in_store', { ascending: true })
          .limit(5),
        supabase
          .from('rental_bookings')
          .select('id, status, payment_status, total_amount')
          .eq('seller_id', uid),
        supabase
          .from('rental_bookings')
          .select(
            'id, booking_code, start_at, end_at, total_amount, status, payment_status, rental_listings(title, images)'
          )
          .eq('seller_id', uid)
          .in('status', ['pending', 'confirmed', 'active'])
          .order('start_at', { ascending: true })
          .limit(5)
      ])

      const paidRows = paidItemsRes.data ?? []
      const retailRevenue = paidRows.reduce(
        (sum, row) => sum + Number(row.unit_price ?? 0) * Number(row.quantity ?? 1),
        0
      )
      const uniqueOrderIds = new Set(paidRows.map(r => r.order_id))
      const allRentals = rentalStatsRes.data ?? []

      const paidRentalRevenue = allRentals
        .filter(r => r.payment_status === 'paid')
        .reduce((sum, r) => sum + Number(r.total_amount ?? 0), 0)

      const activeRentalsCount = allRentals.filter(r => r.status === 'active').length
      const pendingRentalsCount = allRentals.filter(r => r.status === 'pending').length
      const recentRentals = (recentRentalsRes.data ?? []) as unknown as DashboardRentalPreview[]

      const recentOrdersToFulfill: DashboardOrderPreview[] = (pendingRes.data ?? []).map(row => {
        const orderObj = row.orders as unknown as {
          shipping_details?: Record<string, unknown> | null
        } | null
        const itemObj = row.items as unknown as {
          name?: string
          images?: string[] | null
        } | null
        const ship = orderObj?.shipping_details ?? {}

        return {
          id: row.id,
          order_id: row.order_id,
          quantity: row.quantity,
          unit_price: row.unit_price,
          fulfillment_status: row.fulfillment_status,
          created_at: row.created_at,
          item_name: itemObj?.name || 'Product',
          item_image: Array.isArray(itemObj?.images) ? (itemObj.images[0] ?? null) : null,
          customer_name:
            typeof ship.full_name === 'string' && ship.full_name.trim()
              ? ship.full_name
              : typeof ship.fullName === 'string' && ship.fullName.trim()
                ? ship.fullName
                : 'Customer',
          customer_state: typeof ship.state === 'string' && ship.state.trim() ? ship.state : 'Lagos'
        }
      })

      return {
        totalRevenue: retailRevenue + paidRentalRevenue,
        retailRevenue,
        paidOrdersCount: uniqueOrderIds.size,
        pendingFulfillmentCount: recentOrdersToFulfill.length,
        activeProductsCount: activeProductsRes.count ?? 0,
        recentOrdersToFulfill,
        lowStockItems: lowStockRes.data ?? [],
        paidRentalRevenue,
        activeRentalsCount,
        pendingRentalsCount,
        recentRentals
      }
    },
    {
      default: () => EMPTY_SUMMARY,
      watch: [sellerId]
    }
  )

  return {
    summary,
    status,
    error,
    refresh
  }
}
