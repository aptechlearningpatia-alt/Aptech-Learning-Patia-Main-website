import { getLocale, getTranslations } from 'next-intl/server'
import { ImageResponse } from 'next/og'

import { OgCard } from '@/components/blueprint/og'
import { createFormat } from '@/i18n/format'
import { getCourseBySlug, getSiteSettings, listBatchesForCourse } from '@/modules/catalog/queries'
import { lowestFee } from '@/modules/catalog/views'

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'Course'

/** Social card for a course: its title, length and starting fee. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [settings, course, locale, t, tl] = await Promise.all([
    getSiteSettings(),
    getCourseBySlug(slug),
    getLocale(),
    getTranslations('course'),
    getTranslations('labels'),
  ])
  if (!course)
    return new ImageResponse(
      <OgCard brand={settings.instituteName} title={settings.instituteName} />,
      size,
    )

  const format = createFormat(locale)
  const fee = lowestFee(await listBatchesForCourse(course.id))
  const category = typeof course.category === 'object' ? course.category.kind : 'other'
  return new ImageResponse(
    (
      <OgCard
        brand={settings.instituteName}
        kicker={tl('kind', { kind: category })}
        title={course.title}
        facts={[
          t('factLengthValue', { weeks: course.durationWeeks }),
          ...(fee !== null ? [t('feeFrom', { fee: format.money(fee) })] : []),
        ]}
      />
    ),
    size,
  )
}
