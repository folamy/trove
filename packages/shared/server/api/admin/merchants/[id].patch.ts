export default defineEventHandler(async event => {
  const { admin, adminUser } = await requireAdmin(event, 'super_admin')
  const id = getRouterParam(event, 'id')
  const body = await readBody<{
    isVerified?: boolean
    isSuspended?: boolean
    reason?: string
  }>(event)

  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Missing merchant ID' })
  }

  if (typeof body?.isVerified === 'boolean') {
    const { error } = await admin
      .from('sellers')
      .update({
        is_verified: body.isVerified,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)

    if (error) {
      throw createError({ statusCode: 500, statusMessage: error.message })
    }

    await admin.from('notifications').insert({
      user_id: id,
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
      targetId: id,
      summary: body.isVerified
        ? `Verified merchant store (${id})`
        : `Removed verification badge from store (${id})`
    })

    return { ok: true }
  }

  if (typeof body?.isSuspended === 'boolean') {
    const { error } = await admin
      .from('sellers')
      .update({
        is_suspended: body.isSuspended,
        suspended_reason: body.isSuspended ? body.reason?.trim() || 'Policy violation' : null,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)

    if (error) {
      throw createError({ statusCode: 500, statusMessage: error.message })
    }

    if (body.isSuspended) {
      await Promise.all([
        admin.from('items').update({ published: false }).eq('seller_id', id),
        admin.from('rental_listings').update({ published: false }).eq('seller_id', id)
      ])
    }

    await logAdminAction(admin, {
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: adminUser.admin_role,
      actionType: 'suspend_seller',
      targetId: id,
      summary: body.isSuspended
        ? `Suspended seller store (${id})`
        : `Restored suspended seller store (${id})`
    })

    return { ok: true }
  }

  throw createError({ statusCode: 400, statusMessage: 'Invalid merchant update payload' })
})
