const SPONSORED_ITEM_SELECT = `
  *,
  categories ( name ),
  sub_categories ( name ),
  group_categories ( name ),
  sellers!fk_items_seller_profile (
    id,
    business_name,
    slug,
    logo_url,
    is_verified,
    state,
    last_sign_in
  )
` as const

const SPONSORED_DISH_SELECT = `
  *,
  sellers (
    id,
    business_name,
    slug,
    logo_url,
    is_verified,
    state,
    city,
    kitchen_is_open,
    packaging_options
  )
` as const

export interface SponsoredKitchenDishWithSeller {
  id: string
  seller_id: string
  name: string
  slug: string
  description: string | null
  category: string
  order_type: string
  price: number
  discount_percent: number
  prep_minutes: number
  preorder_notice_hours: number
  min_order_qty: number
  requires_packaging: boolean
  modifier_groups: ModifierGroup[] | null
  images: string[] | null
  is_available: boolean
  sellers: {
    id: string
    business_name: string
    slug: string
    logo_url: string | null
    is_verified: boolean
    state: string | null
    city: string | null
    kitchen_is_open: boolean
    packaging_options: PackagingOption[] | null
  } | null
}

export interface ActiveSponsoredItemAd {
  adId: string
  tier: 'standard' | 'featured'
  item: ItemDetailWithSeller
}

export interface ActiveSponsoredRentalAd {
  adId: string
  tier: 'standard' | 'featured'
  rental: RentalListingWithHost
}

export interface ActiveSponsoredDishAd {
  adId: string
  tier: 'standard' | 'featured'
  dish: SponsoredKitchenDishWithSeller
}

export function useSponsoredAds() {
  const client = useSupabaseClient<Database>()

  async function fetchActiveSponsoredAds(options?: { featuredOnly?: boolean }) {
    const nowIso = new Date().toISOString()

    let adQuery = client
      .from('sponsored_ads')
      .select('id, target_type, item_id, rental_id, kitchen_item_id, tier')
      .eq('status', 'active')
      .gt('ends_at', nowIso)
      .order('tier', { ascending: true })
      .order('created_at', { ascending: false })
      .limit(30)

    if (options?.featuredOnly) {
      adQuery = adQuery.eq('tier', 'featured')
    }

    const { data: ads } = await adQuery
    const activeAds = ads ?? []

    const itemIds = [
      ...new Set(activeAds.filter(a => a.target_type === 'item' && a.item_id).map(a => a.item_id!))
    ]
    const rentalIds = [
      ...new Set(
        activeAds.filter(a => a.target_type === 'rental' && a.rental_id).map(a => a.rental_id!)
      )
    ]
    const kitchenItemIds = [
      ...new Set(
        activeAds
          .filter(a => a.target_type === 'kitchen' && a.kitchen_item_id)
          .map(a => a.kitchen_item_id!)
      )
    ]

    const [itemsRes, rentalsRes, dishesRes] = await Promise.all([
      itemIds.length > 0
        ? client
            .from('items')
            .select(SPONSORED_ITEM_SELECT)
            .in('item_id', itemIds)
            .eq('published', true)
            .gt('qty_in_store', 0)
        : Promise.resolve({ data: [] }),
      rentalIds.length > 0
        ? client
            .from('rental_listings')
            .select('*, sellers ( id, business_name, slug, logo_url, is_verified, state )')
            .in('id', rentalIds)
            .eq('published', true)
        : Promise.resolve({ data: [] }),
      kitchenItemIds.length > 0
        ? client
            .from('kitchen_menu_items')
            .select(SPONSORED_DISH_SELECT)
            .in('id', kitchenItemIds)
            .eq('published', true)
        : Promise.resolve({ data: [] })
    ])

    const itemsMap = new Map(
      ((itemsRes.data as unknown as ItemDetailWithSeller[]) ?? []).map(i => [i.item_id, i])
    )
    const rentalsMap = new Map(
      ((rentalsRes.data as unknown as RentalListingWithHost[]) ?? []).map(r => [r.id, r])
    )
    const dishesMap = new Map(
      ((dishesRes.data as unknown as SponsoredKitchenDishWithSeller[]) ?? [])
        .filter(d => d.sellers !== null)
        .map(d => [d.id, d])
    )

    const sponsoredItems: ActiveSponsoredItemAd[] = []
    const sponsoredRentals: ActiveSponsoredRentalAd[] = []
    const sponsoredDishes: ActiveSponsoredDishAd[] = []

    for (const ad of activeAds) {
      if (ad.target_type === 'item' && ad.item_id) {
        const item = itemsMap.get(ad.item_id)
        if (item) {
          sponsoredItems.push({
            adId: ad.id,
            tier: ad.tier === 'featured' ? 'featured' : 'standard',
            item
          })
        }
      } else if (ad.target_type === 'rental' && ad.rental_id) {
        const rental = rentalsMap.get(ad.rental_id)
        if (rental) {
          sponsoredRentals.push({
            adId: ad.id,
            tier: ad.tier === 'featured' ? 'featured' : 'standard',
            rental
          })
        }
      } else if (ad.target_type === 'kitchen' && ad.kitchen_item_id) {
        const dish = dishesMap.get(ad.kitchen_item_id)
        if (dish) {
          sponsoredDishes.push({
            adId: ad.id,
            tier: ad.tier === 'featured' ? 'featured' : 'standard',
            dish
          })
        }
      }
    }

    return { sponsoredItems, sponsoredRentals, sponsoredDishes }
  }

  function trackAdClick(adId: string) {
    if (!import.meta.client || !adId) {
      return
    }
    // oxlint-disable-next-line promise/prefer-await-to-then
    client.rpc('record_sponsored_ad_click', { p_ad_id: adId }).then(() => {})
  }

  return {
    fetchActiveSponsoredAds,
    trackAdClick
  }
}
