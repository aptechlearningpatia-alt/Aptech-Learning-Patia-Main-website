import { getLocale, getTranslations } from 'next-intl/server'
import { ImageResponse } from 'next/og'

import { OgCard } from '@/components/blueprint/og'
import { createFormat } from '@/i18n/format'
import { isProgramme, levelWeeks, offeredLevels } from '@/modules/catalog/programmes'
import { getCourseBySlug, getSiteSettings } from '@/modules/catalog/queries'

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'Programme'

/** Social card for a programme: its full name, headline, length and levels — never a fee (D60, D69). */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [settings, course, locale, t, tl] = await Promise.all([
    getSiteSettings(),
    getCourseBySlug(slug),
    getLocale(),
    getTranslations('programme.og'),
    getTranslations('labels'),
  ])
  if (!course || !isProgramme(course))
    return new ImageResponse(
      <OgCard brand={settings.instituteName} title={settings.instituteName} />,
      size,
    )

  const levels = offeredLevels(course.phases)
  const weeks = levels.map((level) => levelWeeks(course.phases, level))
  const [min, max] = [Math.min(...weeks), Math.max(...weeks)]
  const facts = levels.length
    ? [
        min === max ? t('weeks', { weeks: min }) : t('weeksRange', { min, max }),
        createFormat(locale).list(levels.map((level) => tl(`level.${level}`))),
      ]
    : undefined
  return new ImageResponse(
    (
      <OgCard
        brand={settings.instituteName}
        kicker={course.fullName || course.title}
        title={course.headline || course.title}
        facts={facts}
      />
    ),
    size,
  )
}
