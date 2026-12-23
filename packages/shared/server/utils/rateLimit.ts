import type { H3Event } from 'h3'
import { serverSupabaseServiceRole } from '#supabase/server'

export async function enforceRateLimit(
  event: H3Event,
  options: {
    scope: string
    maxHits: number
    windowSeconds: number
    identifier?: string
  }
) {
  const ip =
    getRequestIP(event, { xForwardedFor: true }) || getHeader(event, 'x-real-ip') || 'unknown-ip'

  const key = `${options.scope}:${options.identifier || ip}`
  const admin = serverSupabaseServiceRole<Database>(event)

  const { data: allowed, error } = await admin.rpc('check_rate_limit', {
    p_bucket_key: key,
    p_max_hits: options.maxHits,
    p_window_seconds: options.windowSeconds
  })

  if (!error && allowed === false) {
    throw createError({
      statusCode: 429,
      statusMessage: 'Too many requests. Please wait a minute and try again.'
    })
  }
}
