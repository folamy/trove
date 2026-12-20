export default defineEventHandler(async event => {
  const { admin, adminUser } = await requireAdmin(event, 'support_admin')
  const body = await readBody<{
    threadId?: string
    targetSellerId?: string
    subject?: string
    body?: string
    markResolved?: boolean
  }>(event)

  let threadId = String(body?.threadId ?? '').trim()
  const messageText = String(body?.body ?? '').trim()

  // Option 1: Open or create a seller thread directly from a buyer inquiry
  if (!threadId && body?.targetSellerId) {
    const { data: sellerThread, error: upsertErr } = await admin
      .from('support_threads')
      .upsert(
        {
          user_id: body.targetSellerId,
          portal: 'seller',
          subject: body.subject?.trim() || 'Trove Concierge Availability Check'
        },
        { onConflict: 'user_id,portal' }
      )
      .select('id')
      .single()

    if (upsertErr || !sellerThread) {
      throw createError({
        statusCode: 500,
        statusMessage: upsertErr?.message || 'Could not open seller thread'
      })
    }
    threadId = sellerThread.id
  }

  if (!threadId) {
    throw createError({ statusCode: 400, statusMessage: 'Missing threadId or targetSellerId' })
  }

  if (messageText) {
    const { error: msgErr } = await admin.from('support_messages').insert({
      thread_id: threadId,
      sender_id: adminUser.id,
      sender_role: 'admin',
      body: messageText
    })

    if (msgErr) {
      throw createError({ statusCode: 500, statusMessage: msgErr.message })
    }

    // Also push an in-app notification so the buyer or seller sees the reply anywhere on Trove
    const { data: threadRow } = await admin
      .from('support_threads')
      .select('user_id, portal')
      .eq('id', threadId)
      .single()

    if (threadRow) {
      await admin.from('notifications').insert({
        user_id: threadRow.user_id,
        title: 'New Message from Trove Concierge',
        body: messageText.slice(0, 120),
        link: threadRow.portal === 'seller' ? '/store/messages' : '/users/messages',
        category: 'system'
      })
    }
  }

  if (typeof body?.markResolved === 'boolean') {
    await admin
      .from('support_threads')
      .update({ status: body.markResolved ? 'resolved' : 'open' })
      .eq('id', threadId)
  }

  return { ok: true, threadId }
})
