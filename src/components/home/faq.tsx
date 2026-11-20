import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { FaqList } from '@/components/blueprint/faq-list'
import type { Format } from '@/i18n/format'
import { FINDER_PATH, type LevelSpan } from '@/modules/catalog/programmes'
import type { BatchTiming } from '@/modules/catalog/timings'

/**
 * "FAQs": six common questions as disclosures in two columns. The answers about
 * level lengths and batch times are filled from the live programme data
 * (times with their zone), with general answers when that data is missing.
 * No prices, no job promises.
 */
export async function HomeFaq({
  spans,
  timings,
  format,
}: {
  spans: LevelSpan[]
  timings: BatchTiming[]
  format: Format
}) {
  const t = await getTranslations('home.faq')
  const weeks = (span: LevelSpan | undefined) =>
    !span
      ? ''
      : span.min === span.max
        ? t('weeks', { weeks: span.min })
        : t('weeksRange', { min: span.min, max: span.max })
  const span = (level: LevelSpan['level']) => spans.find((s) => s.level === level)
  const allLevels = span('beginner') && span('intermediate') && span('advanced')
  const weekday = timings.find((row) => row.batchType === 'weekday')
  const weekend = timings.find((row) => row.batchType === 'weekend')
  const time = (row: BatchTiming) =>
    format.zonedTimeRange(row.startTime, row.durationMinutes, row.timezone, row.startDate)

  const faqs = [
    {
      key: 'choose',
      q: t('choose.q'),
      a: t.rich('choose.a', {
        finder: (chunks) => (
          <Link href={FINDER_PATH} className="font-semibold underline underline-offset-4">
            {chunks}
          </Link>
        ),
      }),
    },
    {
      key: 'levels',
      q: t('levels.q'),
      a: allLevels
        ? t('levels.a', {
            beginner: weeks(span('beginner')),
            intermediate: weeks(span('intermediate')),
            advanced: weeks(span('advanced')),
          })
        : t('levels.aGeneric'),
    },
    {
      key: 'working',
      q: t('working.q'),
      a:
        weekday && weekend
          ? t('working.a', {
              weekdayDays: format.days(weekday.weekdays),
              weekdayTime: time(weekday),
              weekendDays: format.days(weekend.weekdays),
              weekendTime: time(weekend),
            })
          : t('working.aGeneric'),
    },
    { key: 'cost', q: t('cost.q'), a: t('cost.a') },
    { key: 'after', q: t('after.q'), a: t('after.a') },
    { key: 'job', q: t('job.q'), a: t('job.a') },
  ]

  return (
    <section id="faq" aria-labelledby="faq-title" className="container-page flex flex-col gap-8">
      <h2 id="faq-title" className="text-h2 leading-[1.15]">
        {t('title')}
      </h2>
      <FaqList items={faqs.map((faq) => ({ key: faq.key, question: faq.q, answer: faq.a }))} />
    </section>
  )
}
