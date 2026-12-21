import { serverSupabaseServiceRole, serverSupabaseUser } from '#supabase/server'

interface VerifySellerPaymentBody {
  transactionId?: string
  txRef?: string
  cacNumber?: string
  governmentIdType?: string
  idDocumentUrl?: string
  governmentIdNumber?: string
  businessAddress?: string
  notes?: string
}

export default defineEventHandler(async event => {
  const user = await serverSupabaseUser(event)
  const sellerId = user?.sub ?? user?.id
  if (!sellerId) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  const body = await readBody<VerifySellerPaymentBody>(event)
  const transactionId = String(body?.transactionId ?? '').trim()
  const txRef = String(body?.txRef ?? '').trim()
  const govIdNumber = String(body?.governmentIdNumber ?? '').trim()
  const businessAddress = String(body?.businessAddress ?? '').trim()

  if (!transactionId || !txRef || !govIdNumber || !businessAddress) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required payment or KYC verification fields'
    })
  }

  const config = useRuntimeConfig()
  const flwSecret = String(config.flwSecretKey || '')
  if (!flwSecret) {
    throw createError({ statusCode: 500, statusMessage: 'Flutterwave secret key not configured' })
  }

  const admin = serverSupabaseServiceRole<Database>(event)

  // 1. Read authoritative verification fee from platform_settings
  const { data: settings } = await admin
    .from('platform_settings')
    .select('verification_fee_ngn')
    .eq('id', 1)
    .maybeSingle()

  const expectedFee = Number(settings?.verification_fee_ngn ?? 5000)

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
    Number(txData?.amount ?? 0) < expectedFee
  ) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Flutterwave transaction verification failed or amount mismatch'
    })
  }

  // 3. Insert verification request
  const { data: requestRow, error: insertErr } = await admin
    .from('verification_requests')
    .insert({
      seller_id: sellerId,
      amount_paid: Number(txData.amount),
      tx_ref: txRef,
      flw_transaction_id: transactionId,
      payment_status: 'paid',
      cac_number: body?.cacNumber?.trim() || null,
      government_id_type: String(body?.governmentIdType || 'NIN').trim(),
      government_id_number: govIdNumber,
      id_document_url: String(body.idDocumentUrl),
      business_address: businessAddress,
      notes: body?.notes?.trim() || null,
      review_status: 'pending'
    })
    .select()
    .single()

  if (insertErr) {
    throw createError({ statusCode: 500, statusMessage: insertErr.message })
  }

  // 4. Notify all super_admins
  const { data: superAdmins } = await admin
    .from('profiles')
    .select('id')
    .eq('is_admin', true)
    .eq('admin_role', 'super_admin')

  if (superAdmins?.length) {
    await admin.from('notifications').insert(
      superAdmins.map(sa => ({
        user_id: sa.id,
        title: 'New Paid Store Verification Request',
        body: `A merchant paid ₦${Number(txData.amount).toLocaleString()} for store verification review.`,
        link: '/admin',
        category: 'system'
      }))
    )
  }

  return { ok: true, request: requestRow }
})
