// https://nuxt.com
const isCapacitorBuild = process.env.CAPACITOR_BUILD === 'true'

export default defineNuxtConfig({
  compatibilityDate: 'latest',
  devtools: {
    enabled: true,
    timeline: {
      enabled: true
    }
  },
  extends: ['../../packages/shared'],
  modules: ['@nuxtjs/sitemap', '@nuxtjs/robots'],
  ssr: !isCapacitorBuild,
  ...(isCapacitorBuild
    ? {
        pwa: { disable: true },
        sitemap: { enabled: false, sources: [] },
        robots: { enabled: false },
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
        nitro: {
          prerender: {
            crawlLinks: false,
            routes: []
          }
        }
      }
    : {}),
  site: {
    url: process.env.NUXT_PUBLIC_BUYER_URL || 'https://trove.ng',
    name: 'Trove e-Market'
  },
  sitemap: {
    sources: ['/api/__sitemap__/urls'],
    exclude: ['/users/**', '/checkout/**', '/confirm', '/cart']
  },
  robots: {
    disallow: ['/users/', '/checkout/', '/confirm', '/cart'],
    sitemap: '/sitemap.xml'
  },
  imports: {
    dirs: ['stores', 'constants']
  },
  routeRules: {
    '/users/profile': { ssr: false }
  },
  app: {
    head: {
      title: 'Trove e-Market'
    }
  },
  pwa: {
    manifest: {
      name: 'Trove e-Market',
      short_name: 'Trove',
      description: 'Shop retail products, rent vehicles, and apply for jobs in one ecosystem.',
      theme_color: '#ea580c',
      background_color: '#ffffff',
      display: 'standalone',
      start_url: '/',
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
