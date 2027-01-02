// https://nuxt.com
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const currentDir = dirname(fileURLToPath(import.meta.url))

export default defineNuxtConfig({
  devtools: {
    enabled: false,
    timeline: {
      enabled: false
    }
  },
  compatibilityDate: 'latest',
  future: {
    compatibilityVersion: 4
  },
  srcDir: 'app/',
  modules: [
    '@nuxt/ui',
    '@pinia/nuxt',
    'pinia-plugin-persistedstate/nuxt',
    '@nuxtjs/supabase',
    '@vite-pwa/nuxt'
  ],

  pwa: {
    registerType: 'autoUpdate',
    injectRegister: 'auto',
    generateSW: {
      navigateFallback: undefined,
      globPatterns: ['**/*.{js,css,html,svg,ico,woff2}', 'icons/*.png'],
      runtimeCaching: [
        {
          urlPattern: /^https:\/\/.*\.supabase\.co\/.*/i,
          handler: 'NetworkOnly'
        },
        {
          urlPattern: /^\/api\/.*/i,
          handler: 'NetworkOnly'
        },
        {
          // oxlint-disable-next-line prefer-named-capture-group
          urlPattern: /\/(images|store)\/.*\.(png|jpg|jpeg|webp)$/i,
          handler: 'CacheFirst',
          options: {
            cacheName: 'trove-media-cache',
            expiration: {
              maxEntries: 60,
              maxAgeSeconds: 60 * 60 * 24 * 30 // 30 days
            }
          }
        }
      ]
    },

    client: {
      installPrompt: true,
      periodicSyncForUpdates: 3600
    },
    devOptions: {
      enabled: false
    }
  },

  supabase: {
    redirect: false,
    types: join(currentDir, 'shared/types/database.types.ts'),
    redirectOptions: {
      login: '/users',
      callback: '/confirm'
    }
  },
  css: [fileURLToPath(new URL('app/assets/css/main.css', import.meta.url))],
  colorMode: {
    preference: 'system', // Respects device light/dark mode on initial visit
    fallback: 'light',
    storageKey: 'trove-color-mode'
  },
  ui: {
    theme: {
      colors: ['primary', 'secondary', 'accent', 'info', 'success', 'warning', 'error']
    }
  },
  icon: {
    serverBundle: {
      collections: ['mdi']
    },
    clientBundle: { scan: true }
  },
  app: {
    pageTransition: { name: 'page', mode: 'out-in' },
    head: {
      meta: [
        {
          name: 'viewport',
          content:
            'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover'
        }
      ],
      link: [
        { rel: 'icon', type: 'image/png', sizes: '128x128', href: '/icons/favicon-512.png' },
        { rel: 'icon', type: 'image/png', sizes: '128x128', href: '/icons/favicon-192.png' },
        { rel: 'icon', type: 'image/png', sizes: '96x96', href: '/icons/favicon-64.png' },
        { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/icons/favicon-48.png' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/icons/favicon-32.png' },
        { rel: 'icon', type: 'image/ico', href: '/favicon.ico' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/icons/apple-icon-180.png' }
      ]
    }
  },
  pinia: {
    storesDirs: [join(currentDir, 'app/stores/**')]
  },
  hooks: {
    'vite:extendConfig'(config) {
      if (config.css && 'devSourcemap' in config.css) {
        delete config.css.devSourcemap
      }
    }
  },
  devServer: {
    host: '0.0.0.0'
  },
  vite: {
    server: {
      allowedHosts: true
    }
  },
  nitro: {
    experimental: {
      tasks: true
    },
    scheduledTasks: {
      '0 * * * *': ['maintenance:cleanup']
    },
    handlers: [
      {
        route: '/.well-known/**',
        method: 'get',
        handler: fileURLToPath(new URL('server/utils/devtoolsWellKnown.ts', import.meta.url))
      }
    ]
  },
  routeRules: {
    '/**': {
      headers: {
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)'
      }
    }
  },

  runtimeConfig: {
    flwSecretKey: '',
    flwWebhookHash: '',
    flwWebhookTestSecret: '',
    resendApiKey: process.env.RESEND_API_KEY || '',
    emailFrom: process.env.EMAIL_FROM || 'Trove <onboarding@resend.dev>',
    public: {
      apiBaseUrl: process.env.NUXT_PUBLIC_API_BASE_URL || 'https://trove-one-rho.vercel.app',
      flwPublicKey: '',
      buyerUrl: 'http://localhost:3000',
      sellerUrl: 'http://localhost:3001'
    }
  }
})
