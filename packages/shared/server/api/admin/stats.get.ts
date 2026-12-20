export default defineEventHandler(async event => {
  const { admin, adminUser } = await requireAdmin(event)

  const [payoutsRes, disputesRes, sellersRes, verificationsRes, ordersRes, rentalsRes] =
    await Promise.all([
      admin
        .from('seller_payouts')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending'),
      admin
        .from('order_disputes')
        .select('id', { count: 'exact', head: true })
        .neq('status', 'resolved'),
      admin.from('sellers').select('id', { count: 'exact', head: true }).eq('is_verified', false),
      admin
        .from('verification_requests')
        .select('id', { count: 'exact', head: true })
        .eq('review_status', 'pending'),
      admin
        .from('orders')
        .select('total_amount')
        .in('status', ['paid', 'processing', 'shipped', 'delivered']),
      admin.from('rental_bookings').select('total_amount').eq('payment_status', 'paid')
    ])

  const retailGmv = (ordersRes.data ?? []).reduce((s, o) => s + Number(o.total_amount ?? 0), 0)
  const rentalGmv = (rentalsRes.data ?? []).reduce((s, r) => s + Number(r.total_amount ?? 0), 0)

  return {
    currentAdminRole: adminUser.admin_role,
    kpis: {
      grossPaidVolume: retailGmv + rentalGmv,
      pendingPayouts: payoutsRes.count ?? 0,
      openDisputes: disputesRes.count ?? 0,
      unverifiedSellers: sellersRes.count ?? 0,
      pendingVerifications: verificationsRes.count ?? 0
    }
  }
})
