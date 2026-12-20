<template>
  <UColorModeSelect
    color="neutral"
    variant="ghost"
    :ui="{
      content: 'min-w-fit ring-0',
      item: 'cursor-pointer',
      base: 'size-9 p-0 flex items-center active:bg-tansparent bg-transparent justify-center rounded-full cursor-pointer',
      // base: 'bg-transparent!  focus:bg-transparent  hover:bg-default! size-9 p-0 flex items-center justify-center rounded-md cursor-pointer',
      leading: 'static inset-auto p-0 flex items-center justify-center',
      trailing: 'hidden',
      value: 'hidden'
    }"
  >
    <template #fallback>
      <UButton loading round variant="ghost" color="neutral" />
    </template>
  </UColorModeSelect>
</template>
