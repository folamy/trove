<script setup lang="ts">
const model = defineModel({ type: String, default: '' })
const editorRef = ref<HTMLElement | null>(null)

function exec(cmd: string) {
  document.execCommand(cmd, false)
  if (editorRef.value) {
    model.value = editorRef.value.innerHTML
  }
}

function handleInput() {
  if (editorRef.value) {
    model.value = editorRef.value.innerHTML
  }
}

watch(
  model,
  val => {
    if (editorRef.value && editorRef.value.innerHTML !== val) {
      editorRef.value.innerHTML = val || ''
    }
  },
  { immediate: true }
)

onMounted(() => {
  if (editorRef.value && model.value) {
    editorRef.value.innerHTML = model.value
  }
})

const actions = [
  { cmd: 'bold', icon: 'i-mdi-format-bold', label: 'Bold' },
  { cmd: 'italic', icon: 'i-mdi-format-italic', label: 'Italic' },
  { cmd: 'underline', icon: 'i-mdi-format-underline', label: 'Underline' },
  { cmd: 'insertUnorderedList', icon: 'i-mdi-format-list-bulleted', label: 'Bullet list' },
  { cmd: 'insertOrderedList', icon: 'i-mdi-format-list-numbered', label: 'Numbered list' },
  { cmd: 'removeFormat', icon: 'i-mdi-format-clear', label: 'Clear formatting' }
]
</script>

<template>
  <div
    class="w-full overflow-hidden rounded-2xl border border-default bg-default transition focus-within:border-primary"
  >
    <div
      class="flex flex-wrap items-center gap-1.5 border-b border-default bg-elevated/50 px-2.5 py-2"
    >
      <UButton
        v-for="act in actions"
        :key="act.cmd"
        size="sm"
        color="neutral"
        variant="ghost"
        :icon="act.icon"
        :aria-label="act.label"
        class="min-h-9 min-w-9 justify-center rounded-xl"
        @click.prevent="exec(act.cmd)"
      />
    </div>

    <div
      ref="editorRef"
      contenteditable="true"
      aria-label="Description editor"
      class="prose prose-sm min-h-32 max-w-none p-3.5 text-sm leading-relaxed text-default focus:outline-none dark:prose-invert"
      @input="handleInput"
    />
  </div>
</template>
