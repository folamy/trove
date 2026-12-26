export interface OrderModifierEntry {
  groupTitle: string
  name: string
  quantity?: number
  price?: number
}

export function groupKitchenModifiers(
  raw: unknown
): { title: string; items: OrderModifierEntry[] }[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return []
  }

  const grouped = new Map<string, OrderModifierEntry[]>()
  for (const mod of raw as OrderModifierEntry[]) {
    const title = mod.groupTitle || 'Choices'
    const list = grouped.get(title) ?? []
    list.push(mod)
    grouped.set(title, list)
  }

  return [...grouped.entries()].map(([title, items]) => ({ title, items }))
}
