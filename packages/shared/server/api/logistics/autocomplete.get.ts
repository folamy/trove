interface PlaceResult {
  placeId: string
  displayName: string
  shortLabel: string
  lat: number
  lng: number
}

interface PhotonResponse {
  features?: {
    geometry?: { coordinates?: [number, number] }
    properties?: {
      osm_id?: number | string
      name?: string
      street?: string
      locality?: string
      district?: string
      city?: string
      state?: string
      countrycode?: string
    }
  }[]
}

interface NominatimRow {
  place_id: number | string
  display_name: string
  lat: string
  lon: string
}

const PHOTON_API = 'https://photon.komoot.io/api'
const NOMINATIM_API = 'https://nominatim.openstreetmap.org/search'

async function searchPhoton(searchText: string): Promise<PlaceResult[]> {
  const res = await $fetch<PhotonResponse>(PHOTON_API, {
    timeout: 3500,
    query: {
      q: searchText,
      limit: 6,
      lang: 'en',
      lat: 6.5244,
      lon: 3.3792
    }
  })

  return (res?.features ?? [])
    .filter(f => {
      const cc = String(f.properties?.countrycode ?? '').toUpperCase()
      return !cc || cc === 'NG'
    })
    .map((f, idx) => {
      const coords = f.geometry?.coordinates ?? [0, 0]
      const lng = Number(coords[0])
      const lat = Number(coords[1])
      const p = f.properties ?? {}
      const parts = [p.name, p.street, p.locality || p.district, p.city, p.state].filter(
        (v, i, arr): v is string => Boolean(v) && arr.indexOf(v) === i
      )
      const shortLabel = parts.slice(0, 3).join(', ') || searchText
      const displayName = [...parts, 'Nigeria'].join(', ')
      return {
        placeId: String(p.osm_id ?? `photon-${idx}`),
        displayName,
        shortLabel,
        lat,
        lng
      }
    })
    .filter(s => Number.isFinite(s.lat) && Number.isFinite(s.lng) && s.lat >= 4 && s.lat <= 14)
}

async function searchNominatim(searchText: string): Promise<PlaceResult[]> {
  const rows = await $fetch<NominatimRow[]>(NOMINATIM_API, {
    headers: {
      'User-Agent': 'TroveMarketplace/1.0 (https://vercel.app)'
    },
    timeout: 3500,
    query: {
      q: searchText,
      format: 'jsonv2',
      countrycodes: 'ng',
      limit: 5
    }
  })

  return (rows ?? [])
    .map(r => {
      const lat = Number(r.lat)
      const lng = Number(r.lon)
      const parts = r.display_name.split(',').map(p => p.trim())
      return {
        placeId: String(r.place_id),
        displayName: r.display_name,
        shortLabel: parts.slice(0, 3).join(', '),
        lat,
        lng
      }
    })
    .filter(s => Number.isFinite(s.lat) && Number.isFinite(s.lng))
}

function readQueryString(val: unknown): string {
  if (typeof val === 'string') {
    return val.trim()
  }
  if (Array.isArray(val) && typeof val[0] === 'string') {
    return val[0].trim()
  }
  return ''
}

export default defineEventHandler(async event => {
  const query = getQuery(event)
  const q = readQueryString(query?.q)
  const city = readQueryString(query?.city ?? '')
  const state = readQueryString(query?.state ?? '')

  if (q.length < 3) {
    return []
  }

  const stateQuery = [q, state, 'Nigeria'].filter(Boolean).join(', ')
  const narrowQuery = [q, city, state, 'Nigeria'].filter(Boolean).join(', ')

  try {
    let hits = await searchPhoton(stateQuery)
    if (hits.length === 0 && city) {
      hits = await searchPhoton(narrowQuery)
    }
    if (hits.length > 0) {
      return hits
    }
  } catch (error) {
    console.warn('[autocomplete] Photon failed, falling back to Nominatim:', error)
  }

  try {
    let hits = await searchNominatim(narrowQuery)
    if (hits.length === 0 && city) {
      hits = await searchNominatim(stateQuery)
    }
    return hits
  } catch (error) {
    console.error('[autocomplete] Nominatim failed:', error)
    return []
  }
})
