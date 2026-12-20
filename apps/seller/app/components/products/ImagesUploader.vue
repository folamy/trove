<script setup lang="ts">
const { initialImages = [] } = defineProps<{
  initialImages?: string[]
}>()

const emit = defineEmits<{
  (
    ...args:
      | [e: 'onFilesAdded', val: File[]]
      | [e: 'onDeleteImage', val: string]
      | [e: 'onChangeCoverImg', val: string]
      | [e: 'onDeletePendingFiles', val: File]
  ): void
}>()

const CONFIG: ValidatorConfig = { ...PRODUCT_IMAGE_VALIDATOR }

const existingImages = ref<string[]>([])
const pendingItems = ref<{ key: string; file: File; previewUrl: string }[]>([])
const photoErrors = ref<string[]>([])
const fileInputRef = ref<HTMLInputElement | null>(null)

watch(
  () => initialImages,
  newImages => {
    existingImages.value = Array.isArray(newImages)
      ? newImages.filter((u): u is string => typeof u === 'string')
      : []
  },
  { immediate: true }
)

const totalCount = computed(() => existingImages.value.length + pendingItems.value.length)

function formatBytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

async function handleFileSelect(e: Event) {
  const input = e.target as HTMLInputElement
  const rawFiles = [...(input.files ?? [])]
  input.value = ''
  if (!rawFiles.length) {
    return
  }

  photoErrors.value = []

  const { validFiles, errors } = await useValidateUploadedImages(
    rawFiles,
    { ...CONFIG, existFilesLength: totalCount.value },
    formatBytes
  )
  photoErrors.value = errors

  const remainingSlots = Math.max(0, CONFIG.maxFilesCount! - totalCount.value)
  const accepted = validFiles.slice(0, remainingSlots).map(file => ({
    key: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
    file,
    previewUrl: URL.createObjectURL(file)
  }))

  pendingItems.value = [...pendingItems.value, ...accepted]
  emit(
    'onFilesAdded',
    pendingItems.value.map(p => p.file)
  )
}

function deleteExisting(imgUrl: string) {
  const index = existingImages.value.indexOf(imgUrl)
  if (index !== -1) {
    existingImages.value.splice(index, 1)
    emit('onDeleteImage', imgUrl)
  }
}

function deletePending(key: string) {
  const index = pendingItems.value.findIndex(p => p.key === key)
  if (index !== -1) {
    const [removed] = pendingItems.value.splice(index, 1)
    if (removed) {
      URL.revokeObjectURL(removed.previewUrl)
      emit('onDeletePendingFiles', removed.file)
    }
  }
}

function makePrimaryExisting(imgUrl: string) {
  const index = existingImages.value.indexOf(imgUrl)
  if (index > 0) {
    const [selected] = existingImages.value.splice(index, 1)
    if (selected) {
      existingImages.value.unshift(selected)
      emit('onChangeCoverImg', imgUrl)
    }
  }
}
</script>

<template>
  <div class="w-full space-y-2">
    <input
      ref="fileInputRef"
      type="file"
      multiple
      accept="image/jpeg,image/jpg,image/png,image/webp"
      class="hidden"
      @change="handleFileSelect"
    />

    <div class="flex flex-wrap items-center gap-2.5">
      <!-- Add Tile -->
      <button
        v-if="totalCount < CONFIG.maxFilesCount!"
        type="button"
        class="grid size-20 shrink-0 place-items-center rounded-xl border-2 border-dashed border-default bg-muted/20 text-muted transition hover:border-primary hover:text-primary"
        aria-label="Add product photos"
        @click="fileInputRef?.click()"
      >
        <UIcon name="i-mdi-plus" class="size-7" />
      </button>

      <!-- Existing Server Images -->
      <div
        v-for="(img, idx) in existingImages"
        :key="img"
        class="relative size-20 shrink-0 overflow-hidden rounded-xl border border-default bg-muted/40"
      >
        <img :src="img" alt="Product photo" class="size-full object-cover" />

        <UBadge
          v-if="idx === 0"
          color="primary"
          variant="solid"
          size="xs"
          label="Cover"
          class="absolute top-1 left-1"
        />

        <UButton
          v-else
          round
          size="xs"
          color="success"
          variant="solid"
          icon="i-mdi-star-outline"
          aria-label="Set as cover image"
          class="absolute top-1 left-1"
          @click="makePrimaryExisting(img)"
        />

        <UButton
          round
          size="xs"
          color="error"
          variant="solid"
          icon="i-mdi-delete"
          aria-label="Delete image"
          class="absolute top-1 right-1"
          @click="deleteExisting(img)"
        />
      </div>

      <!-- Newly Selected Local Files -->
      <div
        v-for="item in pendingItems"
        :key="item.key"
        class="relative size-20 shrink-0 overflow-hidden rounded-xl border border-default bg-muted/40"
      >
        <img
          :src="item.previewUrl"
          :alt="item.file.name"
          class="size-full object-cover rounded-xl"
        />

        <UButton
          round
          size="xs"
          color="error"
          variant="solid"
          icon="i-mdi-close"
          aria-label="Remove file"
          class="absolute top-1 right-1"
          @click="deletePending(item.key)"
        />
      </div>
    </div>

    <ul v-if="photoErrors.length > 0" class="list-disc pl-5 text-xs font-semibold text-error">
      <li v-for="text in photoErrors" :key="text">{{ text }}</li>
    </ul>
  </div>
</template>
