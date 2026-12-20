export type AnalyticsRangeDays = 7 | 30 | 90

export interface SellerAnalyticsData {
  summary: {
    totalRevenue: number
    prevRevenue: number
    totalOrders: number
    prevOrders: number
    unitsSold: number
    avgOrderValue: number
    retailRevenue: number
    rentalRevenue: number
    retailOrders: number
    rentalBookings: number
  }
  trend: {
    date: string
    retailRevenue: number
    rentalRevenue: number
    revenue: number
    orders: number
  }[]

  topProducts: {
    item_id: string
    name: string
    image: string | null
    unitsSold: number
    revenue: number
  }[]
  states: {
    state: string
    orders: number
    units: number
    revenue: number
  }[]
}

const EMPTY_ANALYTICS: SellerAnalyticsData = {
  summary: {
    totalRevenue: 0,
    prevRevenue: 0,
    totalOrders: 0,
    prevOrders: 0,
    unitsSold: 0,
    avgOrderValue: 0,
    retailRevenue: 0,
    rentalRevenue: 0,
    retailOrders: 0,
    rentalBookings: 0
  },
  trend: [],
  topProducts: [],
  states: []
}

export function useSellerAnalytics(days: Ref<AnalyticsRangeDays>) {
  const supabase = useSupabaseClient<Database>()
  const user = useSupabaseUser()

  const sellerId = computed(() => user.value?.sub ?? user.value?.id ?? null)

  const asyncData = useAsyncData<SellerAnalyticsData>(
    `seller-analytics-${days.value}`,
    async () => {
      let uid = sellerId.value
      if (!uid) {
        const { data } = await supabase.auth.getUser()
        uid = data.user?.id ?? null
      }
      if (!uid) {
        return EMPTY_ANALYTICS
      }

      const { data, error } = await supabase.rpc('get_seller_analytics', {
        p_seller_id: uid,
        p_days: days.value
      })

      if (error) {
        console.error('Error loading seller analytics:', error.message)
        return EMPTY_ANALYTICS
      }

      return (data as unknown as SellerAnalyticsData) ?? EMPTY_ANALYTICS
    },
    {
      server: false,
      default: () => EMPTY_ANALYTICS,
      watch: [sellerId, days]
    }
  )

  return asyncData
}
