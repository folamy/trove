import type { PackagingOption } from '../../shared/utils/kitchen'

export interface SelectedModifierEntry {
  groupId: string
  groupTitle: string
  choiceId: string
  name: string
  unitPrice: number
  quantity: number
}

export interface KitchenBagItem {
  bagKey: string
  dishId: string
  sellerId: string
  kitchenName: string
  kitchenState: string | null
  kitchenCity: string | null
  name: string
  image: string
  orderType: 'instant' | 'preorder'
  quantity: number
  unitPrice: number
  selectedModifiers: SelectedModifierEntry[]
  selectedPackaging: PackagingOption | null
  packagingFee: number
  specialInstructions: string
}

const STORAGE_KEY = 'trove_kitchen_bag_v1'
let isClientHydrated = false
let isClientWatcherRegistered = false

function loadStoredBag(): KitchenBagItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return parsed
      }
    }
  } catch {
    // Ignore malformed storage
  }
  return []
}

function saveStoredBag(items: KitchenBagItem[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  } catch {
    // Ignore quota errors
  }
}

export function useKitchenBag() {
  const bag = useState<KitchenBagItem[]>('trove-kitchen-bag', () => [])

  if (import.meta.client) {
    const nuxtApp = useNuxtApp()

    const syncFromStorage = () => {
      if (!isClientHydrated) {
        isClientHydrated = true
        const stored = loadStoredBag()
        if (stored.length > 0 && bag.value.length === 0) {
          bag.value = stored
        }
      }
    }

    if (nuxtApp.isHydrating) {
      onMounted(syncFromStorage)
    } else {
      syncFromStorage()
    }

    if (!isClientWatcherRegistered) {
      isClientWatcherRegistered = true
      watch(
        bag,
        next => {
          if (isClientHydrated) {
            saveStoredBag(next)
          }
        },
        { deep: true }
      )
    }
  }

  const bagItemCount = computed(() => bag.value.reduce((sum, i) => sum + i.quantity, 0))
  const bagTotalAmount = computed(() =>
    bag.value.reduce((sum, i) => sum + i.unitPrice * i.quantity + i.packagingFee, 0)
  )

  function removeBagItem(bagKey: string) {
    const next = bag.value.filter(i => i.bagKey !== bagKey)
    bag.value = next
    if (import.meta.client) {
      saveStoredBag(next)
    }
  }

  function clearBag() {
    bag.value = []
    if (import.meta.client) {
      localStorage.removeItem(STORAGE_KEY)
    }
  }

  return {
    kitchenBag: bag,
    bagItemCount,
    bagTotalAmount,
    removeBagItem,
    clearBag
  }
}
