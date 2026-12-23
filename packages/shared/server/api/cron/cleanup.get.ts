import { serverSupabaseServiceRole } from '#supabase/server'

export default defineEventHandler(async event => {
  const cronSecret = String(process.env.CRON_SECRET || '').trim()
  const authHeader = getHeader(event, 'authorization')

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized cron invocation' })
  }

  const admin = serverSupabaseServiceRole<Database>(event)
  const nowIso = new Date().toISOString()
  const twoHoursAgoIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()

  // 1. Cancel abandoned 'pending' orders older than 2 hours
  const { data: expiredOrders } = await admin
    .from('orders')
    .update({ status: 'cancelled', updated_at: nowIso })
    .eq('status', 'pending')
    .lt('created_at', twoHoursAgoIso)
    .select('order_id')

  // 2. Expire finished sponsored ads
  const { data: expiredAds } = await admin
    .from('sponsored_ads')
    .update({ status: 'expired', updated_at: nowIso })
    .eq('status', 'active')
    .lte('ends_at', nowIso)
    .select('id')

  // 3. Remove featured flag from expired job boosts
  const { data: expiredJobBoosts } = await admin
    .from('job_listings')
    .update({ is_featured: false, updated_at: nowIso })
    .eq('is_featured', true)
    .lte('featured_until', nowIso)
    .select('id')

  // 4. Purge expired rate-limit buckets & used/expired admin password reset tokens
  await Promise.all([
    admin.from('api_rate_limits').delete().lte('reset_at', nowIso),
    admin.from('admin_password_resets').delete().or(`expires_at.lte.${nowIso},used_at.not.is.null`)
  ])

  return {
    ok: true,
    ranAt: nowIso,
    cancelledPendingOrders: expiredOrders?.length ?? 0,
    expiredAds: expiredAds?.length ?? 0,
    expiredJobBoosts: expiredJobBoosts?.length ?? 0
  }
})
