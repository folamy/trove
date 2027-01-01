<script setup lang="ts">
interface PlaceSuggestion {
  placeId: string
  displayName: string
  shortLabel: string
  lat: number
  lng: number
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

const containerRef = ref<HTMLElement | null>(null)
const suggestions = ref<PlaceSuggestion[]>([])
const isSearching = ref(false)
const dropdownOpen = ref(false)
let debounceTimer: ReturnType<typeof setTimeout> | null = null

async function searchPlaces(raw: string) {
  const q = raw.trim()
  if (q.length < 3) {
    suggestions.value = []
    dropdownOpen.value = false
    return
  }

  isSearching.value = true
  try {
    const results = await $fetch<PlaceSuggestion[]>('/api/logistics/autocomplete', {
      query: {
        q,
        city: city || '',
        state: state || ''
      }
    })
    suggestions.value = results ?? []
    dropdownOpen.value = suggestions.value.length > 0
  } catch {
    suggestions.value = []
  } finally {
    isSearching.value = false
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
  modelValue.value = ''
  suggestions.value = []
  dropdownOpen.value = false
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
      class="absolute inset-x-0 top-full z-50 mt-1.5 max-h-60 overflow-y-auto rounded-2xl border border-default bg-default p-1.5 shadow-xl"
    >
      <button
        v-for="item in suggestions"
        :key="item.placeId"
        type="button"
        class="flex w-full cursor-pointer items-start gap-2.5 rounded-xl p-2.5 text-left transition hover:bg-elevated/70"
        @click="chooseSuggestion(item)"
      >
        <UIcon name="i-mdi-map-marker-check-outline" class="mt-0.5 size-4 shrink-0 text-primary" />
        <div class="min-w-0 flex-1">
          <div class="truncate text-xs font-extrabold text-highlighted">
            {{ item.shortLabel }}
          </div>
          <div class="truncate text-[11px] text-muted">{{ item.displayName }}</div>
        </div>
      </button>
    </div>
  </div>
</template>
