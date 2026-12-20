// src/types/flutterwave.d.ts

export interface FlutterwaveCustomer {
  email: string
  phone_number?: string
  name?: string
}

export interface FlutterwaveCustomizations {
  title?: string
  description?: string
  logo?: string
}

export interface FlutterwavePaymentResponse {
  amount: number
  currency: string
  customer: {
    name: string
    email: string
    phone_number: string | null
  }
  status: 'successful' | 'failed'
  tx_ref: string
  transaction_id: number
  flw_ref: string
  [key: string]: any
}

export interface FlutterwaveConfig {
  public_key?: string
  tx_ref: string
  amount: number
  currency?: string
  payment_options?: string
  customer: FlutterwaveCustomer
  customizations?: FlutterwaveCustomizations
  callback: (response: FlutterwavePaymentResponse) => void
  onclose: () => void
}

declare global {
  interface Window {
    FlutterwaveCheckout?: (config: FlutterwaveConfig) => void
  }
}

export interface FlutterwaveWebhookPayload {
  event?: string
  data?: {
    id?: number | string
    tx_ref?: string
    flw_ref?: string
    amount?: number
    currency?: string
    status?: string
    created_at?: string
    meta?: {
      order_id?: string
      user_id?: string
      [key: string]: unknown
    }
  }
}

export interface FlutterwaveVerifyResponse {
  status: string
  message: string
  data?: {
    id: number
    tx_ref: string
    flw_ref: string
    amount: number
    currency: string
    status: string
    created_at?: string
  }
}
