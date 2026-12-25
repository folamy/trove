// oxlint-disable unicorn/max-nested-calls
export default defineEventHandler(async event => {
  const { admin, adminUser } = await requireAdmin(event, 'super_admin')
  const body = await readBody<{
    retail_commission_percent: number
    rental_commission_percent: number
    kitchen_commission_percent: number
    min_payout_amount: number
    verification_fee_ngn: number
    ad_daily_rate_ngn: number
    ad_featured_daily_rate_ngn: number
    free_active_jobs_limit: number
    extra_job_post_fee_ngn: number
    featured_job_boost_fee_ngn: number
    delivery_same_city_ngn: number
    delivery_same_state_ngn: number
    delivery_interstate_ngn: number
    delivery_express_surcharge_ngn: number
    free_delivery_threshold_ngn: number
    kitchen_delivery_fee_ngn: number
    kitchen_express_surcharge_ngn: number
  }>(event)

  const freeJobsLimit = Math.max(
    0,
    Math.min(50, Math.floor(Number(body.free_active_jobs_limit ?? 1)))
  )
  const extraJobFee = Math.max(0, Number(body.extra_job_post_fee_ngn ?? 2500))
  const featuredJobFee = Math.max(0, Number(body.featured_job_boost_fee_ngn ?? 4000))

  const sameCityFee = Math.max(0, Number(body.delivery_same_city_ngn ?? 1500))
  const sameStateFee = Math.max(0, Number(body.delivery_same_state_ngn ?? 2500))
  const interstateFee = Math.max(0, Number(body.delivery_interstate_ngn ?? 4000))
  const expressSurcharge = Math.max(0, Number(body.delivery_express_surcharge_ngn ?? 2000))
  const freeDeliveryThreshold = Math.max(0, Number(body.free_delivery_threshold_ngn ?? 0))

  const kitchenCommission = Math.max(0, Math.min(50, Number(body.kitchen_commission_percent ?? 10)))
  const kitchenDeliveryFee = Math.max(0, Number(body.kitchen_delivery_fee_ngn ?? 1500))
  const kitchenExpressSurcharge = Math.max(0, Number(body.kitchen_express_surcharge_ngn ?? 1000))

  const { error } = await admin.from('platform_settings').upsert({
    id: 1,
    retail_commission_percent: Math.max(0, Math.min(50, Number(body.retail_commission_percent))),
    rental_commission_percent: Math.max(0, Math.min(50, Number(body.rental_commission_percent))),
    kitchen_commission_percent: kitchenCommission,
    min_payout_amount: Math.max(100, Number(body.min_payout_amount)),
    verification_fee_ngn: Math.max(0, Number(body.verification_fee_ngn)),
    ad_daily_rate_ngn: Math.max(0, Number(body.ad_daily_rate_ngn)),
    ad_featured_daily_rate_ngn: Math.max(0, Number(body.ad_featured_daily_rate_ngn)),
    free_active_jobs_limit: freeJobsLimit,
    extra_job_post_fee_ngn: extraJobFee,
    featured_job_boost_fee_ngn: featuredJobFee,
    delivery_same_city_ngn: sameCityFee,
    delivery_same_state_ngn: sameStateFee,
    delivery_interstate_ngn: interstateFee,
    delivery_express_surcharge_ngn: expressSurcharge,
    free_delivery_threshold_ngn: freeDeliveryThreshold,
    kitchen_delivery_fee_ngn: kitchenDeliveryFee,
    kitchen_express_surcharge_ngn: kitchenExpressSurcharge,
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
    summary: `Updated platform pricing, logistics & kitchen rates (Kitchen Comm: ${kitchenCommission}%, Hot Delivery: ₦${kitchenDeliveryFee.toLocaleString()}, Hot Express: +₦${kitchenExpressSurcharge.toLocaleString()})`
  })

  return { ok: true }
})
