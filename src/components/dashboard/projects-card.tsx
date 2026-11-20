import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { Chip } from '@/components/blueprint/chip'
import type { Format } from '@/i18n/format'
import { todayIn } from '@/lib/time'
import type { EnrolmentBoard } from '@/modules/learning/board'
import type { UnitState, UnitView } from '@/modules/learning/practice'
import type { Streak } from '@/modules/learning/rules'

import { CardFooter, CardLink, DashboardCard, ROWS_CLASS } from './card'

type ListedState = Exclude<UnitState, 'locked'>

const CHIP: Record<ListedState, 'neutral' | 'notice' | 'info' | 'solid'> = {
  not_started: 'neutral',
  draft: 'notice',
  changes_requested: 'notice',
  submitted: 'info',
  accepted: 'solid',
}

/** The learner's study streak (M17): days in a row, what to do next, the longest run. */
export async function StreakBlock({ streak }: { streak: Streak }) {
  const tp = await getTranslations('practice')
  return (
    <div className="mt-1 flex items-center gap-3.5 rounded-[1rem] bg-saffron-wash p-3.5 text-ink">
      <p aria-hidden className="font-display text-[2rem] leading-none font-extrabold tabular-nums">
        {streak.current}
      </p>
      <div className="min-w-0">
        <h3 className="text-base leading-tight">{tp('streak.title', { count: streak.current })}</h3>
        <p className="text-[0.8125rem] leading-[1.4]">
          {streak.current === 0
            ? tp('streak.start')
            : streak.today
              ? tp('streak.todayDone')
              : tp('streak.keepGoing')}
          {streak.longest > 0 && ` ${tp('streak.longest', { count: streak.longest })}`}
        </p>
      </div>
    </div>
  )
}

/**
 * "Projects & assignments" (D83): practice progress, up to three units — work
 * waiting on the learner first (due soonest), then work awaiting review, then
 * accepted work — and the study streak.
 */
export async function ProjectsCard({
  board,
  streak,
  zone,
  format,
}: {
  board: EnrolmentBoard
  streak: Streak | null
  zone: string
  format: Format
}) {
  const [t, tp] = await Promise.all([getTranslations('dashboard'), getTranslations('practice')])
  const { practice } = board
  const ref = board.enrolment.reference
  const now = new Date()
  const when = (v: UnitView) => {
    if (v.state === 'submitted' && v.submission?.submittedAt)
      return t('projects.submitted', {
        when: format.date(todayIn(zone, new Date(v.submission.submittedAt)), 'weekdayDayMonth'),
      })
    if (v.state === 'accepted' && v.submission?.reviewedAt)
      return t('projects.reviewed', {
        date: format.date(todayIn(zone, new Date(v.submission.reviewedAt)), 'weekdayDayMonth'),
      })
    // The date only, as the board shows it; the unit's page has the exact time.
    const overdue = !v.complete && new Date(v.dueAt) < now
    return t(overdue ? 'projects.wasDue' : 'projects.due', {
      when: format.date(todayIn(zone, new Date(v.dueAt)), 'weekdayDayMonth'),
    })
  }
  const next = practice.next
  return (
    <DashboardCard id="projects" title={t('projects.title')}>
      {practice.progress && (
        <p className="text-[0.8125rem] text-ink-soft">{tp('progress', practice.progress)}</p>
      )}
      {board.tasks.length > 0 ? (
        <ul className={ROWS_CLASS}>
          {board.tasks.map((v) => (
            <li key={v.unit.id} className="flex items-center gap-3 border-t border-rule py-3">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Link
                  href={`/dashboard/${ref}/practice/${v.unit.id}`}
                  className="text-[0.9375rem] leading-[1.3] font-semibold underline-offset-4 hover:underline"
                >
                  {v.unit.title}
                </Link>
                <p className="text-[0.8125rem] text-ink-soft">
                  {t('projects.classLine', { n: v.unit.classNumber })}
                  {t('separator')}
                  {when(v)}
                </p>
              </div>
              {v.state !== 'locked' && (
                <Chip
                  tone={CHIP[v.state]}
                  className="shrink-0 px-2.5 py-[0.3125rem] text-xs font-bold"
                >
                  {t(`projects.state.${v.state}`)}
                </Chip>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-soft">
          {next?.state === 'locked'
            ? tp('nextOpens', {
                n: next.unit.classNumber,
                title: next.unit.title,
                when: format.instant(new Date(next.opensAt), zone),
              })
            : t('projects.none')}
        </p>
      )}
      {streak && <StreakBlock streak={streak} />}
      {practice.units.length > 0 && (
        <CardFooter>
          <CardLink href={`/dashboard/${ref}#practice`}>
            {t('projects.all', { count: practice.units.length })}
          </CardLink>
        </CardFooter>
      )}
    </DashboardCard>
  )
}
