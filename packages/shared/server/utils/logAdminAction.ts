import type { serverSupabaseServiceRole } from '#supabase/server'

type AdminSupabaseClient = ReturnType<typeof serverSupabaseServiceRole<Database>>

export async function logAdminAction(
  admin: AdminSupabaseClient,
  params: {
    actorId: string
    actorEmail?: string | null
    actorRole: string
    actionType: string
    targetId?: string | null
    summary: string
    metadata?: Record<string, unknown>
  }
) {
  await admin.from('admin_audit_logs').insert({
    actor_id: params.actorId,
    actor_email: params.actorEmail ?? null,
    actor_role: params.actorRole,
    action_type: params.actionType,
    target_id: params.targetId ?? null,
    summary: params.summary,
    metadata: (params.metadata ?? {}) as NonNullable<Json>
  })
}
