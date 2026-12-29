export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_allowlist: {
        Row: {
          admin_role: string
          created_at: string
          email: string
          invited_by: string | null
        }
        ComputedFields: never
        Insert: {
          admin_role?: string
          created_at?: string
          email: string
          invited_by?: string | null
        }
        Update: {
          admin_role?: string
          created_at?: string
          email?: string
          invited_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_allowlist_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "seller_public_profiles"
            referencedColumns: ["seller_id"]
          },
        ]
      }
      admin_audit_logs: {
        Row: {
          action_type: string
          actor_email: string | null
          actor_id: string | null
          actor_role: string | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          summary: string
          target_id: string | null
        }
        ComputedFields: never
        Insert: {
          action_type: string
          actor_email?: string | null
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          summary: string
          target_id?: string | null
        }
        Update: {
          action_type?: string
          actor_email?: string | null
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          summary?: string
          target_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_password_resets: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          token_hash: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          token_hash: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          token_hash?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_password_resets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "seller_public_profiles"
            referencedColumns: ["seller_id"]
          },
        ]
      }
      api_rate_limits: {
        Row: {
          bucket_key: string
          hits: number
          reset_at: string
        }
        ComputedFields: never
        Insert: {
          bucket_key: string
          hits?: number
          reset_at: string
        }
        Update: {
          bucket_key?: string
          hits?: number
          reset_at?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          icon: string
          id: number
          image: string
          name: string
        }
        ComputedFields: never
        Insert: {
          icon: string
          id?: never
          image: string
          name: string
        }
        Update: {
          icon?: string
          id?: never
          image?: string
          name?: string
        }
        Relationships: []
      }
      delivery_jobs: {
        Row: {
          assigned_at: string | null
          buyer_id: string | null
          cancelled_at: string | null
          created_at: string
          delivered_at: string | null
          delivery_fee_ngn: number
          delivery_pin: string
          delivery_speed: string
          distance_km: number | null
          dropoff_address: string
          dropoff_city: string
          dropoff_lat: number | null
          dropoff_lng: number | null
          dropoff_name: string
          dropoff_notes: string | null
          dropoff_phone: string | null
          dropoff_state: string
          id: string
          job_code: string
          picked_up_at: string | null
          pickup_address: string
          pickup_city: string
          pickup_lat: number | null
          pickup_lng: number | null
          pickup_name: string
          pickup_phone: string | null
          pickup_state: string
          platform_fee_ngn: number
          required_vehicle: string
          rider_id: string | null
          rider_payout_ngn: number
          seller_id: string
          source_item_id: string | null
          source_order_id: string
          status: string
          total_weight_kg: number
          updated_at: string
          vertical: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string | null
          buyer_id?: string | null
          cancelled_at?: string | null
          created_at?: string
          delivered_at?: string | null
          delivery_fee_ngn?: number
          delivery_pin: string
          delivery_speed?: string
          distance_km?: number | null
          dropoff_address: string
          dropoff_city: string
          dropoff_lat?: number | null
          dropoff_lng?: number | null
          dropoff_name: string
          dropoff_notes?: string | null
          dropoff_phone?: string | null
          dropoff_state: string
          id?: string
          job_code: string
          picked_up_at?: string | null
          pickup_address: string
          pickup_city: string
          pickup_lat?: number | null
          pickup_lng?: number | null
          pickup_name: string
          pickup_phone?: string | null
          pickup_state: string
          platform_fee_ngn?: number
          required_vehicle?: string
          rider_id?: string | null
          rider_payout_ngn?: number
          seller_id: string
          source_item_id?: string | null
          source_order_id: string
          status?: string
          total_weight_kg?: number
          updated_at?: string
          vertical: string
        }
        Update: {
          assigned_at?: string | null
          buyer_id?: string | null
          cancelled_at?: string | null
          created_at?: string
          delivered_at?: string | null
          delivery_fee_ngn?: number
          delivery_pin?: string
          delivery_speed?: string
          distance_km?: number | null
          dropoff_address?: string
          dropoff_city?: string
          dropoff_lat?: number | null
          dropoff_lng?: number | null
          dropoff_name?: string
          dropoff_notes?: string | null
          dropoff_phone?: string | null
          dropoff_state?: string
          id?: string
          job_code?: string
          picked_up_at?: string | null
          pickup_address?: string
          pickup_city?: string
          pickup_lat?: number | null
          pickup_lng?: number | null
          pickup_name?: string
          pickup_phone?: string | null
          pickup_state?: string
          platform_fee_ngn?: number
          required_vehicle?: string
          rider_id?: string | null
          rider_payout_ngn?: number
          seller_id?: string
          source_item_id?: string | null
          source_order_id?: string
          status?: string
          total_weight_kg?: number
          updated_at?: string
          vertical?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_jobs_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "seller_public_profiles"
            referencedColumns: ["seller_id"]
          },
          {
            foreignKeyName: "delivery_jobs_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_jobs_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      group_categories: {
        Row: {
          cat_id: number
          id: number
          name: string
          sub_id: number
        }
        ComputedFields: never
        Insert: {
          cat_id: number
          id?: never
          name: string
          sub_id: number
        }
        Update: {
          cat_id?: number
          id?: never
          name?: string
          sub_id?: number
        }
        Relationships: []
      }
      item_reviews: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          item_id: string
          rating: number
          title: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          item_id: string
          rating: number
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          item_id?: string
          rating?: number
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_item_reviews_profile"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_reviews_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["item_id"]
          },
        ]
      }
      items: {
        Row: {
          category_id: number
          color: string | null
          condition: string
          condition_note: string | null
          created_at: string
          description: string
          discount_percent: number
          group_category_id: number | null
          images: string[] | null
          item_id: string
          maker: number | null
          max_price: number | null
          min_price: number | null
          name: string
          overview: string
          price: number
          published: boolean | null
          qty_in_store: number
          rating: number
          required_vehicle: string
          review_count: number | null
          seller_id: string | null
          slug: string
          specifications: Json | null
          sub_category_id: number
          tags: string[] | null
          updated_at: string | null
          variants: NonNullable<Json>
          weight_kg: number
        }
        ComputedFields: never
        Insert: {
          category_id: number
          color?: string | null
          condition?: string
          condition_note?: string | null
          created_at?: string
          description: string
          discount_percent?: number
          group_category_id?: number | null
          images?: string[] | null
          item_id?: string
          maker?: number | null
          max_price?: number | null
          min_price?: number | null
          name: string
          overview: string
          price: number
          published?: boolean | null
          qty_in_store: number
          rating?: number
          required_vehicle?: string
          review_count?: number | null
          seller_id?: string | null
          slug: string
          specifications?: Json | null
          sub_category_id: number
          tags?: string[] | null
          updated_at?: string | null
          variants?: NonNullable<Json>
          weight_kg?: number
        }
        Update: {
          category_id?: number
          color?: string | null
          condition?: string
          condition_note?: string | null
          created_at?: string
          description?: string
          discount_percent?: number
          group_category_id?: number | null
          images?: string[] | null
          item_id?: string
          maker?: number | null
          max_price?: number | null
          min_price?: number | null
          name?: string
          overview?: string
          price?: number
          published?: boolean | null
          qty_in_store?: number
          rating?: number
          required_vehicle?: string
          review_count?: number | null
          seller_id?: string | null
          slug?: string
          specifications?: Json | null
          sub_category_id?: number
          tags?: string[] | null
          updated_at?: string | null
          variants?: NonNullable<Json>
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "fk_items_category"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_items_group_category"
            columns: ["group_category_id"]
            isOneToOne: false
            referencedRelation: "group_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_items_seller_profile"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_items_sub_category"
            columns: ["sub_category_id"]
            isOneToOne: false
            referencedRelation: "sub_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      job_applications: {
        Row: {
          applicant_id: string
          cover_note: string | null
          created_at: string
          cv_url: string | null
          email: string
          employer_id: string
          employer_notes: string | null
          full_name: string
          id: string
          job_id: string
          phone: string | null
          status: string
          trade_skills: string | null
          updated_at: string
          years_experience: number
        }
        ComputedFields: never
        Insert: {
          applicant_id: string
          cover_note?: string | null
          created_at?: string
          cv_url?: string | null
          email: string
          employer_id: string
          employer_notes?: string | null
          full_name: string
          id?: string
          job_id: string
          phone?: string | null
          status?: string
          trade_skills?: string | null
          updated_at?: string
          years_experience?: number
        }
        Update: {
          applicant_id?: string
          cover_note?: string | null
          created_at?: string
          cv_url?: string | null
          email?: string
          employer_id?: string
          employer_notes?: string | null
          full_name?: string
          id?: string
          job_id?: string
          phone?: string | null
          status?: string
          trade_skills?: string | null
          updated_at?: string
          years_experience?: number
        }
        Relationships: [
          {
            foreignKeyName: "job_applications_applicant_id_fkey"
            columns: ["applicant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_applications_employer_id_fkey"
            columns: ["employer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_applications_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "job_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      job_listings: {
        Row: {
          amount_paid: number
          application_email: string | null
          application_whatsapp: string | null
          category: string
          city: string | null
          company_logo_url: string | null
          company_name: string
          created_at: string
          deadline: string | null
          description: string
          employer_id: string
          featured_until: string | null
          filled_count: number
          flw_transaction_id: string | null
          flw_tx_ref: string | null
          hide_salary: boolean
          id: string
          is_featured: boolean
          job_track: string
          job_type: string
          openings_count: number
          published: boolean
          require_cv: boolean
          requirements: string[]
          salary_max: number | null
          salary_min: number | null
          salary_period: string
          slug: string
          state: string | null
          status: string
          title: string
          updated_at: string
          work_mode: string
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          application_email?: string | null
          application_whatsapp?: string | null
          category?: string
          city?: string | null
          company_logo_url?: string | null
          company_name: string
          created_at?: string
          deadline?: string | null
          description: string
          employer_id: string
          featured_until?: string | null
          filled_count?: number
          flw_transaction_id?: string | null
          flw_tx_ref?: string | null
          hide_salary?: boolean
          id?: string
          is_featured?: boolean
          job_track?: string
          job_type?: string
          openings_count?: number
          published?: boolean
          require_cv?: boolean
          requirements?: string[]
          salary_max?: number | null
          salary_min?: number | null
          salary_period?: string
          slug: string
          state?: string | null
          status?: string
          title: string
          updated_at?: string
          work_mode?: string
        }
        Update: {
          amount_paid?: number
          application_email?: string | null
          application_whatsapp?: string | null
          category?: string
          city?: string | null
          company_logo_url?: string | null
          company_name?: string
          created_at?: string
          deadline?: string | null
          description?: string
          employer_id?: string
          featured_until?: string | null
          filled_count?: number
          flw_transaction_id?: string | null
          flw_tx_ref?: string | null
          hide_salary?: boolean
          id?: string
          is_featured?: boolean
          job_track?: string
          job_type?: string
          openings_count?: number
          published?: boolean
          require_cv?: boolean
          requirements?: string[]
          salary_max?: number | null
          salary_min?: number | null
          salary_period?: string
          slug?: string
          state?: string | null
          status?: string
          title?: string
          updated_at?: string
          work_mode?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_listings_employer_id_fkey"
            columns: ["employer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      job_postings: {
        Row: {
          benefits: string[]
          city: string | null
          created_at: string
          description: string
          employment_type: string
          expires_at: string | null
          id: string
          requirements: string[]
          salary_max: number | null
          salary_min: number | null
          salary_period: string
          seller_id: string
          show_salary: boolean
          slug: string
          state: string | null
          status: string
          title: string
          updated_at: string
          work_mode: string
        }
        ComputedFields: never
        Insert: {
          benefits?: string[]
          city?: string | null
          created_at?: string
          description: string
          employment_type?: string
          expires_at?: string | null
          id?: string
          requirements?: string[]
          salary_max?: number | null
          salary_min?: number | null
          salary_period?: string
          seller_id: string
          show_salary?: boolean
          slug: string
          state?: string | null
          status?: string
          title: string
          updated_at?: string
          work_mode?: string
        }
        Update: {
          benefits?: string[]
          city?: string | null
          created_at?: string
          description?: string
          employment_type?: string
          expires_at?: string | null
          id?: string
          requirements?: string[]
          salary_max?: number | null
          salary_min?: number | null
          salary_period?: string
          seller_id?: string
          show_salary?: boolean
          slug?: string
          state?: string | null
          status?: string
          title?: string
          updated_at?: string
          work_mode?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_postings_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      kitchen_menu_items: {
        Row: {
          category: string
          created_at: string
          description: string | null
          discount_percent: number
          id: string
          images: string[]
          is_available: boolean
          min_order_qty: number
          modifier_groups: NonNullable<Json>
          name: string
          order_type: string
          preorder_notice_hours: number
          prep_minutes: number
          price: number
          published: boolean
          requires_packaging: boolean
          seller_id: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          discount_percent?: number
          id?: string
          images?: string[]
          is_available?: boolean
          min_order_qty?: number
          modifier_groups?: NonNullable<Json>
          name: string
          order_type?: string
          preorder_notice_hours?: number
          prep_minutes?: number
          price: number
          published?: boolean
          requires_packaging?: boolean
          seller_id: string
          slug: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          discount_percent?: number
          id?: string
          images?: string[]
          is_available?: boolean
          min_order_qty?: number
          modifier_groups?: NonNullable<Json>
          name?: string
          order_type?: string
          preorder_notice_hours?: number
          prep_minutes?: number
          price?: number
          published?: boolean
          requires_packaging?: boolean
          seller_id?: string
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kitchen_menu_items_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      kitchen_order_items: {
        Row: {
          created_at: string
          id: string
          item_name: string
          kitchen_order_id: string
          menu_item_id: string
          packaging_fee: number
          quantity: number
          selected_modifiers: NonNullable<Json>
          selected_packaging: Json | null
          special_instructions: string | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          item_name: string
          kitchen_order_id: string
          menu_item_id: string
          packaging_fee?: number
          quantity?: number
          selected_modifiers?: NonNullable<Json>
          selected_packaging?: Json | null
          special_instructions?: string | null
          unit_price: number
        }
        Update: {
          created_at?: string
          id?: string
          item_name?: string
          kitchen_order_id?: string
          menu_item_id?: string
          packaging_fee?: number
          quantity?: number
          selected_modifiers?: NonNullable<Json>
          selected_packaging?: Json | null
          special_instructions?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "kitchen_order_items_kitchen_order_id_fkey"
            columns: ["kitchen_order_id"]
            isOneToOne: false
            referencedRelation: "kitchen_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kitchen_order_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "kitchen_menu_items"
            referencedColumns: ["id"]
          },
        ]
      }
      kitchen_orders: {
        Row: {
          buyer_id: string
          created_at: string
          delivered_at: string | null
          delivery_fee: number
          delivery_pin: string
          delivery_speed: string
          distance_km: number | null
          dropoff_lat: number | null
          dropoff_lng: number | null
          flw_transaction_id: string | null
          food_subtotal: number
          id: string
          order_number: string
          order_type: string
          packaging_total: number
          paid_at: string | null
          scheduled_for: string | null
          seller_id: string
          shipping_details: Json | null
          status: string
          total_amount: number
          tx_ref: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          created_at?: string
          delivered_at?: string | null
          delivery_fee?: number
          delivery_pin?: string
          delivery_speed?: string
          distance_km?: number | null
          dropoff_lat?: number | null
          dropoff_lng?: number | null
          flw_transaction_id?: string | null
          food_subtotal?: number
          id?: string
          order_number: string
          order_type?: string
          packaging_total?: number
          paid_at?: string | null
          scheduled_for?: string | null
          seller_id: string
          shipping_details?: Json | null
          status?: string
          total_amount?: number
          tx_ref: string
          updated_at?: string
        }
        Update: {
          buyer_id?: string
          created_at?: string
          delivered_at?: string | null
          delivery_fee?: number
          delivery_pin?: string
          delivery_speed?: string
          distance_km?: number | null
          dropoff_lat?: number | null
          dropoff_lng?: number | null
          flw_transaction_id?: string | null
          food_subtotal?: number
          id?: string
          order_number?: string
          order_type?: string
          packaging_total?: number
          paid_at?: string | null
          scheduled_for?: string | null
          seller_id?: string
          shipping_details?: Json | null
          status?: string
          total_amount?: number
          tx_ref?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kitchen_orders_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "seller_public_profiles"
            referencedColumns: ["seller_id"]
          },
          {
            foreignKeyName: "kitchen_orders_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      makers: {
        Row: {
          id: number
          name: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          name: string
        }
        Update: {
          id?: number
          name?: string
        }
        Relationships: []
      }
      ng_lgas: {
        Row: {
          id: number
          latitude: number | null
          longitude: number | null
          name: string
          state_id: number
        }
        ComputedFields: never
        Insert: {
          id?: number
          latitude?: number | null
          longitude?: number | null
          name: string
          state_id: number
        }
        Update: {
          id?: number
          latitude?: number | null
          longitude?: number | null
          name?: string
          state_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "ng_lgas_state_id_fkey"
            columns: ["state_id"]
            isOneToOne: false
            referencedRelation: "ng_states"
            referencedColumns: ["id"]
          },
        ]
      }
      ng_states: {
        Row: {
          capital: string
          id: number
          state: string
          towns: string[]
        }
        ComputedFields: never
        Insert: {
          capital: string
          id?: number
          state: string
          towns?: string[]
        }
        Update: {
          capital?: string
          id?: number
          state?: string
          towns?: string[]
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          category: string
          created_at: string
          id: string
          is_read: boolean
          link: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          category?: string
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          category?: string
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_disputes: {
        Row: {
          buyer_id: string
          created_at: string
          description: string
          id: string
          order_id: string
          order_item_id: string
          reason: string
          seller_id: string
          seller_response: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          created_at?: string
          description: string
          id?: string
          order_id: string
          order_item_id: string
          reason: string
          seller_id: string
          seller_response?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          buyer_id?: string
          created_at?: string
          description?: string
          id?: string
          order_id?: string
          order_item_id?: string
          reason?: string
          seller_id?: string
          seller_response?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_disputes_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_disputes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_disputes_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: true
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_disputes_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          delivered_at: string | null
          delivery_pin: string
          fulfillment_status: string
          id: string
          item_id: string
          order_id: string
          pin_attempts: number
          quantity: number
          selected_color: string | null
          selected_size: string | null
          seller_id: string
          shipped_at: string | null
          subtotal: number | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delivered_at?: string | null
          delivery_pin?: string
          fulfillment_status?: string
          id?: string
          item_id: string
          order_id: string
          pin_attempts?: number
          quantity: number
          selected_color?: string | null
          selected_size?: string | null
          seller_id: string
          shipped_at?: string | null
          subtotal?: never
          unit_price: number
        }
        Update: {
          created_at?: string
          delivered_at?: string | null
          delivery_pin?: string
          fulfillment_status?: string
          id?: string
          item_id?: string
          order_id?: string
          pin_attempts?: number
          quantity?: number
          selected_color?: string | null
          selected_size?: string | null
          seller_id?: string
          shipped_at?: string | null
          subtotal?: never
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "fk_order_items_seller"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["item_id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_items_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "seller_public_profiles"
            referencedColumns: ["seller_id"]
          },
        ]
      }
      orders: {
        Row: {
          created_at: string
          currency: string
          delivery_fee: number
          delivery_speed: string
          delivery_zone: string | null
          discount_amount: number
          distance_km: number | null
          dropoff_lat: number | null
          dropoff_lng: number | null
          flw_ref: string | null
          flw_transaction_id: string | null
          order_id: string
          paid_amount: number | null
          paid_at: string | null
          promo_code: string | null
          shipping_details: Json | null
          status: string
          total_amount: number
          tx_ref: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          delivery_fee?: number
          delivery_speed?: string
          delivery_zone?: string | null
          discount_amount?: number
          distance_km?: number | null
          dropoff_lat?: number | null
          dropoff_lng?: number | null
          flw_ref?: string | null
          flw_transaction_id?: string | null
          order_id: string
          paid_amount?: number | null
          paid_at?: string | null
          promo_code?: string | null
          shipping_details?: Json | null
          status?: string
          total_amount: number
          tx_ref: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          currency?: string
          delivery_fee?: number
          delivery_speed?: string
          delivery_zone?: string | null
          discount_amount?: number
          distance_km?: number | null
          dropoff_lat?: number | null
          dropoff_lng?: number | null
          flw_ref?: string | null
          flw_transaction_id?: string | null
          order_id?: string
          paid_amount?: number | null
          paid_at?: string | null
          promo_code?: string | null
          shipping_details?: Json | null
          status?: string
          total_amount?: number
          tx_ref?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "seller_public_profiles"
            referencedColumns: ["seller_id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          ad_daily_rate_ngn: number
          ad_featured_daily_rate_ngn: number
          delivery_express_surcharge_ngn: number
          delivery_interstate_ngn: number
          delivery_same_city_ngn: number
          delivery_same_state_ngn: number
          delivery_tricycle_surcharge_ngn: number
          delivery_van_surcharge_ngn: number
          extra_job_post_fee_ngn: number
          featured_job_boost_fee_ngn: number
          featured_job_days: number
          featured_job_duration_days: number
          free_active_jobs_limit: number
          free_delivery_threshold_ngn: number
          id: number
          kitchen_base_fee_ngn: number
          kitchen_base_km: number
          kitchen_commission_percent: number
          kitchen_delivery_fee_ngn: number
          kitchen_express_surcharge_ngn: number
          kitchen_per_km_ngn: number
          min_payout_amount: number
          min_rider_payout_ngn: number
          rental_commission_percent: number
          retail_commission_percent: number
          retail_express_base_ngn: number
          retail_express_per_km_ngn: number
          rider_commission_percent: number
          updated_at: string
          updated_by: string | null
          verification_fee_ngn: number
        }
        ComputedFields: never
        Insert: {
          ad_daily_rate_ngn?: number
          ad_featured_daily_rate_ngn?: number
          delivery_express_surcharge_ngn?: number
          delivery_interstate_ngn?: number
          delivery_same_city_ngn?: number
          delivery_same_state_ngn?: number
          delivery_tricycle_surcharge_ngn?: number
          delivery_van_surcharge_ngn?: number
          extra_job_post_fee_ngn?: number
          featured_job_boost_fee_ngn?: number
          featured_job_days?: number
          featured_job_duration_days?: number
          free_active_jobs_limit?: number
          free_delivery_threshold_ngn?: number
          id?: number
          kitchen_base_fee_ngn?: number
          kitchen_base_km?: number
          kitchen_commission_percent?: number
          kitchen_delivery_fee_ngn?: number
          kitchen_express_surcharge_ngn?: number
          kitchen_per_km_ngn?: number
          min_payout_amount?: number
          min_rider_payout_ngn?: number
          rental_commission_percent?: number
          retail_commission_percent?: number
          retail_express_base_ngn?: number
          retail_express_per_km_ngn?: number
          rider_commission_percent?: number
          updated_at?: string
          updated_by?: string | null
          verification_fee_ngn?: number
        }
        Update: {
          ad_daily_rate_ngn?: number
          ad_featured_daily_rate_ngn?: number
          delivery_express_surcharge_ngn?: number
          delivery_interstate_ngn?: number
          delivery_same_city_ngn?: number
          delivery_same_state_ngn?: number
          delivery_tricycle_surcharge_ngn?: number
          delivery_van_surcharge_ngn?: number
          extra_job_post_fee_ngn?: number
          featured_job_boost_fee_ngn?: number
          featured_job_days?: number
          featured_job_duration_days?: number
          free_active_jobs_limit?: number
          free_delivery_threshold_ngn?: number
          id?: number
          kitchen_base_fee_ngn?: number
          kitchen_base_km?: number
          kitchen_commission_percent?: number
          kitchen_delivery_fee_ngn?: number
          kitchen_express_surcharge_ngn?: number
          kitchen_per_km_ngn?: number
          min_payout_amount?: number
          min_rider_payout_ngn?: number
          rental_commission_percent?: number
          retail_commission_percent?: number
          retail_express_base_ngn?: number
          retail_express_per_km_ngn?: number
          rider_commission_percent?: number
          updated_at?: string
          updated_by?: string | null
          verification_fee_ngn?: number
        }
        Relationships: [
          {
            foreignKeyName: "platform_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          active_admin_session_id: string | null
          address: string | null
          admin_password_set: boolean
          admin_role: string | null
          business_address: string | null
          business_name: string | null
          city: string | null
          default_cv_url: string | null
          email: string | null
          full_name: string | null
          id: string
          is_admin: boolean
          phone_number: string | null
          picture: string | null
          role: string
          state: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_admin_session_id?: string | null
          address?: string | null
          admin_password_set?: boolean
          admin_role?: string | null
          business_address?: string | null
          business_name?: string | null
          city?: string | null
          default_cv_url?: string | null
          email?: string | null
          full_name?: string | null
          id: string
          is_admin?: boolean
          phone_number?: string | null
          picture?: string | null
          role?: string
          state?: string | null
          updated_at?: string
        }
        Update: {
          active_admin_session_id?: string | null
          address?: string | null
          admin_password_set?: boolean
          admin_role?: string | null
          business_address?: string | null
          business_name?: string | null
          city?: string | null
          default_cv_url?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
          is_admin?: boolean
          phone_number?: string | null
          picture?: string | null
          role?: string
          state?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sellers_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "seller_public_profiles"
            referencedColumns: ["seller_id"]
          },
        ]
      }
      promo_codes: {
        Row: {
          code: string
          created_at: string
          discount_type: string
          discount_value: number
          expires_at: string | null
          id: string
          is_active: boolean
          max_discount_amount: number | null
          min_order_amount: number
          seller_id: string
          updated_at: string
          usage_limit: number | null
          used_count: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          discount_type?: string
          discount_value: number
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_discount_amount?: number | null
          min_order_amount?: number
          seller_id: string
          updated_at?: string
          usage_limit?: number | null
          used_count?: number
        }
        Update: {
          code?: string
          created_at?: string
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_discount_amount?: number | null
          min_order_amount?: number
          seller_id?: string
          updated_at?: string
          usage_limit?: number | null
          used_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "promo_codes_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_bookings: {
        Row: {
          booking_code: string
          created_at: string
          deposit_amount: number
          end_at: string
          extension_extra_amount: number | null
          extension_history: NonNullable<Json>
          extension_payment_status: string
          extension_requested_end_at: string | null
          extension_status: string
          id: string
          listing_id: string
          paid_at: string | null
          payment_status: string
          renter_id: string
          renter_notes: string | null
          seller_id: string
          start_at: string
          status: string
          total_amount: number
          total_units: number
          tx_ref: string | null
          unit_rate: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_code?: string
          created_at?: string
          deposit_amount?: number
          end_at: string
          extension_extra_amount?: number | null
          extension_history?: NonNullable<Json>
          extension_payment_status?: string
          extension_requested_end_at?: string | null
          extension_status?: string
          id?: string
          listing_id: string
          paid_at?: string | null
          payment_status?: string
          renter_id: string
          renter_notes?: string | null
          seller_id: string
          start_at: string
          status?: string
          total_amount: number
          total_units?: number
          tx_ref?: string | null
          unit_rate: number
          updated_at?: string
        }
        Update: {
          booking_code?: string
          created_at?: string
          deposit_amount?: number
          end_at?: string
          extension_extra_amount?: number | null
          extension_history?: NonNullable<Json>
          extension_payment_status?: string
          extension_requested_end_at?: string | null
          extension_status?: string
          id?: string
          listing_id?: string
          paid_at?: string | null
          payment_status?: string
          renter_id?: string
          renter_notes?: string | null
          seller_id?: string
          start_at?: string
          status?: string
          total_amount?: number
          total_units?: number
          tx_ref?: string | null
          unit_rate?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_bookings_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "rental_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_bookings_renter_id_fkey"
            columns: ["renter_id"]
            isOneToOne: false
            referencedRelation: "seller_public_profiles"
            referencedColumns: ["seller_id"]
          },
          {
            foreignKeyName: "rental_bookings_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_listings: {
        Row: {
          category: string
          city: string | null
          created_at: string
          description: string | null
          id: string
          images: string[]
          is_available: boolean
          pickup_address: string | null
          published: boolean
          rate_amount: number
          rate_unit: string
          security_deposit: number
          seller_id: string
          slug: string
          specifications: NonNullable<Json>
          state: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          city?: string | null
          created_at?: string
          description?: string | null
          id?: string
          images?: string[]
          is_available?: boolean
          pickup_address?: string | null
          published?: boolean
          rate_amount: number
          rate_unit?: string
          security_deposit?: number
          seller_id: string
          slug: string
          specifications?: NonNullable<Json>
          state?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          city?: string | null
          created_at?: string
          description?: string | null
          id?: string
          images?: string[]
          is_available?: boolean
          pickup_address?: string | null
          published?: boolean
          rate_amount?: number
          rate_unit?: string
          security_deposit?: number
          seller_id?: string
          slug?: string
          specifications?: NonNullable<Json>
          state?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_listings_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_payouts: {
        Row: {
          account_name: string
          account_number: string
          admin_note: string | null
          amount: number
          bank_code: string
          bank_name: string
          created_at: string
          failure_reason: string | null
          flw_transfer_id: string | null
          id: string
          processed_at: string | null
          reference: string
          rider_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_name: string
          account_number: string
          admin_note?: string | null
          amount: number
          bank_code?: string
          bank_name: string
          created_at?: string
          failure_reason?: string | null
          flw_transfer_id?: string | null
          id?: string
          processed_at?: string | null
          reference: string
          rider_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          account_name?: string
          account_number?: string
          admin_note?: string | null
          amount?: number
          bank_code?: string
          bank_name?: string
          created_at?: string
          failure_reason?: string | null
          flw_transfer_id?: string | null
          id?: string
          processed_at?: string | null
          reference?: string
          rider_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rider_payouts_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
        ]
      }
      riders: {
        Row: {
          avatar_url: string | null
          city: string
          completed_trips: number
          created_at: string
          current_lat: number | null
          current_lng: number | null
          email: string | null
          full_name: string
          guarantor_name: string | null
          guarantor_phone: string | null
          heading: number | null
          id: string
          is_online: boolean
          kyc_id_doc_url: string | null
          kyc_id_number: string | null
          kyc_id_type: string | null
          kyc_rejection_reason: string | null
          kyc_selfie_url: string | null
          kyc_status: string
          last_seen_at: string | null
          payout_account_name: string | null
          payout_account_number: string | null
          payout_bank_code: string | null
          payout_bank_name: string | null
          phone: string
          plate_number: string | null
          push_token: string | null
          rating: number
          state: string
          updated_at: string
          vehicle_model: string | null
          vehicle_type: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          city: string
          completed_trips?: number
          created_at?: string
          current_lat?: number | null
          current_lng?: number | null
          email?: string | null
          full_name: string
          guarantor_name?: string | null
          guarantor_phone?: string | null
          heading?: number | null
          id: string
          is_online?: boolean
          kyc_id_doc_url?: string | null
          kyc_id_number?: string | null
          kyc_id_type?: string | null
          kyc_rejection_reason?: string | null
          kyc_selfie_url?: string | null
          kyc_status?: string
          last_seen_at?: string | null
          payout_account_name?: string | null
          payout_account_number?: string | null
          payout_bank_code?: string | null
          payout_bank_name?: string | null
          phone: string
          plate_number?: string | null
          push_token?: string | null
          rating?: number
          state: string
          updated_at?: string
          vehicle_model?: string | null
          vehicle_type?: string
          verified_at?: string | null
        }
        Update: {
          avatar_url?: string | null
          city?: string
          completed_trips?: number
          created_at?: string
          current_lat?: number | null
          current_lng?: number | null
          email?: string | null
          full_name?: string
          guarantor_name?: string | null
          guarantor_phone?: string | null
          heading?: number | null
          id?: string
          is_online?: boolean
          kyc_id_doc_url?: string | null
          kyc_id_number?: string | null
          kyc_id_type?: string | null
          kyc_rejection_reason?: string | null
          kyc_selfie_url?: string | null
          kyc_status?: string
          last_seen_at?: string | null
          payout_account_name?: string | null
          payout_account_number?: string | null
          payout_bank_code?: string | null
          payout_bank_name?: string | null
          phone?: string
          plate_number?: string | null
          push_token?: string | null
          rating?: number
          state?: string
          updated_at?: string
          vehicle_model?: string | null
          vehicle_type?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "riders_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "seller_public_profiles"
            referencedColumns: ["seller_id"]
          },
        ]
      }
      seller_payouts: {
        Row: {
          account_name: string
          account_number: string
          admin_note: string | null
          amount: number
          bank_code: string | null
          bank_name: string
          commission_fee: number
          created_at: string
          failure_reason: string | null
          flw_transfer_id: string | null
          flw_transfer_status: string | null
          gross_amount: number | null
          id: string
          paid_at: string | null
          reference: string
          seller_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_name: string
          account_number: string
          admin_note?: string | null
          amount: number
          bank_code?: string | null
          bank_name: string
          commission_fee?: number
          created_at?: string
          failure_reason?: string | null
          flw_transfer_id?: string | null
          flw_transfer_status?: string | null
          gross_amount?: number | null
          id?: string
          paid_at?: string | null
          reference?: string
          seller_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          account_name?: string
          account_number?: string
          admin_note?: string | null
          amount?: number
          bank_code?: string | null
          bank_name?: string
          commission_fee?: number
          created_at?: string
          failure_reason?: string | null
          flw_transfer_id?: string | null
          flw_transfer_status?: string | null
          gross_amount?: number | null
          id?: string
          paid_at?: string | null
          reference?: string
          seller_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_payouts_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      sellers: {
        Row: {
          banner_url: string | null
          business_name: string
          city: string | null
          created_at: string
          description: string | null
          has_kitchen: boolean
          has_rentals: boolean
          has_retail: boolean
          id: string
          is_active: boolean
          is_suspended: boolean
          is_verified: boolean
          kitchen_is_open: boolean
          kitchen_mode: string
          last_sign_in: string | null
          latitude: number | null
          logo_url: string | null
          longitude: number | null
          max_delivery_km: number
          packaging_options: NonNullable<Json>
          payout_account_name: string | null
          payout_account_number: string | null
          payout_bank_code: string | null
          payout_bank_name: string | null
          slug: string
          state: string | null
          street_address: string | null
          support_email: string | null
          support_phone: string | null
          suspended_reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          banner_url?: string | null
          business_name: string
          city?: string | null
          created_at?: string
          description?: string | null
          has_kitchen?: boolean
          has_rentals?: boolean
          has_retail?: boolean
          id: string
          is_active?: boolean
          is_suspended?: boolean
          is_verified?: boolean
          kitchen_is_open?: boolean
          kitchen_mode?: string
          last_sign_in?: string | null
          latitude?: number | null
          logo_url?: string | null
          longitude?: number | null
          max_delivery_km?: number
          packaging_options?: NonNullable<Json>
          payout_account_name?: string | null
          payout_account_number?: string | null
          payout_bank_code?: string | null
          payout_bank_name?: string | null
          slug: string
          state?: string | null
          street_address?: string | null
          support_email?: string | null
          support_phone?: string | null
          suspended_reason?: string | null
          updated_at?: string
        }
        Update: {
          banner_url?: string | null
          business_name?: string
          city?: string | null
          created_at?: string
          description?: string | null
          has_kitchen?: boolean
          has_rentals?: boolean
          has_retail?: boolean
          id?: string
          is_active?: boolean
          is_suspended?: boolean
          is_verified?: boolean
          kitchen_is_open?: boolean
          kitchen_mode?: string
          last_sign_in?: string | null
          latitude?: number | null
          logo_url?: string | null
          longitude?: number | null
          max_delivery_km?: number
          packaging_options?: NonNullable<Json>
          payout_account_name?: string | null
          payout_account_number?: string | null
          payout_bank_code?: string | null
          payout_bank_name?: string | null
          slug?: string
          state?: string | null
          street_address?: string | null
          support_email?: string | null
          support_phone?: string | null
          suspended_reason?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sellers_id_fkey1"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sponsored_ads: {
        Row: {
          clicks_count: number
          created_at: string
          daily_rate: number
          duration_days: number
          ends_at: string
          flw_transaction_id: string | null
          id: string
          impressions_count: number
          item_id: string | null
          kitchen_item_id: string | null
          rental_id: string | null
          seller_id: string
          starts_at: string
          status: string
          target_type: string
          tier: string
          total_paid: number
          tx_ref: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          clicks_count?: number
          created_at?: string
          daily_rate: number
          duration_days: number
          ends_at: string
          flw_transaction_id?: string | null
          id?: string
          impressions_count?: number
          item_id?: string | null
          kitchen_item_id?: string | null
          rental_id?: string | null
          seller_id: string
          starts_at?: string
          status?: string
          target_type: string
          tier?: string
          total_paid: number
          tx_ref: string
          updated_at?: string
        }
        Update: {
          clicks_count?: number
          created_at?: string
          daily_rate?: number
          duration_days?: number
          ends_at?: string
          flw_transaction_id?: string | null
          id?: string
          impressions_count?: number
          item_id?: string | null
          kitchen_item_id?: string | null
          rental_id?: string | null
          seller_id?: string
          starts_at?: string
          status?: string
          target_type?: string
          tier?: string
          total_paid?: number
          tx_ref?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sponsored_ads_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["item_id"]
          },
          {
            foreignKeyName: "sponsored_ads_kitchen_item_id_fkey"
            columns: ["kitchen_item_id"]
            isOneToOne: false
            referencedRelation: "kitchen_menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sponsored_ads_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rental_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sponsored_ads_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      sub_categories: {
        Row: {
          cat_id: number
          id: number
          name: string
        }
        ComputedFields: never
        Insert: {
          cat_id: number
          id?: never
          name: string
        }
        Update: {
          cat_id?: number
          id?: never
          name?: string
        }
        Relationships: []
      }
      support_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          sender_id: string
          sender_role: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          sender_id: string
          sender_role: string
          thread_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          sender_id?: string
          sender_role?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "support_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      support_threads: {
        Row: {
          admin_unread_count: number
          context_item_id: string | null
          context_rental_id: string | null
          context_seller_id: string | null
          created_at: string
          id: string
          last_message_at: string
          last_message_text: string | null
          portal: string
          status: string
          subject: string | null
          user_id: string
          user_unread_count: number
        }
        ComputedFields: never
        Insert: {
          admin_unread_count?: number
          context_item_id?: string | null
          context_rental_id?: string | null
          context_seller_id?: string | null
          created_at?: string
          id?: string
          last_message_at?: string
          last_message_text?: string | null
          portal: string
          status?: string
          subject?: string | null
          user_id: string
          user_unread_count?: number
        }
        Update: {
          admin_unread_count?: number
          context_item_id?: string | null
          context_rental_id?: string | null
          context_seller_id?: string | null
          created_at?: string
          id?: string
          last_message_at?: string
          last_message_text?: string | null
          portal?: string
          status?: string
          subject?: string | null
          user_id?: string
          user_unread_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "support_threads_context_item_id_fkey"
            columns: ["context_item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["item_id"]
          },
          {
            foreignKeyName: "support_threads_context_rental_id_fkey"
            columns: ["context_rental_id"]
            isOneToOne: false
            referencedRelation: "rental_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_threads_context_seller_id_fkey"
            columns: ["context_seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_threads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      verification_requests: {
        Row: {
          admin_note: string | null
          amount_paid: number
          business_address: string
          cac_number: string | null
          created_at: string
          flw_transaction_id: string | null
          government_id_number: string
          government_id_type: string
          id: string
          id_document_url: string | null
          notes: string | null
          payment_status: string
          review_status: string
          reviewed_at: string | null
          reviewed_by: string | null
          seller_id: string
          tx_ref: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          amount_paid: number
          business_address: string
          cac_number?: string | null
          created_at?: string
          flw_transaction_id?: string | null
          government_id_number: string
          government_id_type?: string
          id?: string
          id_document_url?: string | null
          notes?: string | null
          payment_status?: string
          review_status?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          seller_id: string
          tx_ref: string
          updated_at?: string
        }
        Update: {
          admin_note?: string | null
          amount_paid?: number
          business_address?: string
          cac_number?: string | null
          created_at?: string
          flw_transaction_id?: string | null
          government_id_number?: string
          government_id_type?: string
          id?: string
          id_document_url?: string | null
          notes?: string | null
          payment_status?: string
          review_status?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          seller_id?: string
          tx_ref?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "verification_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verification_requests_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      wishlists: {
        Row: {
          created_at: string
          item_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          item_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          item_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wishlists_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["item_id"]
          },
          {
            foreignKeyName: "wishlists_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "seller_public_profiles"
            referencedColumns: ["seller_id"]
          },
        ]
      }
    }
    Views: {
      seller_public_profiles: {
        Row: {
          business_name: string | null
          last_sign_in_at: string | null
          picture: string | null
          seller_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      buyer_owns_order: {
        Args: { p_order_id: string; p_user_id: string }
        Returns: boolean
      }
      cancel_stale_pending_orders: {
        Args: { p_expiry_minutes?: number }
        Returns: number
      }
      check_rate_limit: {
        Args: {
          p_bucket_key: string
          p_max_hits: number
          p_window_seconds: number
        }
        Returns: boolean
      }
      claim_delivery_job: { Args: { p_job_id: string }; Returns: Json }
      complete_delivery_with_pin: {
        Args: { p_job_id: string; p_pin: string }
        Returns: Json
      }
      create_pending_order: {
        Args: {
          p_delivery_speed?: string
          p_items: Json
          p_shipping?: Json
          p_total_paid: number
          p_tx_ref: string
        }
        Returns: Json
      }
      get_items_with_stats_by_seller: {
        Args: { page_limit: number; page_offset: number; search_term?: string }
        Returns: Json
      }
      get_my_order_pins:
        | {
            Args: { p_order_id: string }
            Returns: {
              delivery_pin: string
              order_item_id: string
            }[]
          }
        | {
            Args: { p_order_ids: string[] }
            Returns: {
              delivery_pin: string
              order_item_id: string
            }[]
          }
      get_rental_booked_slots: {
        Args: { p_listing_id: string }
        Returns: {
          end_at: string
          start_at: string
          status: string
        }[]
      }
      get_seller_analytics: {
        Args: { p_days?: number; p_seller_id?: string }
        Returns: Json
      }
      get_viewing_item: { Args: { item_slug: string }; Returns: Json }
      has_purchased_item: {
        Args: { p_item_id: string; p_user_id: string }
        Returns: boolean
      }
      record_sponsored_ad_click: {
        Args: { p_ad_id: string }
        Returns: undefined
      }
      request_rental_extension: {
        Args: {
          p_booking_id: string
          p_extra_amount: number
          p_new_end_at: string
        }
        Returns: undefined
      }
      request_rider_payout: {
        Args: {
          p_account_name: string
          p_account_number: string
          p_amount: number
          p_bank_code: string
          p_bank_name: string
        }
        Returns: Json
      }
      request_seller_payout:
        | { Args: { p_amount: number }; Returns: string }
        | {
            Args: {
              p_account_name: string
              p_account_number: string
              p_amount: number
              p_bank_code: string
              p_bank_name: string
            }
            Returns: Json
          }
      search_seller_order_items: {
        Args: {
          p_descending?: boolean
          p_limit?: number
          p_offset?: number
          p_search?: string
          p_seller_id: string
          p_sort_by?: string
          p_status?: string
        }
        Returns: {
          created_at: string
          fulfillment_status: string
          id: string
          item_id: string
          item_images: string[]
          item_name: string
          order_created_at: string
          order_id: string
          order_status: string
          quantity: number
          selected_color: string
          selected_size: string
          seller_id: string
          shipping_details: Json
          total_count: number
          unit_price: number
        }[]
      }
      seller_has_order: {
        Args: { p_order_id: string; p_seller_id: string }
        Returns: boolean
      }
      verify_order_item_delivery: {
        Args: { p_order_item_id: string; p_pin: string }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
