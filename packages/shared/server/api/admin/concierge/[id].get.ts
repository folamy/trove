export default defineEventHandler(async event => {
  const { admin } = await requireAdmin(event, 'support_admin')
  const threadId = getRouterParam(event, 'id')

  if (!threadId) {
    throw createError({ statusCode: 400, statusMessage: 'Missing thread ID' })
  }

  const { data: messages, error } = await admin
    .from('support_messages')
    .select('*')
    .eq('thread_id', threadId)
    .order('created_at', { ascending: true })
    .limit(200)

  if (error) {
    throw createError({ statusCode: 500, statusMessage: error.message })
  }

  await admin.from('support_threads').update({ admin_unread_count: 0 }).eq('id', threadId)

  return messages ?? []
})
