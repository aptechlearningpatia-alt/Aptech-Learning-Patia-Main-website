import config from '@payload-config'
import { peoplePagesShown } from '@/modules/content/visibility'
import type { MetadataRoute } from 'next'
import { getPayload } from 'payload'

import { RESERVED_PAGE_SLUGS } from '@/collections/Pages'
import { env } from '@/lib/env'
import { courseHref, isProgramme } from '@/modules/catalog/programmes'

/** Every public page, generated from live data (published content only). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const payload = await getPayload({ config })
  const base = env.NEXT_PUBLIC_SERVER_URL
  const visible = { overrideAccess: false, pagination: false, depth: 0 } as const
  const [courses, instructors, articles, pages] = await Promise.all([
    payload.find({
      collection: 'courses',
      select: { slug: true, updatedAt: true, phases: true },
      ...visible,
    }),
    payload.find({
      collection: 'instructors',
      select: { slug: true, updatedAt: true },
      ...visible,
    }),
    payload.find({ collection: 'articles', select: { slug: true, updatedAt: true }, ...visible }),
    payload.find({ collection: 'pages', select: { slug: true, updatedAt: true }, ...visible }),
  ])
  // Programmes only: the older single-level courses, the course list, compare and learning paths
  // are retired from the public site (D98).
  const programmes = courses.docs.filter((c) => isProgramme(c))
  const entry = (path: string, lastModified?: string): MetadataRoute.Sitemap[number] => ({
    url: `${base}${path}`,
    lastModified: lastModified ? new Date(lastModified) : undefined,
  })

  return [
    entry('/'),
    entry('/programmes'),
    entry('/about'),
    entry('/resources'),
    entry('/articles'),
    entry('/programme-finder'),
    entry('/contact'),
    // Programmes at /programmes/<slug> (their old /courses/<slug> and batch pages redirect there, D135).
    ...programmes.map((c) => entry(courseHref(c), c.updatedAt)),
    // Mentors' pages only while Site settings show them (D137, D141).
    ...((await peoplePagesShown())
      ? instructors.docs.map((i) => entry(`/instructors/${i.slug}`, i.updatedAt))
      : []),
    ...articles.docs.map((a) => entry(`/articles/${a.slug}`, a.updatedAt)),
    // A page whose slug a fixed page now uses (e.g. an older About page) is never shown.
    ...pages.docs
      .filter((p) => p.slug && !RESERVED_PAGE_SLUGS.includes(p.slug))
      .map((p) => entry(`/${p.slug}`, p.updatedAt)),
  ]
}

// Refresh hourly so new programmes and pages appear without a redeploy.
export const revalidate = 3600
