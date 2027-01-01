// oxlint-disable max-params
const EARTH_RADIUS_KM = 6371
const OSRM_DRIVING_BASE = 'https://router.project-osrm.org/route/v1/driving/'
const NOMINATIM_SEARCH_API = 'https://nominatim.openstreetmap.org/search'

export function haversineRoadEstimateKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2

  const straightKm = 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)))
  // Multiply by 1.3 road-winding factor for urban Nigerian road networks
  return Math.round(straightKm * 1.3 * 10) / 10
}

export async function getDrivingDistanceKm(
  pickupLat: number,
  pickupLng: number,
  dropoffLat: number,
  dropoffLng: number
): Promise<{ distanceKm: number; durationMinutes: number; source: 'osrm' | 'fallback' }> {
  const fallbackKm = haversineRoadEstimateKm(pickupLat, pickupLng, dropoffLat, dropoffLng)
  const fallbackMins = Math.max(10, Math.round(fallbackKm * 2.2))

  try {
    const url = `${OSRM_DRIVING_BASE}${pickupLng},${pickupLat};${dropoffLng},${dropoffLat}?overview=false`
    const res = await $fetch<{
      code?: string
      routes?: { distance: number; duration: number }[]
    }>(url, { timeout: 3500 })

    const route = res?.routes?.[0]
    if (res?.code === 'Ok' && route && Number.isFinite(route.distance)) {
      const distanceKm = Math.max(0.5, Math.round((route.distance / 1000) * 10) / 10)
      const durationMinutes = Math.max(8, Math.round(route.duration / 60))
      return { distanceKm, durationMinutes, source: 'osrm' }
    }
  } catch {
    // Fall back silently to Haversine road estimate
  }

  return { distanceKm: fallbackKm, durationMinutes: fallbackMins, source: 'fallback' }
}

export async function geocodeNigerianPlace(
  city?: string | null,
  state?: string | null
): Promise<{ lat: number; lng: number } | null> {
  const query = [city, state, 'Nigeria'].filter(Boolean).join(', ').trim()
  if (!query || query === 'Nigeria') {
    return null
  }

  try {
    const results = await $fetch<{ lat: string; lon: string }[]>(NOMINATIM_SEARCH_API, {
      query: { q: query, format: 'json', limit: 1, countrycodes: 'ng' },
      headers: { 'User-Agent': 'TroveMarketplace/1.0' },
      timeout: 3000
    })
    const first = results?.[0]
    if (first?.lat && first?.lon) {
      return { lat: Number(first.lat), lng: Number(first.lon) }
    }
  } catch {
    // Ignore geocoding timeout
  }
  return null
}
