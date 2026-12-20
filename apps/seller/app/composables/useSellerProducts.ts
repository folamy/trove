type ItemRow = Database['public']['Tables']['items']['Row']
// type ItemInsert = Database['public']['Tables']['items']['Insert']
type ItemUpdate = Database['public']['Tables']['items']['Update']
export type InventoryFilter = 'all' | 'published' | 'draft' | 'out_of_stock'

export interface SellerProductWithCategories extends ItemRow {
  categories: { name: string } | null
  sub_categories: { name: string } | null
  group_categories: { name: string } | null
}

const ITEM_WITH_CATEGORIES_SELECT = `
  *,
  categories ( name ),
  sub_categories ( name ),
  group_categories ( name )
` as const

export interface SellerTablePagination {
  sortBy: string
  descending: boolean
  page: number
  rowsPerPage: number
  rowsNumber: number
}

const BUCKET_NAME = 'item-images'

export function useSellerProducts() {
  const supabase = useSupabaseClient<Database>()
  const user = useSupabaseUser()

  const { sellerProfile } = useSellerProfile()
  const sellerId = computed(() => user.value?.sub ?? user.value?.id ?? null)

  async function resolveSellerId(): Promise<string | null> {
    if (sellerId.value) {
      return sellerId.value
    }
    const { data } = await supabase.auth.getUser()
    return data.user?.id ?? null
  }

  const search = ref('')
  const debouncedSearch = ref('')
  const filter = ref<InventoryFilter>('all')

  const pagination = useState<SellerTablePagination>('seller-products-pagination', () => ({
    sortBy: 'created_at',
    descending: true,
    page: 1,
    rowsPerPage: 15,
    rowsNumber: 0
  }))

  const stats = useState('seller-products-stats', () => ({
    total: 0,
    live: 0,
    outOfStock: 0
  }))

  // Debounce search input (350ms) and reset to page 1
  let searchTimer: ReturnType<typeof setTimeout> | null = null
  watch(search, val => {
    if (searchTimer) {
      clearTimeout(searchTimer)
    }
    searchTimer = setTimeout(() => {
      debouncedSearch.value = val.trim()
      pagination.value.page = 1
    }, 350)
  })

  // Reset to page 1 when filter chip changes
  watch(filter, () => {
    pagination.value.page = 1
  })

  async function fetchStats(uid: string) {
    const [totalRes, liveRes, outRes] = await Promise.all([
      supabase.from('items').select('item_id', { count: 'exact', head: true }).eq('seller_id', uid),
      supabase
        .from('items')
        .select('item_id', { count: 'exact', head: true })
        .eq('seller_id', uid)
        .eq('published', true),
      supabase
        .from('items')
        .select('item_id', { count: 'exact', head: true })
        .eq('seller_id', uid)
        .lte('qty_in_store', 0)
    ])

    stats.value = {
      total: totalRes.count ?? 0,
      live: liveRes.count ?? 0,
      outOfStock: outRes.count ?? 0
    }
  }

  const {
    data: products,
    status,
    error,
    refresh
  } = useAsyncData<SellerProductWithCategories[]>(
    'seller-own-products',
    async () => {
      const uid = await resolveSellerId()
      if (!uid) {
        return []
      }

      const { page, rowsPerPage, sortBy, descending } = pagination.value
      const from = (page - 1) * rowsPerPage
      const to = from + rowsPerPage - 1

      let query = supabase
        .from('items')
        .select(ITEM_WITH_CATEGORIES_SELECT, { count: 'exact' })
        .eq('seller_id', uid)

      if (debouncedSearch.value) {
        query = query.ilike('name', `%${debouncedSearch.value}%`)
      }
      if (filter.value === 'published') {
        query = query.eq('published', true)
      } else if (filter.value === 'draft') {
        query = query.eq('published', false)
      } else if (filter.value === 'out_of_stock') {
        query = query.lte('qty_in_store', 0)
      }

      const sortColumn = sortBy || 'created_at'
      const [{ data, count, error: fetchError }] = await Promise.all([
        query.order(sortColumn, { ascending: !descending }).range(from, to),
        fetchStats(uid)
      ])

      if (fetchError) {
        console.error('Error fetching seller products:', fetchError.message)
        return []
      }

      pagination.value.rowsNumber = count ?? 0
      return data ?? []
    },
    {
      default: () => [],
      watch: [
        sellerId,
        debouncedSearch,
        filter,
        () => pagination.value.page,
        () => pagination.value.rowsPerPage,
        () => pagination.value.sortBy,
        () => pagination.value.descending
      ]
    }
  )

  function onTableRequest(props: { pagination: SellerTablePagination }) {
    pagination.value.page = props.pagination.page
    pagination.value.rowsPerPage = props.pagination.rowsPerPage
    pagination.value.sortBy = props.pagination.sortBy
    pagination.value.descending = props.pagination.descending
  }

  const isSaving = ref(false)
  const isUploading = ref(false)

  // 2. Upload one or more image files to Supabase Storage
  async function uploadItemImages(files: File[], slug: string): Promise<string[]> {
    const uid = await resolveSellerId()
    if (!uid || !files.length) {
      return []
    }
    const imagesFolder = `stores/${sellerProfile.value?.business_name!.toLowerCase().replace(/ /g, '-')}`
    const storeFolder = `items/${slug}`

    isUploading.value = true
    const uploadedUrls: string[] = []

    try {
      for (const file of files) {
        const uniqueName = await makeHashFileName(file)
        const filePath = `${imagesFolder}/${storeFolder}/${uniqueName}`

        const { error: uploadError } = await supabase.storage
          .from(BUCKET_NAME)
          .upload(filePath, file, {
            cacheControl: '3600',
            upsert: false
          })

        if (uploadError) {
          throw uploadError
        }

        const { data: publicUrlData } = supabase.storage.from(BUCKET_NAME).getPublicUrl(filePath)

        uploadedUrls.push(publicUrlData.publicUrl)
      }

      return uploadedUrls
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to upload product image'
      notify({ message, type: 'negative' })
      return uploadedUrls
    } finally {
      isUploading.value = false
    }
  }

  // 3. Remove an image from Supabase Storage by its public URL
  async function removeItemImage(publicUrls: string[], itemSlug: string): Promise<boolean> {
    const imagesFolder = `stores/${sellerProfile.value?.business_name!.toLowerCase().replace(/ /g, '-')}`
    const storeFolder = `items/${itemSlug}`

    if (publicUrls.length > 0) {
      const filesToRemove = publicUrls.map(imgUrl => {
        const filename = imgUrl.substring(imgUrl.lastIndexOf('/') + 1)
        return `${imagesFolder}/${storeFolder}/${filename}`
      })

      const { error: deleteError } = await supabase.storage.from(BUCKET_NAME).remove(filesToRemove)

      if (deleteError) {
        console.warn('Could not delete image from storage:', deleteError.message)
        return false
      }
      return true
    }
    return false
  }

  // 4. Create a new product
  async function createItem(payload: ItemInsertPayload): Promise<ItemRow | null> {
    const uid = await resolveSellerId()
    if (!uid) {
      return null
    }

    isSaving.value = true
    try {
      const { data, error: insertError } = await supabase
        .from('items')
        .insert({
          ...payload,
          seller_id: uid,
          slug: payload.slug ? slugify(payload.slug) : slugify(payload.name)
        })
        .select(ITEM_WITH_CATEGORIES_SELECT)
        .single()

      if (insertError) {
        throw insertError
      }

      products.value = [data, ...products.value]
      notify({ message: 'Product created successfully!', type: 'positive' })
      return data
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to create product'
      notify({ message, type: 'negative' })
      return null
    } finally {
      isSaving.value = false
    }
  }

  // 5. Update an existing product
  async function updateItem(itemId: string, updates: ItemUpdate): Promise<ItemRow | null> {
    const uid = await resolveSellerId()
    if (!uid) {
      return null
    }

    isSaving.value = true
    try {
      const { data, error: updateError } = await supabase
        .from('items')
        .update({
          ...updates,
          updated_at: new Date().toISOString()
        })
        .eq('item_id', itemId)
        .eq('seller_id', uid)
        .select(ITEM_WITH_CATEGORIES_SELECT)
        .single()

      if (updateError) {
        console.error('Error updating product:', updateError.message)
        throw updateError
      }

      products.value = products.value.map(item => (item.item_id === itemId ? data : item))
      notify({ message: 'Product updated successfully!', type: 'positive', replace: false })
      return data
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update product'
      notify({ message, type: 'negative', replace: false })
      return null
    } finally {
      isSaving.value = false
    }
  }

  // 6. Quick stock adjustment (qty_in_store) from product table/list
  async function updateStock(itemId: string, newQty: number): Promise<boolean> {
    const safeQty = Math.max(0, Math.floor(newQty))
    const updated = await updateItem(itemId, { qty_in_store: safeQty })
    return Boolean(updated)
  }

  // 7. Quick publish/unpublish toggle
  async function togglePublished(item: ItemRow): Promise<boolean> {
    const nextPublished = !item.published
    const updated = await updateItem(item.item_id, { published: nextPublished })
    return Boolean(updated)
  }

  // 8. Delete a product and clean up its storage images
  async function deleteItem(item: ItemRow): Promise<boolean> {
    const uid = await resolveSellerId()
    if (!uid) {
      return false
    }

    isSaving.value = true
    try {
      const { error: deleteError } = await supabase
        .from('items')
        .delete()
        .eq('item_id', item.item_id)
        .eq('seller_id', uid)

      if (deleteError) {
        throw deleteError
      }

      if (Array.isArray(item.images)) {
        await Promise.allSettled(
          item.images.map(url =>
            typeof url === 'string'
              ? removeItemImage(item.images as string[], item.slug)
              : Promise.resolve(false)
          )
        )
      }

      products.value = products.value.filter(p => p.item_id !== item.item_id)
      notify({ message: 'Product deleted', type: 'positive' })
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to delete product'
      notify({ message, type: 'negative' })
      return false
    } finally {
      isSaving.value = false
    }
  }

  return {
    products,
    status,
    error,
    refresh,
    isSaving,
    isUploading,
    search,
    filter,
    pagination,
    stats,
    onTableRequest,
    uploadItemImages,
    removeItemImage,
    createItem,
    updateItem,
    updateStock,
    togglePublished,
    deleteItem
  }
}
