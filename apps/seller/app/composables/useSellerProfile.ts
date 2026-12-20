// type SellerInsert = Database['public']['Tables']['sellers']['Insert']
// type SellerUpdate = Database['public']['Tables']['sellers']['Update']
type RegisterSellerPayload = Omit<SellerInsert, 'id' | 'slug'> & {
  slug?: string
}

const STORE_BUCKET = 'store-assets'
const isUploadingAsset = ref(false)

export function useSellerProfile() {
  const supabase = useSupabaseClient<Database>()
  const user = useSupabaseUser()

  const userId = computed(() => user.value?.sub ?? user.value?.id ?? null)

  const {
    data: sellerProfile,
    status,
    error,
    refresh
  } = useAsyncData<SellerRow | null>(
    'seller-store-profile',
    async () => {
      let uid = userId.value
      if (!uid) {
        const { data } = await supabase.auth.getUser()
        uid = data.user?.id ?? null
      }
      if (!uid) {
        return null
      }

      const { data, error: fetchError } = await supabase
        .from('sellers')
        .select('*')
        .eq('id', uid)
        .maybeSingle()

      if (fetchError) {
        console.error('erroror fetching seller profile:', fetchError.message)
        return null
      }
      return data
    },
    {
      default: () => null,
      watch: [userId]
    }
  )

  const isRegisteredSeller = computed(() => Boolean(sellerProfile.value))
  const isMutating = ref(false)

  async function generateUniqueSlug(businessName: string): Promise<string> {
    const baseSlug = slugify(businessName) || 'store'
    let candidate = baseSlug
    let counter = 2

    while (true) {
      const { data } = await supabase
        .from('sellers')
        .select('id')
        .eq('slug', candidate)
        .maybeSingle()

      if (!data) {
        return candidate
      }
      candidate = `${baseSlug}-${counter}`
      counter++
    }
  }

  async function registerSeller(payload: RegisterSellerPayload): Promise<SellerRow | null> {
    let uid = userId.value
    if (!uid) {
      const { data } = await supabase.auth.getUser()
      uid = data.user?.id ?? null
    }
    if (!uid) {
      return null
    }

    isMutating.value = true
    try {
      const finalSlug = payload.slug?.trim()
        ? slugify(payload.slug)
        : await generateUniqueSlug(payload.business_name)

      const { data, error: insertError } = await supabase
        .from('sellers')
        .insert({
          id: uid,
          ...payload,
          slug: finalSlug
        })
        .select()
        .single()

      if (insertError) {
        throw insertError
      }

      sellerProfile.value = data
      notify({
        message: 'Welcome to Trove Seller Center! Your store is ready.',
        type: 'positive'
      })
      return data
    } catch (error) {
      const message =
        error instanceof Error && error.message.includes('sellers_slug_key')
          ? 'That store URL handle is already taken. Please choose another.'
          : error instanceof Error
            ? error.message
            : 'Failed to create seller store'
      notify({ message, type: 'negative' })
      return null
    } finally {
      isMutating.value = false
    }
  }

  async function updateSellerProfile(updates: SellerUpdate): Promise<boolean> {
    let uid = userId.value
    if (!uid) {
      const { data } = await supabase.auth.getUser()
      uid = data.user?.id ?? null
    }
    if (!uid) {
      return false
    }

    isMutating.value = true
    try {
      const { data, error: updateerroror } = await supabase
        .from('sellers')
        .update({
          ...updates,
          updated_at: new Date().toISOString()
        })
        .eq('id', uid)
        .select()
        .single()

      if (updateerroror) {
        throw updateerroror
      }

      sellerProfile.value = data
      notify({ message: 'Store details updated successfully', type: 'positive' })
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update store'
      notify({ message, type: 'negative' })
      return false
    } finally {
      isMutating.value = false
    }
  }

  async function uploadStoreAsset(file: File, kind: 'logo' | 'banner'): Promise<string | null> {
    let uid = userId.value
    if (!uid) {
      const { data } = await supabase.auth.getUser()
      uid = data.user?.id ?? null
    }
    if (!uid) {
      return null
    }

    isUploadingAsset.value = true
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png'
      const filePath = `${uid}/${kind}-${crypto.randomUUID()}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from(STORE_BUCKET)
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: false
        })

      if (uploadError) {
        throw uploadError
      }

      const { data } = supabase.storage.from(STORE_BUCKET).getPublicUrl(filePath)
      return data.publicUrl
    } catch (error) {
      const message = error instanceof Error ? error.message : `Failed to upload store ${kind}`
      notify({ message, type: 'negative' })
      return null
    } finally {
      isUploadingAsset.value = false
    }
  }

  async function removeStoreAsset(publicUrl: string | null | undefined): Promise<void> {
    if (!publicUrl) {
      return
    }
    const marker = `/object/public/${STORE_BUCKET}/`
    const idx = publicUrl.indexOf(marker)
    if (idx === -1) {
      return
    }

    const storagePath = decodeURIComponent(publicUrl.slice(idx + marker.length))
    await supabase.storage.from(STORE_BUCKET).remove([storagePath])
  }

  return {
    sellerProfile,
    status,
    error,
    refresh,
    isRegisteredSeller,
    isMutating,
    registerSeller,
    updateSellerProfile,
    isUploadingAsset,
    uploadStoreAsset,
    removeStoreAsset
  }
}
