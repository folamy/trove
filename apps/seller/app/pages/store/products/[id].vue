<script setup lang="ts">
type ItemRow = Database['public']['Tables']['items']['Row']

definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

const route = useRoute()
const supabase = useSupabaseClient<Database>()
const itemId = computed(() => String(route.params.id))
const { pageTitle, setPageTitle } = usePageTitle()

const { data: item, status } = await useAsyncData<ItemRow | null>(
  () => `seller-edit-item-${itemId.value}`,
  async () => {
    const {
      data: { user }
    } = await supabase.auth.getUser()
    if (!user) {
      return null
    }

    const { data, error } = await supabase
      .from('items')
      .select('*')
      .eq('item_id', itemId.value)
      .eq('seller_id', user.id)
      .maybeSingle()

    if (error) {
      console.error('Error loading item for edit:', error.message)
      return null
    }
    return data
  },
  {
    watch: [itemId]
  }
)

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: item.value ? `Edit: ${item.value.name}` : 'Edit Product',
    caption: 'Update product details, photos, variants, and inventory'
  })
})
</script>

<template>
  <div class="mx-auto max-w-7xl p-4 sm:p-6">
    <div v-if="status === 'pending'" class="space-y-5">
      <USkeleton class="h-18 rounded-3xl" />
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <USkeleton class="h-96 rounded-3xl lg:col-span-8" />
        <USkeleton class="h-96 rounded-3xl lg:col-span-4" />
      </div>
    </div>

    <div
      v-else-if="!item"
      class="flex flex-col items-center justify-center gap-3 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-xs"
    >
      <span class="grid size-14 place-items-center rounded-2xl bg-error/10 text-error">
        <UIcon name="i-mdi-alert-circle-outline" class="size-8" />
      </span>
      <h2 class="text-lg font-extrabold text-highlighted">Product not found</h2>
      <p class="max-w-sm text-xs text-muted">
        This product does not exist or belongs to another seller account.
      </p>
      <UButton
        size="lg"
        color="primary"
        variant="solid"
        icon="i-mdi-arrow-left"
        label="Back to Products"
        to="/store/products"
        class="mt-1 min-h-11 rounded-full px-6 font-extrabold"
      />
    </div>

    <ProductsProductForm v-else :initial-item="item" />
  </div>
</template>
