export const ITEM_CONDITIONS = [
  {
    label: 'Brand New',
    value: 'new',
    color: 'success' as const,
    icon: 'i-mdi-sparkles'
  },
  {
    label: 'Fairly Used',
    value: 'fairly_used',
    color: 'warning' as const,
    icon: 'i-mdi-handshake-outline'
  },
  {
    label: 'Refurbished',
    value: 'refurbished',
    color: 'info' as const,
    icon: 'i-mdi-wrench-check-outline'
  }
] as const

export type ItemCondition = (typeof ITEM_CONDITIONS)[number]['value']

export function getItemConditionBadge(condition?: string | null) {
  return ITEM_CONDITIONS.find(c => c.value === condition) ?? ITEM_CONDITIONS[0]
}
