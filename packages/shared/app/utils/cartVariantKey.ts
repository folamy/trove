// packages/shared/app/utils/cartVariantKey.ts
export interface ParsedCartKey {
  itemId: string
  color: string
  size: string
}

export function makeCartEntryKey(
  itemId: string,
  color?: string | null,
  size?: string | null
): string {
  const c = (color ?? '').trim()
  const s = (size ?? '').trim()
  if (!c && !s) {
    return itemId
  }
  return `${itemId}::${encodeURIComponent(c)}::${encodeURIComponent(s)}`
}

export function parseCartEntryKey(key: string): ParsedCartKey {
  const [itemId = '', rawColor = '', rawSize = ''] = key.split('::')
  return {
    itemId,
    color: decodeURIComponent(rawColor),
    size: decodeURIComponent(rawSize)
  }
}
