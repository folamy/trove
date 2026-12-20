<script setup lang="ts">
const itemSpecs = defineModel<ItemSpecification[]>({ required: true })

function addSpec() {
  itemSpecs.value.push({
    name: '',
    value: ''
  })
}

function removeSpecRow(index: number) {
  itemSpecs.value.splice(index, 1)
}

function isDuplicateSpec(index: number): boolean {
  const current = itemSpecs.value[index]
  const currName = current?.name?.trim().toLowerCase()
  if (!currName) {
    return false
  }

  return itemSpecs.value.some((other, otherIdx) => {
    if (otherIdx === index) {
      return false
    }
    return other.name?.trim().toLowerCase() === currName
  })
}
</script>

<template>
  <div class="space-y-3 rounded-2xl border border-default bg-default p-4">
    <div class="flex items-start justify-between gap-2">
      <div>
        <h3 class="text-base font-bold text-highlighted">Specifications (Optional)</h3>
        <p class="text-xs text-muted">
          Add product details such as material, weight, dimensions, or warranty.
        </p>
      </div>

      <UButton
        size="xs"
        color="primary"
        variant="outline"
        icon="i-mdi-plus"
        label="Add Spec"
        class="shrink-0 rounded-full px-3"
        @click="addSpec"
      />
    </div>

    <p v-if="itemSpecs.length === 0" class="py-1 text-xs text-muted"> No specifications added. </p>

    <div v-else class="space-y-2.5 pt-1">
      <div
        v-for="(spec, idx) in itemSpecs"
        :key="idx"
        class="rounded-xl border border-default bg-muted/20 p-3"
      >
        <div class="flex items-start gap-2">
          <div class="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
            <UFormField
              label="Attribute *"
              :error="isDuplicateSpec(idx) ? 'Duplicate specification' : undefined"
            >
              <UInput
                v-model="spec.name"
                placeholder="e.g., Material, Weight"
                size="sm"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Value *">
              <UInput
                v-model="spec.value"
                placeholder="e.g., 100% Cotton, 1.5 kg"
                size="sm"
                class="w-full"
              />
            </UFormField>
          </div>

          <UButton
            round
            size="xs"
            color="error"
            variant="ghost"
            icon="i-mdi-delete-outline"
            aria-label="Remove specification"
            class="mt-6 shrink-0"
            @click="removeSpecRow(idx)"
          />
        </div>
      </div>
    </div>
  </div>
</template>
