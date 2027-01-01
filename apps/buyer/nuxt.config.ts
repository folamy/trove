// https://nuxt.com

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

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
