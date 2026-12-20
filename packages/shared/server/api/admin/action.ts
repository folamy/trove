// oxlint-disable unicorn/max-nested-calls
type AdminActionBody =
  | {
      type: 'payout'
      id: string
      status: 'processing' | 'paid' | 'rejected'
      adminNote?: string
    }
  | {
      type: 'dispute'
      id: string
      status: 'resolved' | 'escalated'
      adminNote?: string
    }
  | {
      type: 'verify_seller'
      id: string
      isVerified: boolean
    }
  | {
      type: 'suspend_seller'
      id: string
      isSuspended: boolean
      reason?: string
    }
  | {
      type: 'delete_seller'
      id: string
    }
  | {
      type: 'set_admin_role'
      email: string
      role: 'super_admin' | 'ops_admin' | 'support_admin' | null
    }
  | {
      type: 'order_item_status'
      id: string
      fulfillmentStatus: 'shipped' | 'delivered' | 'cancelled'
    }
  | {
      type: 'rental_status'
      id: string
      status: 'confirmed' | 'active' | 'returned' | 'cancelled'
    }
  | {
      type: 'update_settings'
      retail_commission_percent: number
      rental_commission_percent: number
      min_payout_amount: number
      verification_fee_ngn: number
      ad_daily_rate_ngn: number
      ad_featured_daily_rate_ngn: number
    }

export default defineEventHandler(async event => {
  const body = await readBody<AdminActionBody>(event)
  if (!body?.type) {
    throw createError({ statusCode: 400, statusMessage: 'Missing action payload' })
  }

  const requiredRole =
    body.type === 'verify_seller' ||
    body.type === 'suspend_seller' ||
    body.type === 'delete_seller' ||
    body.type === 'update_settings' ||
    body.type === 'set_admin_role'
      ? 'super_admin'
      : body.type === 'payout'
        ? 'ops_admin'
        : 'support_admin'

  const { admin, adminUser } = await requireAdmin(event, requiredRole)

  // 1. Payouts (ops_admin+)
  if (body.type === 'payout') {
    const { data: payout, error } = await admin
      .from('seller_payouts')
      .update({
        status: body.status,
        admin_note: body.adminNote?.trim() || null,
        paid_at: body.status === 'paid' ? new Date().toISOString() : null,
        updated_at: new Date().toISOString()
      })
      .eq('id', body.id)
      .select()
      .single()

    if (error) {
      throw createError({ statusCode: 500, statusMessage: error.message })
    }

    if (payout?.seller_id) {
      await admin.from('notifications').insert({
        user_id: payout.seller_id,
        title: `Payout ${body.status.toUpperCase()}`,
        body: `Your payout request (${payout.reference}) of ₦${Number(payout.amount).toLocaleString()} is now ${body.status}.`,
        link: '/store/payouts',
        category: 'system'
      })
    }

    await logAdminAction(admin, {
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: adminUser.admin_role,
      actionType: 'payout',
      targetId: body.id,
      summary: `Marked payout ${payout?.reference ?? body.id} (₦${Number(payout?.amount ?? 0).toLocaleString()}) as ${body.status.toUpperCase()}`
    })

    return { ok: true }
  }

  // 2. Verify Seller (super_admin only)
  if (body.type === 'verify_seller') {
    const { error } = await admin
      .from('sellers')
      .update({
        is_verified: Boolean(body.isVerified),
        updated_at: new Date().toISOString()
      })
      .eq('id', body.id)

    if (error) {
      throw createError({ statusCode: 500, statusMessage: error.message })
    }

    await admin.from('notifications').insert({
      user_id: body.id,
      title: body.isVerified ? 'Store Verified!' : 'Store Verification Updated',
      body: body.isVerified
        ? 'Your Trove store now displays the Verified Merchant badge.'
        : 'Your store verification badge was updated by Trove Admin.',
      link: '/store',
      category: 'system'
    })

    await logAdminAction(admin, {
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: adminUser.admin_role,
      actionType: 'verify_seller',
      targetId: body.id,
      summary: body.isVerified
        ? `Verified merchant store (${body.id})`
        : `Removed verification badge from store (${body.id})`
    })

    return { ok: true }
  }

  // 3. Suspend / Restore Seller (super_admin only)
  if (body.type === 'suspend_seller') {
    const { error } = await admin
      .from('sellers')
      .update({
        is_suspended: Boolean(body.isSuspended),
        suspended_reason: body.isSuspended ? body.reason?.trim() || 'Policy violation' : null,
        updated_at: new Date().toISOString()
      })
      .eq('id', body.id)

    if (error) {
      throw createError({ statusCode: 500, statusMessage: error.message })
    }

    if (body.isSuspended) {
      await Promise.all([
        admin.from('items').update({ published: false }).eq('seller_id', body.id),
        admin.from('rental_listings').update({ published: false }).eq('seller_id', body.id)
      ])
    }

    await logAdminAction(admin, {
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: adminUser.admin_role,
      actionType: 'suspend_seller',
      targetId: body.id,
      summary: body.isSuspended
        ? `Suspended seller store (${body.id})`
        : `Restored suspended seller store (${body.id})`
    })

    return { ok: true }
  }

  // 4. Permanently Remove Seller Store (super_admin only)
  if (body.type === 'delete_seller') {
    if (body.id === adminUser.id) {
      throw createError({ statusCode: 400, statusMessage: 'You cannot delete your own store' })
    }
    const { error } = await admin.from('sellers').delete().eq('id', body.id)
    if (error) {
      throw createError({ statusCode: 500, statusMessage: error.message })
    }

    await logAdminAction(admin, {
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: adminUser.admin_role,
      actionType: 'delete_seller',
      targetId: body.id,
      summary: `Permanently removed seller store (${body.id})`
    })

    return { ok: true }
  }
  // 5. Grant / Change / Revoke Admin Role (super_admin only)
  if (body.type === 'set_admin_role') {
    const cleanEmail = body.email.trim().toLowerCase()
    const { data: targetProfile, error: findErr } = await admin
      .from('profiles')
      .select('id, email')
      .ilike('email', cleanEmail)
      .maybeSingle()

    if (findErr || !targetProfile) {
      throw createError({ statusCode: 404, statusMessage: 'No user account found with that email' })
    }

    if (targetProfile.id === adminUser.id) {
      throw createError({
        statusCode: 400,
        statusMessage: 'You cannot modify or remove your own Super Admin role'
      })
    }

    const { error: updateErr } = await admin
      .from('profiles')
      .update({
        is_admin: Boolean(body.role),
        admin_role: body.role
      })
      .eq('id', targetProfile.id)

    if (updateErr) {
      throw createError({ statusCode: 500, statusMessage: updateErr.message })
    }

    await logAdminAction(admin, {
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: adminUser.admin_role,
      actionType: 'set_admin_role',
      targetId: targetProfile.id,
      summary: body.role
        ? `Assigned ${body.role.replace('_', ' ').toUpperCase()} role to ${cleanEmail}`
        : `Revoked admin privileges from ${cleanEmail}`
    })

    return { ok: true }
  }

  // 6. Disputes & Order/Rental Status Overrides (support_admin+)
  if (body.type === 'dispute') {
    const { data: dispute, error } = await admin
      .from('order_disputes')
      .update({
        status: body.status,
        seller_response: body.adminNote?.trim()
          ? `[Trove Admin]: ${body.adminNote.trim()}`
          : undefined,
        updated_at: new Date().toISOString()
      })
      .eq('id', body.id)
      .select()
      .single()

    if (error) {
      throw createError({ statusCode: 500, statusMessage: error.message })
    }
    if (dispute) {
      await admin.from('notifications').insert([
        {
          user_id: dispute.buyer_id,
          title: `Dispute ${body.status.toUpperCase()}`,
          body: `Trove Support updated your dispute on order ${dispute.order_id} to ${body.status}.`,
          link: '/users/orders',
          category: 'dispute'
        },
        {
          user_id: dispute.seller_id,
          title: `Dispute ${body.status.toUpperCase()}`,
          body: `Trove Support updated the dispute on order ${dispute.order_id} to ${body.status}.`,
          link: '/store/orders',
          category: 'dispute'
        }
      ])
    }

    await logAdminAction(admin, {
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: adminUser.admin_role,
      actionType: 'dispute',
      targetId: body.id,
      summary: `Marked dispute on order ${dispute?.order_id ?? body.id} as ${body.status.toUpperCase()}`
    })

    return { ok: true }
  }

  if (body.type === 'order_item_status') {
    const { error } = await admin
      .from('order_items')
      .update({
        fulfillment_status: body.fulfillmentStatus,
        delivered_at: body.fulfillmentStatus === 'delivered' ? new Date().toISOString() : undefined
      })
      .eq('id', body.id)

    if (error) {
      throw createError({ statusCode: 500, statusMessage: error.message })
    }

    await logAdminAction(admin, {
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: adminUser.admin_role,
      actionType: 'order_item_status',
      targetId: body.id,
      summary: `Overrode order item (${body.id}) fulfillment status to ${body.fulfillmentStatus.toUpperCase()}`
    })

    return { ok: true }
  }

  if (body.type === 'rental_status') {
    const { error } = await admin
      .from('rental_bookings')
      .update({
        status: body.status,
        updated_at: new Date().toISOString()
      })
      .eq('id', body.id)

    if (error) {
      throw createError({ statusCode: 500, statusMessage: error.message })
    }

    await logAdminAction(admin, {
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: adminUser.admin_role,
      actionType: 'rental_status',
      targetId: body.id,
      summary: `Overrode rental booking (${body.id}) status to ${body.status.toUpperCase()}`
    })

    return { ok: true }
  }

  if (body.type === 'update_settings') {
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
  }

  throw createError({ statusCode: 400, statusMessage: 'Unsupported admin action' })
})
