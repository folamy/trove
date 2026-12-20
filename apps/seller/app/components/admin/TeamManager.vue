<script setup lang="ts">
type AdminRole = 'support_admin' | 'ops_admin' | 'super_admin'

interface TeamMemberRow {
  id: string
  full_name?: string | null
  email?: string | null
  admin_role?: AdminRole | null
}

const emit = defineEmits<{
  mutated: []
}>()

const user = useSupabaseUser()
const { confirm } = useConfirmDialog()
const requestHeaders = useRequestHeaders(['cookie'])
const currentUid = computed(() => user.value?.sub ?? user.value?.id ?? null)

const inviteEmail = ref('')
const inviteRole = ref<AdminRole>('support_admin')
const saving = ref(false)
const busyId = ref<string | null>(null)

const {
  data: team,
  status,
  refresh
} = await useAsyncData<TeamMemberRow[]>(
  'admin-team',
  () => $fetch<TeamMemberRow[]>('/api/admin/team', { headers: requestHeaders }),
  { default: () => [] }
)

const roleOptions: { label: string; value: AdminRole; description: string }[] = [
  {
    label: 'Support Admin',
    value: 'support_admin',
    description: 'View overview, inspect sellers, resolve disputes & override stuck orders'
  },
  {
    label: 'Operations Admin',
    value: 'ops_admin',
    description: 'All Support permissions + approve, process & mark seller payouts paid'
  },
  {
    label: 'Super Admin',
    value: 'super_admin',
    description: 'Full access: verify/suspend/remove sellers & manage admin team roles'
  }
]

function getRoleBadgeColor(role?: string | null) {
  if (role === 'super_admin') {
    return 'error' as const
  }
  if (role === 'ops_admin') {
    return 'warning' as const
  }
  return 'info' as const
}

async function handleAssignRole() {
  const email = inviteEmail.value.trim().toLowerCase()
  if (!email) {
    notify({ message: 'Please enter the team member’s registered email', type: 'warning' })
    return
  }

  saving.value = true
  try {
    await $fetch('/api/admin/team/role', {
      method: 'POST',
      body: { email, role: inviteRole.value }
    })
    notify({ message: `Updated admin role for ${email}`, type: 'positive' })
    inviteEmail.value = ''
    await refresh()
    emit('mutated')
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not update admin role',
      type: 'negative'
    })
  } finally {
    saving.value = false
  }
}

async function handleChangeMemberRole(member: TeamMemberRow, nextRole: AdminRole) {
  if (!member.email) {
    return
  }
  busyId.value = member.id
  try {
    await $fetch('/api/admin/team/role', {
      method: 'POST',
      body: { email: member.email, role: nextRole }
    })
    notify({ message: 'Admin permissions updated', type: 'positive' })
    await refresh()
    emit('mutated')
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not change role',
      type: 'negative'
    })
  } finally {
    busyId.value = null
  }
}

async function handleRevokeAdmin(member: TeamMemberRow) {
  if (!member.email) {
    return
  }
  const ok = await confirm({
    title: 'Remove Admin Access',
    message: `Revoke all admin privileges from ${member.full_name || member.email}?`,
    confirmLabel: 'Remove Admin',
    confirmColor: 'error'
  })
  if (!ok) {
    return
  }

  busyId.value = member.id
  try {
    await $fetch('/api/admin/team/role', {
      method: 'POST',
      body: { email: member.email, role: null }
    })
    notify({ message: 'Admin access revoked', type: 'info' })
    await refresh()
    emit('mutated')
  } catch (error) {
    notify({
      message: error instanceof Error ? error.message : 'Could not revoke admin access',
      type: 'negative'
    })
  } finally {
    busyId.value = null
  }
}
</script>

<template>
  <div class="space-y-5">
    <!-- Add / Promote Team Member Card -->
    <div class="space-y-4 rounded-2xl border border-default bg-default p-5">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-base font-bold text-highlighted">Grant or Update Admin Access</h3>
          <p class="text-xs text-muted">
            Enter the email of an existing Trove account and select their permission level.
          </p>
        </div>
        <UButton
          round
          size="xs"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          :loading="status === 'pending'"
          @click="refresh()"
        />
      </div>

      <form class="grid grid-cols-1 gap-3 sm:grid-cols-12" @submit.prevent="handleAssignRole">
        <div class="sm:col-span-5">
          <UInput
            v-model="inviteEmail"
            type="email"
            icon="i-mdi-email-outline"
            placeholder="teammate@example.com"
            class="w-full"
          />
        </div>

        <div class="sm:col-span-4">
          <USelect
            v-model="inviteRole"
            :items="roleOptions.map(r => ({ label: r.label, value: r.value }))"
            value-key="value"
            class="w-full"
          />
        </div>

        <div class="sm:col-span-3">
          <UButton
            type="submit"
            block
            color="primary"
            variant="solid"
            icon="i-mdi-shield-plus-outline"
            label="Save Role"
            class="rounded-full font-bold"
            :loading="saving"
          />
        </div>
      </form>

      <div class="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-3">
        <div
          v-for="r in roleOptions"
          :key="r.value"
          class="rounded-xl border border-default bg-muted/20 p-3 text-xs"
        >
          <div class="font-bold text-highlighted">{{ r.label }}</div>
          <p class="mt-0.5 text-[11px] text-muted">{{ r.description }}</p>
        </div>
      </div>
    </div>

    <!-- Current Admin Team List -->
    <div class="space-y-2.5">
      <article
        v-for="member in team"
        :key="member.id"
        class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-default bg-default p-4"
      >
        <div>
          <div class="flex items-center gap-2">
            <span class="text-sm font-bold text-highlighted">
              {{ member.full_name || 'Admin User' }}
            </span>
            <UBadge
              :color="getRoleBadgeColor(member.admin_role)"
              variant="subtle"
              size="xs"
              class="uppercase"
            >
              {{ (member.admin_role || 'super_admin').replace('_', ' ') }}
            </UBadge>
            <UBadge v-if="member.id === currentUid" color="neutral" variant="soft" size="xs">
              You
            </UBadge>
          </div>
          <div class="text-xs text-muted">{{ member.email }}</div>
        </div>

        <div v-if="member.id !== currentUid" class="flex flex-wrap items-center gap-2">
          <USelect
            :model-value="(member.admin_role || 'support_admin') as AdminRole"
            :items="roleOptions.map(r => ({ label: r.label, value: r.value }))"
            value-key="value"
            class="w-40"
            :disabled="busyId === member.id"
            @update:model-value="val => handleChangeMemberRole(member, val as AdminRole)"
          />

          <UButton
            round
            size="xs"
            color="error"
            variant="ghost"
            icon="i-mdi-account-remove-outline"
            aria-label="Revoke admin access"
            :loading="busyId === member.id"
            @click="handleRevokeAdmin(member)"
          />
        </div>
      </article>
    </div>
  </div>
</template>
