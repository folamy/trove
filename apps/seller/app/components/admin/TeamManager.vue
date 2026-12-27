<script setup lang="ts">
type AdminRole = 'support_admin' | 'ops_admin' | 'super_admin'

interface ActiveAdminRow {
  id: string
  full_name?: string | null
  email?: string | null
  admin_role?: AdminRole | null
  created_at: string
}

interface PendingInviteRow {
  email: string
  admin_role: AdminRole
  created_at: string
}

interface AdminTeamPayload {
  activeAdmins: ActiveAdminRow[]
  pendingInvites: PendingInviteRow[]
}

const emit = defineEmits<{
  mutated: []
}>()

const user = useSupabaseUser()
const { confirm } = useConfirmDialog()
const requestHeaders = useRequestHeaders(['cookie'])

const currentUserEmail = computed(() =>
  String(user.value?.email || '')
    .toLowerCase()
    .trim()
)

const inviteForm = reactive({
  email: '',
  adminRole: 'support_admin' as AdminRole
})

const inviting = ref(false)
const busyEmail = ref<string | null>(null)

const roleOptions: { label: string; value: AdminRole }[] = [
  { label: 'Support Admin (Concierge, Disputes & Orders)', value: 'support_admin' },
  { label: 'Operations Admin (Support + Payouts)', value: 'ops_admin' },
  { label: 'Super Admin (Full Control, KYC & Team)', value: 'super_admin' }
]

const {
  data: teamData,
  status,
  refresh
} = await useAsyncData<AdminTeamPayload>(
  'admin-team-allowlist',
  () => $fetch<AdminTeamPayload>('/api/admin/team', { headers: requestHeaders }),
  {
    default: () => ({
      activeAdmins: [],
      pendingInvites: []
    })
  }
)

async function handleAuthorizeStaff() {
  const email = inviteForm.email.toLowerCase().trim()
  if (!email || !email.includes('@')) {
    notify({ message: 'Enter a valid staff email address', type: 'warning' })
    return
  }

  inviting.value = true
  try {
    const res = await $fetch<{ ok: boolean; activatedImmediately: boolean }>('/api/admin/team', {
      method: 'POST',
      body: {
        email,
        adminRole: inviteForm.adminRole
      }
    })

    notify({
      message: res.activatedImmediately
        ? `${email} promoted immediately to ${inviteForm.adminRole.replace('_', ' ')}`
        : `${email} added to Staff Allowlist — they can now sign in via Google on /admin/login`,
      type: 'positive'
    })

    inviteForm.email = ''
    inviteForm.adminRole = 'support_admin'
    await refresh()
    emit('mutated')
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not authorize staff email',
      type: 'negative'
    })
  } finally {
    inviting.value = false
  }
}

async function handleRoleChange(email: string | null | undefined, nextRole: AdminRole) {
  if (!email) {
    return
  }

  busyEmail.value = email
  try {
    await $fetch('/api/admin/team', {
      method: 'POST',
      body: { email, adminRole: nextRole }
    })
    notify({ message: `Updated ${email} to ${nextRole.replace('_', ' ')}`, type: 'positive' })
    await refresh()
    emit('mutated')
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not update role',
      type: 'negative'
    })
  } finally {
    busyEmail.value = null
  }
}

async function handleRevokeAccess(email: string | null | undefined, isPending = false) {
  if (!email) {
    return
  }

  const ok = await confirm({
    title: isPending ? 'Cancel Staff Invite' : 'Revoke Admin Access',
    message: isPending
      ? `Remove ${email} from the Staff Allowlist? They will no longer be able to register on /admin/login.`
      : `Revoke all admin privileges for ${email}? They will immediately lose access to the Admin Portal.`,
    confirmLabel: isPending ? 'Remove Invite' : 'Revoke Access',
    confirmColor: 'error'
  })

  if (!ok) {
    return
  }

  busyEmail.value = email
  try {
    await $fetch('/api/admin/team/revoke', {
      method: 'POST',
      body: { email }
    })
    notify({
      message: isPending ? `Removed invite for ${email}` : `Revoked admin access for ${email}`,
      type: 'info'
    })
    await refresh()
    emit('mutated')
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not revoke access',
      type: 'negative'
    })
  } finally {
    busyEmail.value = null
  }
}

function getRoleBadgeColor(role?: string | null) {
  if (role === 'super_admin') {
    return 'primary' as const
  }
  if (role === 'ops_admin') {
    return 'warning' as const
  }
  return 'info' as const
}
</script>
<template>
  <div class="space-y-5">
    <!-- Authorize New Staff Email Card -->
    <div class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6">
      <div>
        <h2 class="text-base font-extrabold text-highlighted">Authorize New Staff Member</h2>
        <p class="mt-0.5 text-xs text-muted">
          Only emails listed here can sign in or register through <strong>/admin/login</strong>. If
          the staff member already has a Trove account, access is granted immediately.
        </p>
      </div>

      <form class="grid grid-cols-1 gap-3 sm:grid-cols-12" @submit.prevent="handleAuthorizeStaff">
        <UFormField label="Staff Google / Work Email *" class="sm:col-span-5">
          <UInput
            v-model="inviteForm.email"
            size="lg"
            type="email"
            icon="i-mdi-email-plus-outline"
            placeholder="staff@trove.cv"
            class="w-full"
          />
        </UFormField>

        <UFormField label="Assigned Admin Role *" class="sm:col-span-4">
          <USelect
            v-model="inviteForm.adminRole"
            size="lg"
            :items="roleOptions"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <div class="flex items-end sm:col-span-3">
          <UButton
            type="submit"
            block
            size="lg"
            color="primary"
            variant="solid"
            icon="i-mdi-shield-plus-outline"
            label="Authorize Email"
            class="min-h-11 rounded-2xl font-extrabold"
            :loading="inviting"
            :disabled="inviting || !inviteForm.email.trim()"
          />
        </div>
      </form>
    </div>

    <!-- Pending Allowlist Invites -->
    <div
      v-if="teamData.pendingInvites.length > 0"
      class="space-y-3 rounded-3xl border border-warning/40 bg-warning/5 p-4 sm:p-6"
    >
      <div>
        <h3 class="text-sm font-extrabold text-highlighted">
          Authorized Allowlist — Awaiting First Sign-In ({{ teamData.pendingInvites.length }})
        </h3>
        <p class="text-xs text-muted">
          These staff emails are pre-approved and will receive their assigned role automatically
          when they sign in at <strong>/admin/login</strong>.
        </p>
      </div>

      <div class="divide-y divide-default rounded-2xl border border-default bg-default">
        <div
          v-for="inv in teamData.pendingInvites"
          :key="inv.email"
          class="flex flex-wrap items-center justify-between gap-3 p-4 text-xs"
        >
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm font-extrabold text-highlighted">{{ inv.email }}</span>
              <UBadge
                :color="getRoleBadgeColor(inv.admin_role)"
                variant="subtle"
                size="xs"
                class="font-extrabold uppercase"
              >
                {{ inv.admin_role.replace('_', ' ') }}
              </UBadge>
            </div>
            <div class="text-[11px] text-muted">
              Invited {{ new Date(inv.created_at).toLocaleDateString() }}
            </div>
          </div>

          <UButton
            size="md"
            color="error"
            variant="soft"
            icon="i-mdi-close-circle-outline"
            label="Remove Invite"
            class="min-h-10 rounded-full px-4 font-bold"
            :loading="busyEmail === inv.email"
            @click="handleRevokeAccess(inv.email, true)"
          />
        </div>
      </div>
    </div>

    <!-- Active Admin Team Members -->
    <div class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6">
      <div class="flex items-center justify-between border-b border-default pb-3.5">
        <div>
          <h3 class="text-base font-extrabold text-highlighted">
            Active Admin Staff ({{ teamData.activeAdmins.length }})
          </h3>
          <p class="text-xs text-muted">Manage active team roles or revoke access</p>
        </div>

        <UButton
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          aria-label="Refresh team"
          class="min-h-10 min-w-10 justify-center rounded-xl"
          :loading="status === 'pending'"
          @click="refresh()"
        />
      </div>

      <div class="divide-y divide-default">
        <div
          v-for="member in teamData.activeAdmins"
          :key="member.id"
          class="flex flex-col justify-between gap-3 py-4 text-xs first:pt-1 last:pb-1 sm:flex-row sm:items-center"
        >
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm font-extrabold text-highlighted">
                {{ member.full_name || 'Staff Member' }}
              </span>
              <UBadge
                :color="getRoleBadgeColor(member.admin_role)"
                variant="subtle"
                size="xs"
                class="font-extrabold uppercase"
              >
                {{ (member.admin_role || 'support_admin').replace('_', ' ') }}
              </UBadge>
              <UBadge
                v-if="String(member.email || '').toLowerCase() === currentUserEmail"
                color="success"
                variant="soft"
                size="xs"
                label="You"
                class="font-bold"
              />
            </div>
            <div class="text-muted">{{ member.email }}</div>
          </div>

          <div
            v-if="String(member.email || '').toLowerCase() !== currentUserEmail"
            class="flex flex-wrap items-center gap-2"
          >
            <USelect
              :model-value="member.admin_role || 'support_admin'"
              :items="[
                { label: 'Support Admin', value: 'support_admin' },
                { label: 'Operations Admin', value: 'ops_admin' },
                { label: 'Super Admin', value: 'super_admin' }
              ]"
              value-key="value"
              size="md"
              class="w-44"
              :disabled="busyEmail === member.email"
              @update:model-value="val => handleRoleChange(member.email, val as AdminRole)"
            />

            <UButton
              size="md"
              color="error"
              variant="outline"
              icon="i-mdi-account-remove-outline"
              label="Revoke"
              class="min-h-10 rounded-full px-4 font-bold"
              :loading="busyEmail === member.email"
              @click="handleRevokeAccess(member.email, false)"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
