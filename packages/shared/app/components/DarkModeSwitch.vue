<template>
  <UColorModeSelect
    color="neutral"
    variant="ghost"
    :ui="{
      content: 'min-w-36 rounded-2xl p-1 shadow-xl',
      item: 'min-h-12 cursor-pointer rounded-xl font-semibold items-center',
      base: 'flex size-10 sm:size-11 cursor-pointer items-center justify-center rounded-xl bg-transparent p-0 transition hover:bg-muted/70 active:scale-95',
      leading: 'static inset-auto flex items-center justify-center p-0',
      trailing: 'hidden',
      value: 'hidden'
    }"
  >
    <template #fallback>
      <UButton
        loading
        round
        size="md"
        variant="ghost"
        color="neutral"
        class="size-10 justify-center rounded-xl sm:size-11"
      />
    </template>
  </UColorModeSelect>
</template>
