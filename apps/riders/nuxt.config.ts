export default defineNuxtConfig({
  extends: ['../../packages/shared'],

  compatibilityDate: '2025-07-15',

  devtools: { enabled: false },

  ssr: false,
  pwa: {
    disable: true
  },
  supabase: {
    redirect: false,
    clientOptions: {
      auth: {
        flowType: 'implicit',
        detectSessionInUrl: false,
        persistSession: true,
        autoRefreshToken: true
      }
    }
  },

  app: {
    head: {
      title: 'Trove Riders — Dispatch & Fleet App',
      meta: [
        {
          name: 'viewport',
          content: 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no'
        },
        { name: 'theme-color', content: '#090d16' }
      ]
    }
  },

  runtimeConfig: {
    public: {
      appName: 'Trove Riders',
      apiBaseUrl: process.env.NUXT_PUBLIC_BUYER_URL || 'http://localhost:3000',
      buyerUrl: process.env.NUXT_PUBLIC_BUYER_URL || 'http://localhost:3000',
      sellerUrl: process.env.NUXT_PUBLIC_SELLER_URL || 'http://localhost:3001'
    }
  }
})
