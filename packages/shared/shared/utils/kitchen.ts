export interface PackagingOption {
  id: string
  name: string
  price: number
}

export interface ModifierChoice {
  id: string
  name: string
  price: number
}

export interface ModifierGroup {
  id: string
  title: string
  required: boolean
  maxSelect: number
  choices: ModifierChoice[]
}

export const KITCHEN_CATEGORIES = [
  { label: 'Main Meals & Rice', value: 'main_meals', icon: 'i-mdi-rice' },
  { label: 'Swallows & Soups', value: 'swallows_soups', icon: 'i-mdi-pot-steam-outline' },
  { label: 'Grills, Suya & Proteins', value: 'grills_proteins', icon: 'i-mdi-grill-outline' },
  { label: 'Shawarma, Burgers & Fast Food', value: 'fast_food', icon: 'i-mdi-hamburger' },
  { label: 'Small Chops & Pastries', value: 'small_chops', icon: 'i-mdi-food-croissant' },
  { label: 'Cakes & Desserts', value: 'cakes_desserts', icon: 'i-mdi-cake-variant-outline' },
  {
    label: 'Event Platters & Bulk Catering',
    value: 'catering_platters',
    icon: 'i-mdi-silverware-fork-knife'
  },
  { label: 'Drinks, Smoothies & Zobo', value: 'drinks_smoothies', icon: 'i-mdi-cup-outline' }
] as const

export const KITCHEN_ORDER_TYPES = [
  {
    label: 'Instant Meal',
    value: 'instant',
    description: 'Prepared fresh on order & dispatched immediately (15–60 mins)',
    icon: 'i-mdi-lightning-bolt-outline'
  },
  {
    label: 'Pre-Order / Catering',
    value: 'preorder',
    description: 'Scheduled in advance for event trays, cakes, or bulk orders',
    icon: 'i-mdi-calendar-clock-outline'
  }
] as const

export const KITCHEN_ORDER_STATUSES = [
  { label: 'New Order', value: 'received', color: 'warning' },
  { label: 'Preparing in Kitchen', value: 'preparing', color: 'primary' },
  { label: 'Ready for Trove Rider', value: 'ready_for_pickup', color: 'info' },
  { label: 'Out for Delivery', value: 'out_for_delivery', color: 'secondary' },
  { label: 'Delivered', value: 'delivered', color: 'success' },
  { label: 'Cancelled', value: 'cancelled', color: 'error' }
] as const
