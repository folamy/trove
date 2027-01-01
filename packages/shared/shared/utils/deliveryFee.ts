export type DeliverySpeed = 'standard' | 'express'

export interface TroveDeliveryRates {
  sameCityNgn: number
  sameStateNgn: number
  interstateNgn: number
  expressSurchargeNgn: number
  freeThresholdNgn: number
}

export interface SellerPackageInput {
  sellerId: string
  sellerState?: string | null
  sellerCity?: string | null
  subtotal: number
}

export interface DeliveryQuoteResult {
  totalDeliveryFee: number
  perSeller: {
    sellerId: string
    zone: 'free' | 'same_city' | 'same_state' | 'interstate'
    speed: DeliverySpeed
    label: string
    fee: number
  }[]
}

function norm(val: string | null | undefined): string {
  return (
    String(val ?? '')
      .trim()
      .toLowerCase()
      // oxlint-disable-next-line prefer-named-capture-group
      .replace(/\b(local government area|local government|l\.?g\.?a\.?|municipal|area)\b/g, '')
      .replace(/[^a-z0-9]/g, '')
  )
}

// oxlint-disable-next-line max-params
export function calculateTroveDeliveryFee(
  packages: SellerPackageInput[],
  destination: { state?: string | null; city?: string | null },
  rates: TroveDeliveryRates,
  speed: DeliverySpeed = 'standard'
): DeliveryQuoteResult {
  const destState = norm(destination.state)
  const destCity = norm(destination.city)
  const expressAddon =
    speed === 'express' ? Math.max(0, Number(rates.expressSurchargeNgn ?? 2000)) : 0

  let totalDeliveryFee = 0
  const perSeller: DeliveryQuoteResult['perSeller'] = []

  for (const pkg of packages) {
    const originState = norm(pkg.sellerState)
    const originCity = norm(pkg.sellerCity)
    const qualifiesFreeStandard =
      rates.freeThresholdNgn > 0 && pkg.subtotal >= rates.freeThresholdNgn

    if (qualifiesFreeStandard) {
      const fee = expressAddon
      totalDeliveryFee += fee
      perSeller.push({
        sellerId: pkg.sellerId,
        zone: 'free',
        speed,
        label: speed === 'express' ? 'Express Priority Delivery' : 'Free Trove Delivery',
        fee
      })
    } else if (destState && originState && destState === originState) {
      if (destCity && originCity && destCity === originCity) {
        const fee = Number(rates.sameCityNgn ?? 1500) + expressAddon
        totalDeliveryFee += fee
        perSeller.push({
          sellerId: pkg.sellerId,
          zone: 'same_city',
          speed,
          label: speed === 'express' ? 'Same-City Urgent Express' : 'Same-City Delivery',
          fee
        })
      } else {
        const fee = Number(rates.sameStateNgn ?? 2500) + expressAddon
        totalDeliveryFee += fee
        perSeller.push({
          sellerId: pkg.sellerId,
          zone: 'same_state',
          speed,
          label: speed === 'express' ? 'Intra-State Urgent Express' : 'Intra-State Delivery',
          fee
        })
      }
    } else {
      const fee = Number(rates.interstateNgn ?? 4000) + expressAddon
      totalDeliveryFee += fee
      perSeller.push({
        sellerId: pkg.sellerId,
        zone: 'interstate',
        speed,
        label: speed === 'express' ? 'Interstate Next-Flight Express' : 'Interstate Logistics',
        fee
      })
    }
  }

  return { totalDeliveryFee, perSeller }
}
