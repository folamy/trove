// https://nuxt.com
export default defineNuxtConfig({
  compatibilityDate: 'latest',
  devtools: {
    enabled: true,
    timeline: {
      enabled: true
    }
  },
  extends: ['../../packages/shared'],
  routeRules: {
    '/**': {
      headers: {
        'X-Robots-Tag': 'noindex, nofollow'
      }
    }
  },
  imports: {
    dirs: ['stores']
  },
  app: {
    head: {
      title: 'Trove e-Seller'
    }
  },
  pwa: {
    manifest: {
      name: 'Trove Seller Center',
      short_name: 'Trove Seller',
      description: 'Manage products, rentals, orders, and payouts on Trove.',
      theme_color: '#ea580c',
      background_color: '#ffffff',
      display: 'standalone',
      start_url: '/store',
      icons: [
        {
          src: '/icons/favicon-192.png',
          sizes: '192x192',
          type: 'image/png'
        },
        {
          src: '/icons/favicon-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any maskable'
        }
      ]
    }
  }
})
