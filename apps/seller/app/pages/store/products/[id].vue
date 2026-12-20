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
  <div class="mx-auto max-w-5xl p-4 sm:p-6">
    <div v-if="status === 'pending'" class="space-y-4">
      <USkeleton class="h-12 rounded-xl" />
      <USkeleton class="h-96 rounded-2xl" />
    </div>

    <div
      v-else-if="!item"
      class="flex flex-col items-center justify-center gap-3 rounded-2xl border border-default bg-default px-4 py-16 text-center"
    >
      <UIcon name="i-mdi-alert-circle-outline" class="size-12 text-error" />
      <h2 class="text-lg font-bold text-highlighted">Product not found</h2>
      <p class="text-xs text-muted">
        This product does not exist or belongs to another seller account.
      </p>
      <UButton
        color="primary"
        variant="solid"
        label="Back to Products"
        to="/store/products"
        class="mt-1 rounded-full px-5 font-semibold"
      />
    </div>

    <ProductsProductForm v-else :initial-item="item" />
  </div>
</template>
