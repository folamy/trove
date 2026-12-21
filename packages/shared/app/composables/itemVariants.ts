export interface ItemVariant {
  color: string
  size: string
  price: number
  qty: number
}

export function parseItemVariants(raw: unknown): ItemVariant[] {
  if (!Array.isArray(raw)) {
    return []
  }
  return raw
    .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
    .map(v => ({
      color: typeof v.color === 'string' ? v.color.trim() : '',
      size: typeof v.size === 'string' ? v.size.trim() : '',
      price: Number(v.price ?? 0),
      qty: Math.max(0, Math.floor(Number(v.qty ?? 0)))
    }))
}

export function formatItemPriceRange(item: {
  price: number | null
  min_price?: number | null
  max_price?: number | null
}): string {
  const min = Number(item.min_price ?? item.price ?? 0)
  const max = Number(item.max_price ?? item.price ?? 0)

  if (max > min) {
    return `${usePriceFormatter(min)} – ${usePriceFormatter(max)}`
  }
  return usePriceFormatter(min)
}
