<script setup lang="ts">
interface PlaceSuggestion {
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

const {
  city = '',
  state = '',
  placeholder = ''
} = defineProps<{
  city?: string
  state?: string
  placeholder?: string
}>()

const modelValue = defineModel<string>({ default: '' })

const emit = defineEmits<{
  'select-coords': [coords: { lat: number; lng: number; label: string }]
}>()

const config = useRuntimeConfig()

const PHOTON_API = ['https://', 'photon.komoot.io', '/api'].join('')

const containerRef = ref<HTMLElement | null>(null)
const suggestions = ref<PlaceSuggestion[]>([])
const isSearching = ref(false)
const dropdownOpen = ref(false)
let debounceTimer: ReturnType<typeof setTimeout> | null = null
let activeAbort: AbortController | null = null

async function fetchDirectPhoton(q: string, signal: AbortSignal): Promise<PlaceSuggestion[]> {
  const searchText = [q, state, 'Nigeria'].filter(Boolean).join(', ')
  const res = await $fetch<PhotonResponse>(PHOTON_API, {
    signal,
    timeout: 4500,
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
      return {
        placeId: String(p.osm_id ?? `photon-${idx}`),
        displayName: [...parts, 'Nigeria'].join(', '),
        shortLabel: parts.slice(0, 3).join(', ') || searchText,
        lat,
        lng
      }
    })
    .filter(s => Number.isFinite(s.lat) && Number.isFinite(s.lng) && s.lat >= 4 && s.lat <= 14)
}

async function searchPlaces(raw: string) {
  const q = raw.trim()
  if (q.length < 3) {
    activeAbort?.abort()
    suggestions.value = []
    dropdownOpen.value = false
    isSearching.value = false
    return
  }

  activeAbort?.abort()
  const controller = new AbortController()
  activeAbort = controller
  isSearching.value = true

  try {
    const quoteEndpoint = useApiUrl('/api/logistics/quote')

    let hits: PlaceSuggestion[] = []

    try {
      const results = await $fetch<PlaceSuggestion[]>(quoteEndpoint, {
        signal: controller.signal,
        timeout: 4000,
        query: {
          q,
          city: city || '',
          state: state || ''
        }
      })
      if (Array.isArray(results)) {
        hits = results
      }
    } catch {
      // Fall through to direct Photon CORS lookup if server route isn't reachable/deployed yet
    }

    if (hits.length === 0 && !controller.signal.aborted) {
      hits = await fetchDirectPhoton(q, controller.signal)
    }

    if (controller.signal.aborted) {
      return
    }

    suggestions.value = hits
    dropdownOpen.value = hits.length > 0
  } catch {
    if (!controller.signal.aborted) {
      suggestions.value = []
      dropdownOpen.value = false
    }
  } finally {
    if (activeAbort === controller) {
      isSearching.value = false
    }
  }
}

function handleInput(val: string) {
  modelValue.value = val
  if (debounceTimer) {
    clearTimeout(debounceTimer)
  }
  debounceTimer = setTimeout(() => {
    void searchPlaces(val)
  }, 350)
}

function handleClear() {
  activeAbort?.abort()
  modelValue.value = ''
  suggestions.value = []
  dropdownOpen.value = false
  isSearching.value = false
}

function chooseSuggestion(item: PlaceSuggestion) {
  modelValue.value = item.shortLabel
  emit('select-coords', {
    lat: Number(item.lat.toFixed(6)),
    lng: Number(item.lng.toFixed(6)),
    label: item.shortLabel
  })
  dropdownOpen.value = false
}

function handleOutsideClick(event: MouseEvent) {
  if (containerRef.value && !containerRef.value.contains(event.target as Node)) {
    dropdownOpen.value = false
  }
}

onMounted(() => {
  globalThis.document.addEventListener('click', handleOutsideClick)
})

onBeforeUnmount(() => {
  activeAbort?.abort()
  if (debounceTimer) {
    clearTimeout(debounceTimer)
  }
  globalThis.document.removeEventListener('click', handleOutsideClick)
})
</script>

<template>
  <div ref="containerRef" class="relative w-full">
    <UInput
      :model-value="modelValue"
      size="lg"
      icon="i-mdi-map-search-outline"
      :loading="isSearching"
      :placeholder="placeholder || 'Type street, bus stop, or estate (e.g. Abule Egba)...'"
      class="w-full"
      @update:model-value="handleInput"
      @focus="suggestions.length > 0 && (dropdownOpen = true)"
      @keydown.escape="dropdownOpen = false"
    >
      <template v-if="modelValue?.length" #trailing>
        <UButton
          type="button"
          color="neutral"
          variant="ghost"
          size="xs"
          icon="i-mdi-close"
          aria-label="Clear address"
          @click="handleClear"
        />
      </template>
    </UInput>

    <div
      v-if="dropdownOpen && suggestions.length > 0"
      class="absolute inset-x-0 top-full z-50 mt-1.5 max-h-64 overflow-y-auto rounded-2xl border border-default bg-default p-1.5 shadow-2xl"
    >
      <div
        v-for="item in suggestions"
        :key="item.placeId"
        role="button"
        tabindex="0"
        class="grid w-full cursor-pointer grid-cols-[1.125rem_minmax(0,1fr)] items-start gap-2.5 rounded-xl p-2.5 text-left transition active:bg-elevated hover:bg-elevated/70"
        @click="chooseSuggestion(item)"
        @keydown.enter.prevent="chooseSuggestion(item)"
      >
        <UIcon name="i-mdi-map-marker-check-outline" class="mt-0.5 size-4.5 text-primary" />
        <div class="min-w-0">
          <div class="truncate text-xs font-extrabold text-highlighted">
            {{ item.shortLabel }}
          </div>
          <div class="line-clamp-2 text-[11px] leading-snug text-muted">
            {{ item.displayName }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
