import { serverSupabaseServiceRole, serverSupabaseUser } from '#supabase/server'

interface CreateAdPaymentBody {
  transactionId?: string
  txRef?: string
  targetType?: 'item' | 'rental' | 'kitchen'
  targetId?: string
  tier?: 'standard' | 'featured'
  durationDays?: number
}

export default defineEventHandler(async event => {
  const user = await serverSupabaseUser(event)
  const sellerId = user?.sub ?? user?.id
  if (!sellerId) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  const body = await readBody<CreateAdPaymentBody>(event)
  const transactionId = String(body?.transactionId ?? '').trim()
  const txRef = String(body?.txRef ?? '').trim()
  const targetType = body?.targetType
  const targetId = String(body?.targetId ?? '').trim()
  const tier = body?.tier === 'featured' ? 'featured' : 'standard'
  // oxlint-disable-next-line unicorn/max-nested-calls
  const durationDays = Math.max(1, Math.min(90, Math.floor(Number(body?.durationDays ?? 1))))

  if (
    !transactionId ||
    !txRef ||
    !targetId ||
    (targetType !== 'item' && targetType !== 'rental' && targetType !== 'kitchen')
  ) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid sponsored ad campaign payload' })
  }

  const config = useRuntimeConfig()
  const flwSecret = String(config.flwSecretKey || '')
  if (!flwSecret) {
    throw createError({ statusCode: 500, statusMessage: 'Flutterwave secret key not configured' })
  }

  const admin = serverSupabaseServiceRole<Database>(event)

  // 1. Fetch authoritative daily rate from platform_settings
  const { data: settings } = await admin
    .from('platform_settings')
    .select('ad_daily_rate_ngn, ad_featured_daily_rate_ngn')
    .eq('id', 1)
    .maybeSingle()

  const dailyRate =
    tier === 'featured'
      ? Number(settings?.ad_featured_daily_rate_ngn ?? 3500)
      : Number(settings?.ad_daily_rate_ngn ?? 1500)

  const expectedTotal = dailyRate * durationDays

  // 2. Verify Flutterwave transaction
  const flwRes = await $fetch<{
    status?: string
    data?: {
      status?: string
      tx_ref?: string
      amount?: number
      currency?: string
    }
  }>(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`, {
    headers: {
      Authorization: `Bearer ${flwSecret}`
    }
  })

  const txData = flwRes?.data
  if (
    flwRes?.status !== 'success' ||
    txData?.status !== 'successful' ||
    txData?.tx_ref !== txRef ||
    txData?.currency !== 'NGN' ||
    Number(txData?.amount ?? 0) < expectedTotal
  ) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Flutterwave payment verification failed or amount mismatch'
    })
  }

  // 3. Create active ad campaign
  const startsAt = new Date()
  const endsAt = new Date(startsAt.getTime() + durationDays * 24 * 60 * 60 * 1000)

  const { data: adRow, error: insertErr } = await admin
    .from('sponsored_ads')
    .insert({
      seller_id: sellerId,
      target_type: targetType,
      item_id: targetType === 'item' ? targetId : null,
      rental_id: targetType === 'rental' ? targetId : null,
      kitchen_item_id: targetType === 'kitchen' ? targetId : null,
      tier,
      duration_days: durationDays,
      daily_rate: dailyRate,
      total_paid: Number(txData.amount),
      tx_ref: txRef,
      flw_transaction_id: transactionId,
      status: 'active',
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString()
    })
    .select()
    .single()

  if (insertErr) {
    throw createError({ statusCode: 500, statusMessage: insertErr.message })
  }

  return { ok: true, ad: adRow }
})
