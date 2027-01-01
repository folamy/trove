import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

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
  },
  experimental: {
    payloadExtraction: false
  },
  hooks: {
    close: nuxt => {
      const pubDir = resolve(nuxt.options.rootDir, '.output/public')
      for (const rel of ['index.html', '200.html', '404.html']) {
        const file = resolve(pubDir, rel)
        if (existsSync(file)) {
          const html = readFileSync(file, 'utf8')
          const endIdx = html.indexOf('</html>')
          if (endIdx !== -1 && endIdx + 7 < html.length) {
            writeFileSync(file, html.slice(0, endIdx + 7), 'utf8')
          }
        }
      }
    }
  }
})
