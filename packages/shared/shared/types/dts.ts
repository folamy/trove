export type Category = Database['public']['Tables']['categories']['Row']
export type SubCategory = Database['public']['Tables']['sub_categories']['Row']
export type GroupCategory = Database['public']['Tables']['group_categories']['Row']
export type MakersInterface = Database['public']['Tables']['makers']['Row']

export type NgState = Database['public']['Tables']['ng_states']['Row']

export type ItemType = Database['public']['Tables']['items']['Row']
export type ItemInsert = Database['public']['Tables']['items']['Insert']
export type Profile = Database['public']['Tables']['profiles']['Row']
export type ProfileUpdate = Database['public']['Tables']['profiles']['Update']
export type SellerRow = Database['public']['Tables']['sellers']['Row']
export type SellerInsert = Database['public']['Tables']['sellers']['Insert']
export type SellerUpdate = Database['public']['Tables']['sellers']['Update']
export type Orders = Database['public']['Tables']['orders']['Row']
export type Order_Items = Database['public']['Tables']['order_items']['Row']

export interface ItemDetailWithSeller extends ItemBaseType {
  categories: {
    name: string
  } | null
  sub_categories: {
    name: string
  } | null
  group_categories: {
    name: string
  } | null
  sellers: Pick<
    SellerRow,
    'id' | 'business_name' | 'slug' | 'logo_url' | 'is_verified' | 'state' | 'last_sign_in'
  > | null
  specifications: ItemSpecification[]
}

export interface ItemSpecification {
  name: string
  value: string
}

export interface DarkMode {
  label?: string
  value: boolean | 'auto'
  icon: string
}

export interface CartItemWithSellers extends ItemInterface {
  qty: number
  cart_key: string
  selected_color: string | null
  selected_size: string | null
  original_price: number
  sellers: Pick<
    SellerRow,
    'id' | 'business_name' | 'slug' | 'logo_url' | 'is_verified' | 'state' | 'last_sign_in'
  > | null
}

export type ItemBaseType = Omit<ItemType, 'specifications'>
export type ItemInsertPayload = Omit<
  ItemInsert,
  'updated_at' | 'seller_id' | 'created_at' | 'item_id'
>
export type ItemInterface = ItemBaseType & {
  category: string
  sub_category: string
  group_category: string
  store: string
  qty: number
  store_address: string
  store_picture: string
  rating: number
  specifications: ItemSpecification[]
}

export interface ShippingDetails {
  fullName: string
  phone: string
  state: string | number | undefined
  city: string
  streetAddress: string
  notes?: string
}

// export interface ShippingDetails {
//   fullName: string
//   phone: string
//   islandId: string | number | null
//   city: string
//   streetAddress: string
//   notes?: string
// }

export interface OrderItemWithProduct {
  id: string
  order_id: string
  item_id: string
  quantity: number
  unit_price: number
  selected_size: string
  selected_color: string
  subtotal?: number
  fulfillment_status?: string
  delivery_pin?: string | null
  shipped_at?: string | null
  delivered_at?: string | null
  items?: {
    item_id: string
    name: string
    slug: string
    images: string[] | null
  } | null
}

export interface OrderWithItems {
  order_id: string
  tx_ref: string
  customer_id: string
  status: string
  total_amount: number
  paid_amount: number | null
  currency: string
  flw_transaction_id: string | null
  flw_ref: string | null
  shipping_details: ShippingDetails | null
  paid_at: string | null
  created_at: string
  order_items: OrderItemWithProduct[]
}

export interface PageHeader {
  title: string
  caption?: string
}

// Error Typing
// shared/types/supabase-errors.ts
type SupabaseClient = ReturnType<typeof useSupabaseClient>

// Database / PostgREST error (PostgrestError)
export type DbError = NonNullable<
  Awaited<ReturnType<ReturnType<SupabaseClient['from']>['select']>>['error']
>

// Auth error (AuthError)
export type AuthError = Awaited<ReturnType<SupabaseClient['auth']['signInWithPassword']>>['error']

// Edge Functions error
export type FunctionsError = Awaited<ReturnType<SupabaseClient['functions']['invoke']>>['error']

// Storage error (StorageError)
export type StorageError = Awaited<
  ReturnType<ReturnType<SupabaseClient['storage']['from']>['upload']>
>['error']

export function isDbError(error: unknown): error is DbError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    'message' in error &&
    'details' in error
  )
}
