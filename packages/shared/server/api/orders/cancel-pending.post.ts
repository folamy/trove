import { serverSupabaseServiceRole, serverSupabaseUser } from '#supabase/server'

export default defineEventHandler(async event => {
  const authUser = await serverSupabaseUser(event)
  const uid = authUser?.id || (authUser as { sub?: string } | null)?.sub
  if (!uid) {
    throw createError({ statusCode: 401, statusMessage: 'Authentication required' })
  }

  const body = await readBody<{ orderId?: string }>(event)
  const orderId = String(body?.orderId ?? '').trim()
  if (!orderId) {
    throw createError({ statusCode: 400, statusMessage: 'orderId is required' })
  }

  const admin = serverSupabaseServiceRole<Database>(event)

  // Only allow the buyer who owns the order to cancel it while it is still 'pending'
  const { error } = await admin
    .from('orders')
    .update({ status: 'cancelled' })
    .eq('order_id', orderId)
    .eq('user_id', uid)
    .eq('status', 'pending')

  if (error) {
    throw createError({ statusCode: 500, statusMessage: error.message })
  }

  return { ok: true }
})
