import Link from 'next/link'

import { courseHref, isProgramme } from '@/modules/catalog/programmes'
import { RETIRED_CATALOGUE_TARGET } from '@/modules/catalog/retired'
import type { Banner, Course } from '@/payload-types'

/**
 * Active notices: a short message and its link, on a slim soft saffron band
 * (one line each on wider screens, so the page's first screen stays intact).
 */
export function BannerStrip({ banners, label }: { banners: Banner[]; label: string }) {
  if (!banners.length) return null
  return (
    <section aria-label={label} className="bg-saffron-wash text-[0.9375rem]">
      <ul className="container-page divide-y divide-saffron">
        {banners.map((banner) => {
          const course = typeof banner.course === 'object' ? (banner.course as Course | null) : null
          // A programme's page; an older single-level course is retired (D98), so its banner uses its own link.
          const href =
            course?.slug && isProgramme(course)
              ? courseHref(course)
              : banner.url || RETIRED_CATALOGUE_TARGET
          return (
            <li key={banner.id} className="flex flex-wrap items-center gap-x-4 gap-y-0.5 py-2">
              <span className="font-semibold">{banner.message}</span>
              <Link
                href={href}
                className="font-semibold underline decoration-2 underline-offset-[0.2em]"
              >
                {banner.linkLabel}
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
