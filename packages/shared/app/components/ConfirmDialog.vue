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
      <div class="flex items-start gap-3.5 py-1">
        <span
          class="grid size-12 shrink-0 place-items-center rounded-2xl"
          :class="
            confirmColor === 'error'
              ? 'bg-error/10 text-error'
              : confirmColor === 'success'
                ? 'bg-success/10 text-success'
                : 'bg-primary/10 text-primary'
          "
        >
          <UIcon :name="icon" class="size-6" />
        </span>
        <p class="pt-1 text-sm leading-relaxed text-default">
          {{ message }}
        </p>
      </div>
    </template>

    <template #footer>
      <div class="grid w-full grid-cols-2 gap-2.5 sm:flex sm:justify-end">
        <UButton
          size="lg"
          color="neutral"
          variant="outline"
          :label="cancelLabel"
          class="min-h-11 justify-center rounded-2xl px-5 font-bold"
          @click="emit('close', false)"
        />
        <UButton
          size="lg"
          :color="confirmColor"
          variant="solid"
          :label="confirmLabel"
          class="min-h-11 justify-center rounded-2xl px-6 font-extrabold"
          @click="emit('close', true)"
        />
      </div>
    </template>
  </UModal>
</template>
