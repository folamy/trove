import { serverSupabaseServiceRole } from '#supabase/server'

type VehicleTier = 'bicycle' | 'motorcycle' | 'tricycle' | 'van'

interface LogisticsQuoteBody {
  vertical: 'kitchen' | 'retail_express'
  sellerId: string
  dropoffLat?: number | null
  dropoffLng?: number | null
  dropoffAddress?: string | null
  dropoffCity?: string | null
  dropoffState?: string | null
  requiredVehicle?: VehicleTier
  totalWeightKg?: number
}

function resolveVehicleTier(requested?: VehicleTier, totalWeightKg = 1): VehicleTier {
  if (requested === 'van' || totalWeightKg > 120) {
    return 'van'
  }
  if (requested === 'tricycle' || totalWeightKg > 15) {
    return 'tricycle'
  }
  return requested || 'motorcycle'
}

function isInsideNigeria(lat: number | null | undefined, lng: number | null | undefined): boolean {
  if (lat == null || lng == null) {
    return false
  }
  return lat >= 4 && lat <= 14 && lng >= 2.5 && lng <= 15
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
        'kitchen_base_fee_ngn, kitchen_base_km, kitchen_per_km_ngn, kitchen_express_surcharge_ngn, kitchen_delivery_fee_ngn, retail_express_base_ngn, retail_express_per_km_ngn, delivery_express_surcharge_ngn, delivery_tricycle_surcharge_ngn, delivery_van_surcharge_ngn'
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
  const effectiveVehicle =
    vertical === 'kitchen'
      ? 'motorcycle'
      : resolveVehicleTier(body.requiredVehicle, Number(body.totalWeightKg ?? 1))

  const firstMilePickupFee = vertical === 'kitchen' ? 500 : 800

  const baseFee =
    vertical === 'kitchen'
      ? Number(settings?.kitchen_base_fee_ngn ?? 1000)
      : Number(settings?.retail_express_base_ngn ?? 1500)

  const basePerKm =
    vertical === 'kitchen'
      ? Number(settings?.kitchen_per_km_ngn ?? 150)
      : Number(settings?.retail_express_per_km_ngn ?? 120)

  // Scale per-km fuel rate for heavy-load vehicles
  const perKmMultiplier =
    effectiveVehicle === 'van' ? 1.8 : effectiveVehicle === 'tricycle' ? 1.3 : 1
  const perKmRate = Math.round(basePerKm * perKmMultiplier)

  const expressSurcharge =
    vertical === 'kitchen'
      ? Number(settings?.kitchen_express_surcharge_ngn ?? 1000)
      : Number(settings?.delivery_express_surcharge_ngn ?? 2000)

  const vehicleSurcharge =
    effectiveVehicle === 'van'
      ? Number(settings?.delivery_van_surcharge_ngn ?? 10_000)
      : effectiveVehicle === 'tricycle'
        ? Number(settings?.delivery_tricycle_surcharge_ngn ?? 3500)
        : 0

  const maxRadiusKm = Number(seller.max_delivery_km ?? 25)

  // 1. Resolve Pickup Coordinates
  let pickupLat = isInsideNigeria(seller.latitude, seller.longitude) ? seller.latitude : null
  let pickupLng = isInsideNigeria(seller.latitude, seller.longitude) ? seller.longitude : null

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

  // 2. Resolve Dropoff Coordinates (Ignore non-Nigerian device GPS pins)
  let dropoffLat = isInsideNigeria(body.dropoffLat, body.dropoffLng) ? body.dropoffLat! : null
  let dropoffLng = isInsideNigeria(body.dropoffLat, body.dropoffLng) ? body.dropoffLng! : null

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

  if (pickupLat == null || pickupLng == null || dropoffLat == null || dropoffLng == null) {
    const fallbackBase =
      vertical === 'kitchen'
        ? Number(settings?.kitchen_delivery_fee_ngn ?? 1500)
        : Number(settings?.retail_express_base_ngn ?? 1500)
    const standardFee = fallbackBase + firstMilePickupFee + vehicleSurcharge
    return {
      distanceKm: null,
      durationMinutes: null,
      withinRadius: true,
      maxRadiusKm,
      requiredVehicle: effectiveVehicle,
      vehicleSurcharge,
      firstMilePickupFee,
      standardFee,
      expressFee: standardFee + expressSurcharge,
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
  const standardFee =
    Math.round((firstMilePickupFee + baseFee + extraKm * perKmRate + vehicleSurcharge) / 50) * 50
  const expressFee = standardFee + expressSurcharge
  const withinRadius = vertical === 'kitchen' ? distanceKm <= maxRadiusKm : true

  return {
    distanceKm,
    durationMinutes,
    withinRadius,
    maxRadiusKm,
    requiredVehicle: effectiveVehicle,
    vehicleSurcharge,
    firstMilePickupFee,
    standardFee,
    expressFee,
    pickupCoords: { lat: pickupLat, lng: pickupLng },
    dropoffCoords: { lat: dropoffLat, lng: dropoffLng },
    source
  }
})
