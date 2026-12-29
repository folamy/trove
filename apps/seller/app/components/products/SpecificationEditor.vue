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
  <div class="space-y-4 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-5">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 class="text-base font-extrabold text-highlighted">Specifications</h3>
        <p class="text-xs text-muted">
          Highlight material, weight, dimensions, or warranty details.
        </p>
      </div>

      <UButton
        size="md"
        color="primary"
        variant="soft"
        icon="i-mdi-plus"
        label="Add Spec"
        class="min-h-10 shrink-0 rounded-full px-4 font-bold"
        @click="addSpec"
      />
    </div>

    <div
      v-if="itemSpecs.length === 0"
      class="rounded-2xl border border-dashed border-default p-5 text-center text-xs text-muted"
    >
      No specifications added yet. Tap <strong>Add Spec</strong> to list technical details.
    </div>

    <div v-else class="space-y-3">
      <div
        v-for="(spec, idx) in itemSpecs"
        :key="idx"
        class="space-y-2.5 rounded-2xl border border-default bg-elevated/40 p-3.5"
      >
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-extrabold tracking-wider text-muted uppercase">
            Spec #{{ idx + 1 }}
          </span>
          <UButton
            size="sm"
            color="error"
            variant="ghost"
            icon="i-mdi-delete-outline"
            label="Remove"
            class="min-h-9 rounded-xl font-semibold"
            @click="removeSpecRow(idx)"
          />
        </div>

        <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <UFormField
            label="Attribute *"
            :error="isDuplicateSpec(idx) ? 'Duplicate specification' : undefined"
          >
            <UInput
              v-model="spec.name"
              placeholder="e.g., Material, Weight"
              size="md"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Value *">
            <UInput
              v-model="spec.value"
              placeholder="e.g., 100% Cotton, 1.5 kg"
              size="md"
              class="w-full"
            />
          </UFormField>
        </div>
      </div>
    </div>
  </div>
</template>
