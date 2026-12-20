import { serverSupabaseClient, serverSupabaseServiceRole } from '#supabase/server'
import type { Database, Json } from '../../../shared/types/database.types'

interface FlutterwaveVerifyResponse {
  status: string
  message: string
  data?: {
    id: number
    tx_ref: string
    flw_ref: string
    amount: number
    currency: string
    charged_amount: number
    status: string
    created_at: string
  }
}

export default defineEventHandler(async event => {
  const body = await readBody<{
    bookingId?: string
    transactionId?: string | number
    txRef?: string
    isExtension?: boolean
  }>(event)

  if (!body?.bookingId || !body?.transactionId) {
    throw createError({ statusCode: 400, statusMessage: 'Missing bookingId or transactionId' })
  }

  // 1. Verify authenticated renter
  const userClient = await serverSupabaseClient<Database>(event)
  const { data: authData } = await userClient.auth.getUser()
  const userId = authData.user?.id
  if (!userId) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  const admin = serverSupabaseServiceRole<Database>(event)

  // 2. Fetch authoritative rental booking record
  const { data: booking, error: fetchError } = await admin
    .from('rental_bookings')
    .select('*')
    .eq('id', body.bookingId)
    .single()

  if (fetchError || !booking) {
    throw createError({ statusCode: 404, statusMessage: 'Rental booking not found' })
  }
  if (booking.renter_id !== userId) {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden' })
  }

  const isExt = Boolean(body.isExtension)

  // 3. Idempotency check
  if (!isExt && booking.payment_status === 'paid') {
    return { ok: true, alreadyPaid: true }
  }
  if (isExt && booking.extension_payment_status === 'paid') {
    return { ok: true, alreadyPaid: true }
  }

  const expectedAmount = isExt
    ? Number(booking.extension_extra_amount ?? 0)
    : Number(booking.total_amount ?? 0)

  if (expectedAmount <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid payment amount' })
  }

  // 4. Prevent transaction replay across different rental bookings
  const txIdStr = String(body.transactionId)
  const { data: existingBookingTx } = await admin
    .from('rental_bookings')
    .select('id')
    .eq('tx_ref', txIdStr)
    .neq('id', booking.id)
    .maybeSingle()

  if (existingBookingTx) {
    throw createError({
      statusCode: 400,
      statusMessage: 'This transaction has already been applied to another booking'
    })
  }

  const config = useRuntimeConfig(event)
  const secretKey = config.flwSecretKey as string
  if (!secretKey) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Flutterwave secret key is not configured'
    })
  }

  // 5. Verify transaction directly with Flutterwave API
  const flwRes = await $fetch<FlutterwaveVerifyResponse>(
    `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(txIdStr)}/verify`,
    {
      headers: {
        Authorization: `Bearer ${secretKey}`
      }
    }
  )

  const txData = flwRes?.data
  if (flwRes?.status !== 'success' || !txData || txData.status !== 'successful') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Payment was not successful on Flutterwave'
    })
  }

  // 6. Verify reference, currency, and authoritative amount
  if (body.txRef && txData.tx_ref !== body.txRef) {
    throw createError({ statusCode: 400, statusMessage: 'Transaction reference mismatch' })
  }

  if (txData.currency !== 'NGN') {
    throw createError({
      statusCode: 400,
      statusMessage: `Currency mismatch: expected NGN, got ${txData.currency}`
    })
  }

  if (Number(txData.amount ?? 0) < expectedAmount) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Paid amount is less than expected rental total'
    })
  }

  const existingHistory: Json[] = Array.isArray(booking.extension_history)
    ? booking.extension_history
    : []

  const verifiedTxRef = body.txRef || txData.tx_ref || txIdStr
  const finalEndAt =
    isExt && booking.extension_requested_end_at
      ? booking.extension_requested_end_at
      : booking.end_at

  const updatePayload =
    isExt && booking.extension_requested_end_at
      ? {
          end_at: booking.extension_requested_end_at,
          total_amount: Number(booking.total_amount) + expectedAmount,
          extension_payment_status: 'paid',
          extension_requested_end_at: null,
          extension_history: [
            ...existingHistory,
            {
              previous_start_at: booking.start_at,
              previous_end_at: booking.end_at,
              new_end_at: booking.extension_requested_end_at,
              extra_amount: expectedAmount,
              tx_ref: verifiedTxRef,
              paid_at: new Date().toISOString()
            }
          ],
          updated_at: new Date().toISOString()
        }
      : {
          payment_status: 'paid',
          tx_ref: verifiedTxRef,
          paid_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        }

  // 7. Atomic update guarded against duplicate concurrent callbacks
  const baseQuery = admin.from('rental_bookings').update(updatePayload).eq('id', booking.id)
  const { error: updateError } = isExt
    ? await baseQuery.neq('extension_payment_status', 'paid')
    : await baseQuery.neq('payment_status', 'paid')

  if (updateError) {
    throw createError({ statusCode: 500, statusMessage: updateError.message })
  }

  // 8. Send confirmation email receipt to renter (and alert host)
  const [listingRes, hostProfileRes] = await Promise.all([
    admin.from('rental_listings').select('title').eq('id', booking.listing_id).maybeSingle(),
    admin.from('profiles').select('email, full_name').eq('id', booking.seller_id).maybeSingle()
  ])

  const listingTitle = listingRes.data?.title || 'Rental Item'
  const buyerUrl = String(config.public.buyerUrl || 'http://localhost:3000').replace(/\/$/, '')
  const sellerUrl = String(config.public.sellerUrl || 'http://localhost:3001').replace(/\/$/, '')

  if (authData.user?.email) {
    await sendTroveEmail({
      to: authData.user.email,
      subject: isExt
        ? `Rental Extension Confirmed (${booking.booking_code}) — Trove Rentals`
        : `Rental Booking Confirmed (${booking.booking_code}) — Trove Rentals`,
      heading: isExt ? 'Your rental extension is confirmed!' : 'Your rental booking is confirmed!',
      bodyHtml: `
        <p>Item: <strong>${listingTitle}</strong></p>
        <p>Booking Reference: <strong>${booking.booking_code}</strong></p>
        <p>Amount Paid: <strong>₦${expectedAmount.toLocaleString()}</strong></p>
        <p>Rental Window: <strong>${new Date(booking.start_at).toLocaleDateString('en-NG')}</strong> to <strong>${new Date(finalEndAt).toLocaleDateString('en-NG')}</strong></p>
      `,
      ctaLabel: 'View My Rental Booking',
      ctaUrl: `${buyerUrl}/rentals/booking`
    })
  }

  if (hostProfileRes.data?.email) {
    await sendTroveEmail({
      to: hostProfileRes.data.email,
      subject: `Paid Rental Booking (${booking.booking_code}) — ${listingTitle}`,
      heading: isExt ? 'A renter paid for a booking extension' : 'New paid rental booking!',
      bodyHtml: `
        <p>Hi ${hostProfileRes.data.full_name || 'Host'},</p>
        <p>Payment of <strong>₦${expectedAmount.toLocaleString()}</strong> was confirmed for <strong>${listingTitle}</strong> (${booking.booking_code}).</p>
      `,
      ctaLabel: 'Manage Rental Bookings',
      ctaUrl: `${sellerUrl}/store/rentals/bookings`
    })
  }

  return { ok: true }
})
