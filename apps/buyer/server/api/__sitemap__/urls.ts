import { serverSupabaseServiceRole } from '#supabase/server'
import type { SitemapUrlInput } from '#sitemap/server'

export default defineSitemapEventHandler(async event => {
  const admin = serverSupabaseServiceRole<Database>(event)

  const [itemsRes, storesRes, jobsRes, rentalsRes] = await Promise.all([
    admin.from('items').select('slug, updated_at, images').eq('published', true),
    admin.from('sellers').select('slug, updated_at, logo_url').not('slug', 'is', null),
    admin.from('job_listings').select('slug, updated_at').eq('published', true),
    admin.from('rental_listings').select('slug, updated_at').eq('published', true)
  ])

  const urls: SitemapUrlInput[] = []

  for (const item of itemsRes.data ?? []) {
    if (item.slug) {
      urls.push({
        loc: `/${item.slug}`,
        lastmod: item.updated_at ?? undefined,
        changefreq: 'daily',
        priority: 0.8
      })
    }
  }

  for (const rental of rentalsRes.data ?? []) {
    if (rental.slug) {
      urls.push({
        loc: `/rentals/${rental.slug}`,
        lastmod: rental.updated_at ?? undefined,
        changefreq: 'daily',
        priority: 0.8
      })
    }
  }

  for (const store of storesRes.data ?? []) {
    if (store.slug) {
      urls.push({
        loc: `/stores/${store.slug}`,
        lastmod: store.updated_at ?? undefined,
        changefreq: 'weekly',
        priority: 0.7
      })
    }
  }

  for (const job of jobsRes.data ?? []) {
    if (job.slug) {
      urls.push({
        loc: `/jobs/${job.slug}`,
        lastmod: job.updated_at ?? undefined,
        changefreq: 'daily',
        priority: 0.8
      })
    }
  }

  return urls
})
