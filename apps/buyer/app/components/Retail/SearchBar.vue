<script setup lang="ts">
interface SearchSuggestion {
  item_id: string
  name: string
  slug: string
  price: number
  discount_percent: number | null
  images: string[] | null
}

const { placeholder = 'Search products, brands, or gadgets...' } = defineProps<{
  placeholder?: string
}>()

const modelValue = defineModel<string>({ default: '' })

const emit = defineEmits<{
  search: [query: string]
}>()

const supabase = useSupabaseClient<Database>()
const formatPrice = (price: number) => usePriceFormatter(price)

const isOpen = ref(false)
const isSearching = ref(false)
const activeIndex = ref(-1)
const suggestions = ref<SearchSuggestion[]>([])

let debounceTimer: ReturnType<typeof setTimeout> | null = null
let closeTimer: ReturnType<typeof setTimeout> | null = null

watch(modelValue, raw => {
  activeIndex.value = -1

  if (debounceTimer) {
    clearTimeout(debounceTimer)
  }

  const term = raw.trim()
  if (!term) {
    suggestions.value = []
    isOpen.value = false
    emit('search', '')
    return
  }

  debounceTimer = setTimeout(async () => {
    isSearching.value = true
    isOpen.value = true
    try {
      const { data } = await supabase
        .from('items')
        .select('item_id, name, slug, price, discount_percent, images')
        .eq('published', true)
        .ilike('name', `%${term}%`)
        .order('created_at', { ascending: false })
        .limit(8)

      suggestions.value = (data ?? []) as SearchSuggestion[]
    } finally {
      isSearching.value = false
    }
  }, 250)
})

function finalUnitPrice(item: SearchSuggestion): number {
  const base = Number(item.price ?? 0)
  const disc = Number(item.discount_percent ?? 0)
  if (disc > 0 && disc < 100) {
    return Math.round(base * (1 - disc / 100))
  }
  return base
}

function handleFocusIn() {
  if (closeTimer) {
    clearTimeout(closeTimer)
  }
  if (modelValue.value.trim()) {
    isOpen.value = true
  }
}

function handleFocusOut() {
  closeTimer = setTimeout(() => {
    isOpen.value = false
    activeIndex.value = -1
  }, 180)
}

function selectItem(item: SearchSuggestion) {
  isOpen.value = false
  activeIndex.value = -1
  navigateTo(`/${item.slug || item.item_id}`)
}

function submitSearch() {
  const selected = suggestions.value[activeIndex.value]
  if (isOpen.value && selected) {
    selectItem(selected)
    return
  }
  isOpen.value = false
  emit('search', modelValue.value.trim())
}

function clearSearch() {
  modelValue.value = ''
  suggestions.value = []
  isOpen.value = false
  activeIndex.value = -1
  emit('search', '')
}

function handleKeydown(e: KeyboardEvent) {
  if (!isOpen.value || suggestions.value.length === 0) {
    return
  }
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    activeIndex.value = (activeIndex.value + 1) % suggestions.value.length
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    activeIndex.value =
      (activeIndex.value - 1 + suggestions.value.length) % suggestions.value.length
  } else if (e.key === 'Escape') {
    isOpen.value = false
    activeIndex.value = -1
  }
}
</script>

<template>
  <div class="relative w-full" @focusin="handleFocusIn" @focusout="handleFocusOut">
    <form @submit.prevent="submitSearch">
      <UInput
        v-model="modelValue"
        icon="i-mdi-magnify"
        size="lg"
        :placeholder="placeholder"
        :loading="isSearching"
        class="w-full"
        @keydown="handleKeydown"
      >
        <template v-if="modelValue" #trailing>
          <UButton
            type="button"
            color="neutral"
            variant="ghost"
            size="xs"
            icon="i-mdi-close"
            @click="clearSearch"
          />
        </template>
      </UInput>
    </form>

    <!-- Live %like% Suggestions Dropdown -->
    <div
      v-if="isOpen && modelValue.trim()"
      class="absolute top-full right-0 left-0 z-50 mt-2 overflow-hidden rounded-2xl border border-default bg-default shadow-xl"
    >
      <div
        v-if="isSearching && suggestions.length === 0"
        class="p-4 text-center text-xs text-muted"
      >
        Searching products...
      </div>

      <div v-else-if="suggestions.length === 0" class="p-4 text-center text-xs text-muted">
        No products matching "<strong>{{ modelValue.trim() }}</strong>"
      </div>

      <div v-else class="divide-y divide-default">
        <button
          v-for="(item, idx) in suggestions"
          :key="item.item_id"
          type="button"
          class="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition"
          :class="idx === activeIndex ? 'bg-primary/10' : 'hover:bg-muted/50'"
          @mousedown.prevent="selectItem(item)"
        >
          <div class="flex min-w-0 items-center gap-3">
            <img
              :src="item.images?.[0] || '/store/bg-1.jpg'"
              :alt="item.name"
              class="size-10 shrink-0 rounded-lg border border-default object-cover"
            />
            <span class="truncate text-sm font-medium text-highlighted">
              {{ item.name }}
            </span>
          </div>

          <div class="shrink-0 text-right">
            <span class="text-xs font-bold text-primary">
              {{ formatPrice(finalUnitPrice(item)) }}
            </span>
            <span
              v-if="item.discount_percent && item.discount_percent > 0"
              class="ml-1.5 text-[11px] text-dimmed line-through"
            >
              {{ formatPrice(Number(item.price)) }}
            </span>
          </div>
        </button>

        <button
          type="button"
          class="flex w-full items-center justify-center gap-1.5 bg-muted/30 px-4 py-2.5 text-xs font-bold text-primary transition hover:bg-muted/60"
          @mousedown.prevent="submitSearch"
        >
          <span>See all results for "{{ modelValue.trim() }}"</span>
          <UIcon name="i-mdi-arrow-right" class="size-3.5" />
        </button>
      </div>
    </div>
  </div>
</template>
