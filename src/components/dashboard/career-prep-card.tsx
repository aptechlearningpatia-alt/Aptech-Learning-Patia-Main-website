import { getTranslations } from 'next-intl/server'

import { CareerPrepLabel } from '@/components/site/career-prep-label'
import type { Format } from '@/i18n/format'
import { todayIn } from '@/lib/time'
import type { CareerPrepView } from '@/modules/learning/career-prep'

import { CardFooter, CardLink, DashboardCard } from './card'

type Props = {
  items: CareerPrepView[]
  /** The board's enrolment, preselected on the "Book a mock interview" help request. */
  enrollmentId?: number
  timezone: string
  format: Format
}

/**
 * The learner's career preparation (M27): resume, LinkedIn profile, portfolio
 * and mock interviews, with their mentor's notes. The words carry each status;
 * the bars repeat it at a glance.
 */
export async function CareerPrepCard({ items, enrollmentId, timezone, format }: Props) {
  const [t, tp] = await Promise.all([
    getTranslations('dashboard.careerPrep'),
    getTranslations('careerPrep'),
  ])
  const nothingYet = items.every((v) => !v.changedAt)
  const bookHref = `/support/new?about=mock_interview${enrollmentId ? `&enrollment=${enrollmentId}` : ''}`
  return (
    <DashboardCard id="career-prep" title={t('title')}>
      {nothingYet && <p className="text-sm text-ink-soft">{t('empty')}</p>}
      <ul role="list" className="flex flex-col gap-3.5">
        {items.map((v) => (
          <li key={v.item} className="flex flex-col gap-1.5">
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm leading-[1.25]">
              <span className="font-semibold">{tp(`items.${v.item}`)}</span>{' '}
              <span className="text-ink-soft">
                <CareerPrepLabel view={v} />
              </span>
            </p>
            <span
              aria-hidden
              className="block h-2 overflow-hidden rounded-full bg-paper-sunken dark:bg-rule"
            >
              <span
                className="block h-full rounded-full bg-ink"
                style={{ width: `${v.percent}%` }}
              />
            </span>
            {v.note && v.changedAt && (
              <p className="text-annot leading-[1.45] text-ink-soft [overflow-wrap:anywhere]">
                {tp('note', {
                  name: v.changedByName ?? '',
                  date: format.date(todayIn(timezone, new Date(v.changedAt)), 'dayMonth'),
                  note: v.note,
                })}
              </p>
            )}
          </li>
        ))}
      </ul>
      <CardFooter>
        <CardLink href={bookHref}>{t('book')}</CardLink>
      </CardFooter>
    </DashboardCard>
  )
}
