import { serverSupabaseServiceRole } from '#supabase/server'

interface LogisticsQuoteBody {
  vertical: 'kitchen' | 'retail_express'
  sellerId: string
  dropoffLat?: number | null
  dropoffLng?: number | null
  dropoffCity?: string | null
  dropoffState?: string | null
}

export default defineEventHandler(async event => {
  const body = await readBody<LogisticsQuoteBody>(event)
  const sellerId = String(body?.sellerId ?? '').trim()
  const vertical = body?.vertical === 'retail_express' ? 'retail_express' : 'kitchen'

  if (!sellerId) {
    throw createError({ statusCode: 400, statusMessage: 'Missing sellerId' })
  }

  const supabase = serverSupabaseServiceRole<Database>(event)

  const [sellerRes, settingsRes] = await Promise.all([
    supabase
      .from('sellers')
      .select('id, latitude, longitude, city, state, max_delivery_km')
      .eq('id', sellerId)
      .maybeSingle(),
    supabase
      .from('platform_settings')
      .select(
        'kitchen_base_fee_ngn, kitchen_base_km, kitchen_per_km_ngn, kitchen_express_surcharge_ngn, kitchen_delivery_fee_ngn, retail_express_base_ngn, retail_express_per_km_ngn'
      )
      .eq('id', 1)
      .maybeSingle()
  ])

  const seller = sellerRes.data
  if (!seller) {
    throw createError({ statusCode: 404, statusMessage: 'Seller not found' })
  }

  const settings = settingsRes.data
  const baseKm = Number(settings?.kitchen_base_km ?? 3)
  const baseFee =
    vertical === 'kitchen'
      ? Number(settings?.kitchen_base_fee_ngn ?? 1000)
      : Number(settings?.retail_express_base_ngn ?? 1500)
  const perKmRate =
    vertical === 'kitchen'
      ? Number(settings?.kitchen_per_km_ngn ?? 150)
      : Number(settings?.retail_express_per_km_ngn ?? 120)
  const expressSurcharge = Number(settings?.kitchen_express_surcharge_ngn ?? 1000)
  const maxRadiusKm = Number(seller.max_delivery_km ?? 25)

  // 1. Resolve Pickup Coordinates (Seller pin -> LGA DB coords -> Nominatim fallback)
  let pickupLat = seller.latitude
  let pickupLng = seller.longitude

  if (pickupLat == null || pickupLng == null) {
    if (seller.city) {
      const { data: lgaRow } = await supabase
        .from('ng_lgas')
        .select('latitude, longitude')
        .ilike('name', seller.city.trim())
        .not('latitude', 'is', null)
        .limit(1)
        .maybeSingle()

      if (lgaRow?.latitude != null && lgaRow?.longitude != null) {
        pickupLat = lgaRow.latitude
        pickupLng = lgaRow.longitude
      }
    }
    if (pickupLat == null || pickupLng == null) {
      const geo = await geocodeNigerianPlace(seller.city, seller.state)
      if (geo) {
        pickupLat = geo.lat
        pickupLng = geo.lng
      }
    }
  }

  // 2. Resolve Dropoff Coordinates (Buyer pin -> LGA DB coords -> Nominatim fallback)
  let dropoffLat = body.dropoffLat ?? null
  let dropoffLng = body.dropoffLng ?? null

  if (dropoffLat == null || dropoffLng == null) {
    if (body.dropoffCity) {
      const { data: lgaRow } = await supabase
        .from('ng_lgas')
        .select('latitude, longitude')
        .ilike('name', body.dropoffCity.trim())
        .not('latitude', 'is', null)
        .limit(1)
        .maybeSingle()

      if (lgaRow?.latitude != null && lgaRow?.longitude != null) {
        dropoffLat = lgaRow.latitude
        dropoffLng = lgaRow.longitude
      }
    }
    if (dropoffLat == null || dropoffLng == null) {
      const geo = await geocodeNigerianPlace(body.dropoffCity, body.dropoffState)
      if (geo) {
        dropoffLat = geo.lat
        dropoffLng = geo.lng
      }
    }
  }

  // If coordinates still cannot be resolved, fall back cleanly to flat fee
  if (pickupLat == null || pickupLng == null || dropoffLat == null || dropoffLng == null) {
    const fallbackFlat = Number(settings?.kitchen_delivery_fee_ngn ?? 1500)
    return {
      distanceKm: null,
      durationMinutes: null,
      withinRadius: true,
      maxRadiusKm,
      standardFee: fallbackFlat,
      expressFee: fallbackFlat + expressSurcharge,
      source: 'flat_fallback' as const
    }
  }

  const { distanceKm, durationMinutes, source } = await getDrivingDistanceKm(
    pickupLat,
    pickupLng,
    dropoffLat,
    dropoffLng
  )

  const extraKm = Math.max(0, distanceKm - baseKm)
  // Round calculated fee to nearest ₦50 for clean pricing
  const standardFee = Math.round((baseFee + extraKm * perKmRate) / 50) * 50
  const expressFee = standardFee + expressSurcharge
  const withinRadius = vertical === 'kitchen' ? distanceKm <= maxRadiusKm : true

  return {
    distanceKm,
    durationMinutes,
    withinRadius,
    maxRadiusKm,
    standardFee,
    expressFee,
    pickupCoords: { lat: pickupLat, lng: pickupLng },
    dropoffCoords: { lat: dropoffLat, lng: dropoffLng },
    source
  }
})
