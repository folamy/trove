export function applyItemDiscount(price: number, discountPercent?: number | null): number {
  const base = Number(price ?? 0)
  const pct = Number(discountPercent ?? 0)
  if (pct <= 0 || pct >= 100) {
    return base
  }
  return Math.round(base * (1 - pct / 100))
}

export function getItemPricingDisplay(item: {
  price: number | null
  min_price?: number | null
  max_price?: number | null
  discount_percent?: number | null
}) {
  const pct = Math.round(Number(item.discount_percent ?? 0))
  const hasDiscount = pct > 0 && pct < 100

  const rawMin = Number(item.min_price ?? item.price ?? 0)
  const rawMax = Number(item.max_price ?? item.price ?? 0)

  const finalMin = applyItemDiscount(rawMin, pct)
  const finalMax = applyItemDiscount(rawMax, pct)

  const originalFormatted =
    rawMax > rawMin
      ? `${usePriceFormatter(rawMin)} – ${usePriceFormatter(rawMax)}`
      : usePriceFormatter(rawMin)

  const finalFormatted =
    finalMax > finalMin
      ? `${usePriceFormatter(finalMin)} – ${usePriceFormatter(finalMax)}`
      : usePriceFormatter(finalMin)

  return {
    hasDiscount,
    discountPercent: pct,
    originalFormatted, // Actual price before discount (strikethrough)
    finalFormatted // Discounted price shoppers pay
  }
}
