import { serverSupabaseServiceRole, serverSupabaseUser } from '#supabase/server'

interface VerifyEmployerPaymentBody {
  transactionId?: string
  txRef?: string
  action?: 'publish' | 'boost'
  jobId?: string
  isFeatured?: boolean
  jobPayload?: Database['public']['Tables']['job_listings']['Insert']
}

export default defineEventHandler(async event => {
  const user = await serverSupabaseUser(event)
  const uid = user?.sub ?? user?.id
  if (!uid) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  const body = await readBody<VerifyEmployerPaymentBody>(event)
  const transactionId = String(body?.transactionId ?? '').trim()
  const txRef = String(body?.txRef ?? '').trim()
  const action = String(body?.action ?? 'publish').trim()

  if (!transactionId || !txRef || (action !== 'publish' && action !== 'boost')) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing or invalid payment parameters'
    })
  }

  const config = useRuntimeConfig()
  const flwSecret = String(config.flwSecretKey || '')
  if (!flwSecret) {
    throw createError({ statusCode: 500, statusMessage: 'Flutterwave secret key not configured' })
  }

  const admin = serverSupabaseServiceRole<Database>(event)

  // 1. Read authoritative verification fee from platform_settings
  const [settingsRes, openJobsCountRes] = await Promise.all([
    admin
      .from('platform_settings')
      .select('free_active_jobs_limit, extra_job_post_fee_ngn, featured_job_boost_fee_ngn')
      .eq('id', 1)
      .maybeSingle(),
    admin
      .from('job_listings')
      .select('*', { count: 'exact', head: true })
      .eq('employer_id', uid)
      .eq('status', 'open')
  ])

  const { data: settings, error: settingsError } = settingsRes
  const { count: openJobsCount, error: jobsCountError } = openJobsCountRes

  const combineError = settingsError ?? jobsCountError
  if (combineError) {
    throw createError({ statusCode: 500, statusMessage: combineError.message })
  }
  const freeLimit = Math.max(0, Number(settings?.free_active_jobs_limit ?? 1))
  const extraJobFee = Number(settings?.extra_job_post_fee_ngn) || 2500
  const featuredBoostFee = Number(settings?.featured_job_boost_fee_ngn) || 4000

  const openCount = openJobsCount ?? 0

  const isBoostOnly = action === 'boost'
  const extraSlotCharge = !isBoostOnly && openCount >= freeLimit ? extraJobFee : 0
  const featuredCharge = isBoostOnly || body.isFeatured ? featuredBoostFee : 0

  const expectedAmount = extraSlotCharge + featuredCharge

  if (expectedAmount <= 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'This job posting qualifies for your free quota and does not require payment.'
    })
  }

  const { data: existingTx, error: errorExisting } = await admin
    .from('job_listings')
    .select('id, slug')
    .eq('flw_tx_ref', txRef)
    .maybeSingle()

  if (existingTx) {
    return { ok: true, alreadyVerified: true, job: existingTx }
  }
  if (errorExisting) {
    throw createError({ statusCode: 500, statusMessage: errorExisting.message })
  }

  // 2. Verify transaction directly with Flutterwave API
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
    Number(txData?.amount ?? 0) < expectedAmount
  ) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Flutterwave transaction verification failed or amount mismatch'
    })
  }

  const featuredUntil = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString()

  if (action === 'boost') {
    if (!body.jobId) {
      throw createError({ statusCode: 400, statusMessage: 'Missing jobId for boost' })
    }

    const { error: boostErr } = await admin
      .from('job_listings')
      .update({
        is_featured: true,
        featured_until: featuredUntil,
        flw_tx_ref: txRef,
        amount_paid: expectedAmount,
        updated_at: new Date().toISOString()
      })
      .eq('id', body.jobId)
      .eq('employer_id', uid)

    if (boostErr) {
      throw createError({ statusCode: 500, statusMessage: boostErr.message })
    }

    return { ok: true, boosted: true, jobId: body.jobId }
  }

  // Otherwise: publish new paid/featured job opening
  if (!body.jobPayload) {
    throw createError({ statusCode: 400, statusMessage: 'Missing jobPayload' })
  }

  const isFeatured = Boolean(body.isFeatured)
  const { data: createdJob, error: insertErr } = await admin
    .from('job_listings')
    .insert({
      ...body.jobPayload,
      employer_id: uid,
      is_featured: isFeatured,
      featured_until: isFeatured ? featuredUntil : null,
      amount_paid: expectedAmount,
      flw_tx_ref: txRef
    })
    .select('id, slug')
    .single()

  if (insertErr) {
    throw createError({ statusCode: 500, statusMessage: insertErr.message })
  }

  return { ok: true, published: true, job: createdJob }
})
