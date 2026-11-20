import type { MetadataRoute } from 'next'

import { env } from '@/lib/env'

/** Crawl everything public; keep the admin, API and personal pages out of search. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/api', '/dashboard', '/account', '/auth', '/dev'],
      },
    ],
    sitemap: `${env.NEXT_PUBLIC_SERVER_URL}/sitemap.xml`,
  }
}
