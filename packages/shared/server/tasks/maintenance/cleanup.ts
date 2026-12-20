interface CleanupPayload {
  skipped: boolean
  reason?: string
  expiredAdsCount: number
  overdueEscrowCount: number
}

export default defineTask<CleanupPayload>({
  meta: {
    name: 'maintenance:cleanup',
    description: 'Expire ended sponsored ads and check overdue escrow deliveries'
  },
  async run() {
    const config = useRuntimeConfig()
    const supabaseUrl = String(
      (config.public as { supabase?: { url?: string } })?.supabase?.url ||
        process.env.SUPABASE_URL ||
        ''
    ).replace(/\/$/, '')
    const serviceKey = String(
      (config as { supabase?: { serviceKey?: string } })?.supabase?.serviceKey ||
        process.env.SUPABASE_SECRET_KEY ||
        process.env.SUPABASE_SERVICE_ROLE_KEY ||
        ''
    )

    if (!supabaseUrl || !serviceKey) {
      return {
        result: {
          skipped: true,
          reason: 'Missing Supabase service credentials',
          expiredAdsCount: 0,
          overdueEscrowCount: 0
        }
      }
    }

    const headers = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    }

    const nowIso = new Date().toISOString()

    // 1. Mark active sponsored ads whose ends_at timestamp has passed as 'expired'
    const expiredAds = await $fetch<{ id: string }[]>(
      `${supabaseUrl}/rest/v1/sponsored_ads?status=eq.active&ends_at=lte.${encodeURIComponent(nowIso)}`,
      {
        method: 'PATCH',
        headers,
        body: { status: 'expired', updated_at: nowIso }
      }
    )

    // 2. Find shipped order items older than 7 days still awaiting buyer delivery PIN
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
    const overdueItems = await $fetch<{ id: string }[]>(
      `${supabaseUrl}/rest/v1/order_items?select=id&fulfillment_status=eq.shipped&created_at=lte.${encodeURIComponent(sevenDaysAgo)}`,
      { headers }
    )

    return {
      result: {
        skipped: false,
        expiredAdsCount: expiredAds?.length ?? 0,
        overdueEscrowCount: overdueItems?.length ?? 0
      }
    }
  }
})
