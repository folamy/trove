// oxlint-disable unicorn/max-nested-calls
export default defineEventHandler(async event => {
  const { admin, adminUser } = await requireAdmin(event, 'super_admin')
  const body = await readBody<{
    retail_commission_percent: number
    rental_commission_percent: number
    min_payout_amount: number
    verification_fee_ngn: number
    ad_daily_rate_ngn: number
    ad_featured_daily_rate_ngn: number
  }>(event)

  const { error } = await admin.from('platform_settings').upsert({
    id: 1,
    retail_commission_percent: Math.max(0, Math.min(50, Number(body.retail_commission_percent))),
    rental_commission_percent: Math.max(0, Math.min(50, Number(body.rental_commission_percent))),
    min_payout_amount: Math.max(100, Number(body.min_payout_amount)),
    verification_fee_ngn: Math.max(0, Number(body.verification_fee_ngn)),
    ad_daily_rate_ngn: Math.max(0, Number(body.ad_daily_rate_ngn)),
    ad_featured_daily_rate_ngn: Math.max(0, Number(body.ad_featured_daily_rate_ngn)),
    updated_by: adminUser.id,
    updated_at: new Date().toISOString()
  })

  if (error) {
    throw createError({ statusCode: 500, statusMessage: error.message })
  }

  await logAdminAction(admin, {
    actorId: adminUser.id,
    actorEmail: adminUser.email,
    actorRole: adminUser.admin_role,
    actionType: 'update_settings',
    targetId: '1',
    summary: `Updated platform commission & pricing settings (Verification: ₦${Number(body.verification_fee_ngn).toLocaleString()}, Ads: ₦${Number(body.ad_daily_rate_ngn).toLocaleString()}/day)`
  })

  return { ok: true }
})
