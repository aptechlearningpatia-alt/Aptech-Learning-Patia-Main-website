import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { StatusMark } from '@/components/blueprint/status-mark'
import { WeekPattern } from '@/components/blueprint/week-pattern'
import { Button } from '@/components/ui/button'
import type { Format } from '@/i18n/format'
import { enrolPath } from '@/modules/catalog/programmes'
import type { BatchView } from '@/modules/catalog/views'

import { contactLinks } from './contact-links'
import { ViewerTime } from './viewer-time'

/** Every batch of a course as rows of a revision table: when, how often, status, fee, action. */
export async function BatchList({
  batches,
  courseSlug,
  format,
}: {
  batches: BatchView[]
  courseSlug: string
  format: Format
}) {
  const t = await getTranslations('batch')
  const ts = await getTranslations('schedule')

  if (!batches.length) {
    return (
      <p className="rounded-lg border border-dashed border-rule-strong p-6 text-muted-foreground">
        {t('empty')}{' '}
        <a href={contactLinks.course(courseSlug)} className="font-bold text-foreground underline">
          {t('emptyAsk')}
        </a>
      </p>
    )
  }

  const action = (batch: BatchView) => {
    switch (batch.status) {
      case 'open':
        return {
          label: t('enroll'),
          href: enrolPath(courseSlug, batch.code),
          primary: true,
        }
      case 'upcoming':
        return {
          label: t('notify'),
          href: contactLinks.notify(courseSlug, batch.code),
          primary: false,
        }
      case 'full':
      case 'closed':
        return {
          label: t('waitlist'),
          href: contactLinks.waitlist(courseSlug, batch.code),
          primary: false,
        }
      case 'cancelled':
        return null
    }
  }

  return (
    <ol className="border-t border-foreground">
      {batches.map((batch) => {
        const act = action(batch)
        return (
          <li
            key={batch.id}
            id={`batch-${batch.code.toLowerCase()}`}
            data-testid="batch"
            className="grid scroll-mt-24 gap-4 border-b border-border py-6 sm:grid-cols-[5rem_1fr_auto] sm:items-start"
          >
            <div className="flex items-baseline gap-2 sm:block">
              <p className="font-display text-5xl leading-[0.8] font-extrabold tracking-[-0.02em] tabular-nums">
                {format.date(batch.startDate, 'day')}
              </p>
              <p className="annot text-muted-foreground">
                {format.date(batch.startDate, 'monthShort')} {batch.startDate.slice(0, 4)}
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-lg">{ts('dayTime', { days: batch.days, time: batch.time })}</h3>
                <StatusMark status={batch.status} />
              </div>
              <WeekPattern weekdays={batch.weekdays} format={format} />
              <p className="text-muted-foreground">
                {t('perClass', { duration: batch.duration, dates: batch.dates })}
              </p>
              <p className="text-sm">
                <ViewerTime instant={batch.firstClassAt} batchTimeZone={batch.timezone} />
              </p>
              {batch.inclusions.length > 0 && (
                <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-sm text-muted-foreground">
                  {batch.inclusions.map((item) => (
                    <li key={item} className="before:mr-1.5 before:font-bold before:content-['+']">
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-col gap-2 sm:items-end sm:text-right">
              <p className="font-display text-4xl leading-none font-extrabold tracking-[-0.02em] tabular-nums">
                {batch.fee}
              </p>
              <p className="annot text-muted-foreground">
                {t('size', { capacity: batch.capacity })}
              </p>
              {act ? (
                <Button asChild variant={act.primary ? 'default' : 'outline'} className="mt-1">
                  <a href={act.href}>{act.label}</a>
                </Button>
              ) : (
                <p className="font-bold text-destructive">{t('cancelled')}</p>
              )}
              <Link
                href={`/courses/${courseSlug}/batches/${batch.code.toLowerCase()}`}
                className="text-sm font-bold underline"
              >
                {t('details')}
              </Link>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
