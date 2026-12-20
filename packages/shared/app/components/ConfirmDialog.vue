<script setup lang="ts">
// oxlint-disable-next-line vue/define-props-destructuring
withDefaults(
  defineProps<{
    title?: string
    message: string
    confirmLabel?: string
    cancelLabel?: string
    confirmColor?:
      | 'primary'
      | 'secondary'
      | 'error'
      | 'warning'
      | 'success'
      | 'neutral'
      | 'info'
      | undefined
    icon?: string
  }>(),
  {
    title: 'Confirm Action',
    confirmLabel: 'Confirm',
    cancelLabel: 'Cancel',
    confirmColor: 'error',
    icon: 'i-mdi-alert-circle-outline'
  }
)

const emit = defineEmits<{
  close: [confirmed: boolean]
}>()
</script>

<template>
  <UModal :title="title" :close="{ onClick: () => emit('close', false) }">
    <template #body>
      <div class="flex items-start gap-3">
        <span
          class="grid size-10 shrink-0 place-items-center rounded-full"
          :class="
            confirmColor === 'error' ? 'bg-error/10 text-error' : 'bg-primary/10 text-primary'
          "
        >
          <UIcon :name="icon" class="size-5" />
        </span>
        <p class="pt-1.5 text-sm leading-relaxed text-default">
          {{ message }}
        </p>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          :label="cancelLabel"
          @click="emit('close', false)"
        />
        <UButton
          :color="confirmColor"
          variant="solid"
          :label="confirmLabel"
          class="rounded-full px-5 font-semibold"
          @click="emit('close', true)"
        />
      </div>
    </template>
  </UModal>
</template>
