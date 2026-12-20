import { serverSupabaseServiceRole, serverSupabaseUser } from '#supabase/server'

export default defineEventHandler(async event => {
  const user = await serverSupabaseUser(event)
  const sellerId = user?.sub ?? user?.id
  if (!sellerId) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  const admin = serverSupabaseServiceRole<Database>(event)

  const [settingsRes, orderItemsRes, itemsRes, rentalsRes, listingsRes, adsRes] = await Promise.all(
    [
      admin
        .from('platform_settings')
        .select('retail_commission_percent, rental_commission_percent')
        .eq('id', 1)
        .maybeSingle(),
      admin
        .from('order_items')
        .select('id, order_id, item_id, quantity, unit_price, subtotal, fulfillment_status')
        .eq('seller_id', sellerId),
      admin.from('items').select('item_id, name, price, qty_in_store').eq('seller_id', sellerId),
      admin
        .from('rental_bookings')
        .select('id, booking_code, listing_id, total_amount, status, payment_status, created_at')
        .eq('seller_id', sellerId),
      admin.from('rental_listings').select('id, title').eq('seller_id', sellerId),
      admin.from('sponsored_ads').select('*').eq('seller_id', sellerId)
    ]
  )

  const retailRate = Number(settingsRes.data?.retail_commission_percent ?? 5)
  const rentalRate = Number(settingsRes.data?.rental_commission_percent ?? 8)

  const rawOrderItems = orderItemsRes.data ?? []
  const orderIds = [...new Set(rawOrderItems.map(oi => oi.order_id).filter(Boolean))]
  const ordersMap = new Map<string, { order_id: string; status: string; created_at: string }>()

  if (orderIds.length > 0) {
    const { data: parentOrders } = await admin
      .from('orders')
      .select('order_id, status, created_at')
      .in('order_id', orderIds)
      .in('status', ['paid', 'processing', 'shipped', 'delivered'])

    for (const o of parentOrders ?? []) {
      ordersMap.set(o.order_id, o)
    }
  }

  const itemNamesMap = new Map((itemsRes.data ?? []).map(i => [i.item_id, i.name]))
  const listingNamesMap = new Map((listingsRes.data ?? []).map(l => [l.id, l.title]))

  const productPerf = new Map<
    string,
    { itemId: string; name: string; unitsSold: number; grossRevenue: number }
  >()
  const monthlyMap = new Map<
    string,
    { month: string; retailGross: number; rentalGross: number; netEarnings: number }
  >()
  const statementRows: {
    date: string
    type: 'Retail' | 'Rental'
    reference: string
    title: string
    status: string
    grossAmount: number
    platformFee: number
    netAmount: number
  }[] = []

  let retailGrossTotal = 0
  let totalUnitsSold = 0

  for (const oi of rawOrderItems) {
    const parentOrder = ordersMap.get(oi.order_id)
    if (parentOrder && oi.fulfillment_status !== 'cancelled') {
      const gross = Number(oi.subtotal ?? Number(oi.quantity) * Number(oi.unit_price))
      const fee = Math.round(gross * (retailRate / 100) * 100) / 100
      const net = Math.max(0, gross - fee)
      const itemName = itemNamesMap.get(oi.item_id) || 'Product'

      retailGrossTotal += gross
      totalUnitsSold += Number(oi.quantity)

      const existingProd = productPerf.get(oi.item_id) ?? {
        itemId: oi.item_id,
        name: itemName,
        unitsSold: 0,
        grossRevenue: 0
      }
      existingProd.unitsSold += Number(oi.quantity)
      existingProd.grossRevenue += gross
      productPerf.set(oi.item_id, existingProd)

      const monthKey = parentOrder.created_at.slice(0, 7)
      const mRow = monthlyMap.get(monthKey) ?? {
        month: monthKey,
        retailGross: 0,
        rentalGross: 0,
        netEarnings: 0
      }
      mRow.retailGross += gross
      mRow.netEarnings += net
      monthlyMap.set(monthKey, mRow)

      statementRows.push({
        date: parentOrder.created_at,
        type: 'Retail',
        reference: oi.order_id,
        title: `${itemName} (x${oi.quantity})`,
        status: oi.fulfillment_status,
        grossAmount: gross,
        platformFee: fee,
        netAmount: net
      })
    }
  }

  let rentalGrossTotal = 0
  const paidRentals = (rentalsRes.data ?? []).filter(r => r.payment_status === 'paid')

  for (const rb of paidRentals) {
    const gross = Number(rb.total_amount ?? 0)
    const fee = Math.round(gross * (rentalRate / 100) * 100) / 100
    const net = Math.max(0, gross - fee)
    const title = listingNamesMap.get(rb.listing_id) || 'Rental Listing'

    rentalGrossTotal += gross

    const monthKey = rb.created_at.slice(0, 7)
    const mRow = monthlyMap.get(monthKey) ?? {
      month: monthKey,
      retailGross: 0,
      rentalGross: 0,
      netEarnings: 0
    }
    mRow.rentalGross += gross
    mRow.netEarnings += net
    monthlyMap.set(monthKey, mRow)

    statementRows.push({
      date: rb.created_at,
      type: 'Rental',
      reference: rb.booking_code,
      title,
      status: rb.status,
      grossAmount: gross,
      platformFee: fee,
      netAmount: net
    })
  }

  const ads = adsRes.data ?? []
  const totalAdSpend = ads.reduce((s, a) => s + Number(a.total_paid ?? 0), 0)
  const totalAdClicks = ads.reduce((s, a) => s + Number(a.clicks_count ?? 0), 0)

  const totalFees =
    Math.round(retailGrossTotal * (retailRate / 100) * 100) / 100 +
    Math.round(rentalGrossTotal * (rentalRate / 100) * 100) / 100

  return {
    summary: {
      grossVolume: retailGrossTotal + rentalGrossTotal,
      totalFees,
      netRevenue: Math.max(0, retailGrossTotal + rentalGrossTotal - totalFees),
      totalUnitsSold,
      paidRentalsCount: paidRentals.length,
      totalAdSpend,
      totalAdClicks
    },
    monthlyBreakdown: [...monthlyMap.values()].sort((a, b) => b.month.localeCompare(a.month)),
    topProducts: [...productPerf.values()]
      .sort((a, b) => b.grossRevenue - a.grossRevenue)
      .slice(0, 8),
    statementRows: statementRows.sort((a, b) => b.date.localeCompare(a.date))
  }
})
