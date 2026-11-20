import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import type { CSSProperties } from 'react'

import { Button } from '@/components/ui/button'
import type { Format } from '@/i18n/format'
import { todayIn } from '@/lib/time'
import { cn } from '@/lib/utils'
import { FINDER_PATH } from '@/modules/catalog/programmes'
import type { SubjectTone } from '@/modules/catalog/tones'
import type { EnrolmentBoard, PendingView } from '@/modules/learning/board'
import { checkoutStatusPath } from '@/modules/payments/service'

const BAND =
  'on-black flex flex-wrap items-center gap-6 rounded-2xl border border-transparent bg-paper p-[clamp(1.375rem,3vw,2rem)] text-ink dark:border-rule'
/** The board's glow from the top-right corner, in the programme colour (or yellow when there is none). */
const GLOW =
  'bg-[radial-gradient(50%_80%_at_100%_0%,color-mix(in_srgb,var(--tone)_32%,transparent),transparent_70%)]'
const GLOW_YELLOW =
  'bg-[radial-gradient(50%_80%_at_100%_0%,color-mix(in_srgb,var(--yellow)_18%,transparent),transparent_70%)]'
const TITLE = 'text-title leading-[1.1]'
const LABEL = 'annot text-xs'
/** The band opens the page's one load animation. */
const RISE = { '--i': 0 } as CSSProperties

/**
 * The programme band (Dashboard board): the enrolment's programme, its phase
 * progress as segments and in words, the class days and time, and one yellow
 * action — join the class in its window, see the schedule before it starts,
 * the next practice unit, or onward once everything is done (D83).
 */
export async function EnrolledBand({
  board,
  tone,
  format,
  zone,
  as: Heading,
  onSpace = false,
}: {
  board: EnrolmentBoard
  tone: SubjectTone | undefined
  format: Format
  /** The learner's zone, for dates. */
  zone: string
  /** h1 on the enrolment page, h2 on the dashboard. */
  as: 'h1' | 'h2'
  /** True on the enrolment page itself (its schedule is on the page). */
  onSpace?: boolean
}) {
  const [t, tl, ts] = await Promise.all([
    getTranslations('dashboard'),
    getTranslations('labels'),
    getTranslations('schedule'),
  ])
  const { roadmap, batch, enrolment, practice } = board
  const ref = enrolment.reference
  const sep = t('separator')

  const label = [
    t(enrolment.status === 'completed' ? 'band.completed' : 'band.enrolled'),
    ...(batch.level ? [tl(`level.${batch.level}`)] : []),
    ...(batch.batchType ? [t('band.batch', { type: tl(`batchType.${batch.batchType}`) })] : []),
    ...(!batch.level && !batch.batchType ? [batch.code] : []),
  ].join(sep)

  const segments = roadmap.kind
    ? roadmap.steps.map((s) => (s.state === 'done' || s.state === 'catch_up' ? 100 : s.percent))
    : [roadmap.total ? Math.round((roadmap.held / roadmap.total) * 100) : 0]

  const step = roadmap.current !== null ? roadmap.steps[roadmap.current] : undefined
  const kind = roadmap.kind ?? 'module'
  const progressLabel =
    roadmap.stage === 'finished'
      ? t('band.progressDone')
      : roadmap.kind && step
        ? t('band.progressLabel', {
            kind,
            n: roadmap.current! + 1,
            total: roadmap.steps.length,
            percent: step.percent,
          })
        : t('band.progressClasses', { held: roadmap.held, total: roadmap.total })

  const firstClass = board.sessions.find((s) => s.status !== 'cancelled')
  const progress =
    roadmap.stage === 'not_started'
      ? roadmap.total === 0 || !firstClass
        ? t('band.noDates')
        : t('band.starts', {
            date: format.date(todayIn(zone, new Date(firstClass.startsAt)), 'weekdayDayMonth'),
          })
      : roadmap.stage === 'finished'
        ? t('band.finished', { dates: format.dateRange(batch.startDate, batch.endDate) })
        : roadmap.kind && step
          ? t('band.step', {
              kind,
              n: roadmap.current! + 1,
              total: roadmap.steps.length,
              title: step.title,
            })
          : t('progress', { done: roadmap.held, total: roadmap.total })
  const schedule = ts('dayTime', {
    days: format.days(batch.weekdays),
    time: format.zonedTimeRange(
      batch.startTime,
      batch.durationMinutes,
      batch.timezone,
      batch.startDate,
    ),
  })

  const next =
    practice.next && practice.next.state !== 'locked' && !practice.next.complete
      ? practice.next
      : null
  const action: { href: string; label: string; join?: boolean } | null = board.joinable
    ? { join: true, href: `/dashboard/join/${board.joinable.id}`, label: t('band.join') }
    : roadmap.stage === 'not_started'
      ? { href: onSpace ? '#schedule' : `/dashboard/${ref}#schedule`, label: t('band.schedule') }
      : next
        ? {
            href: `/dashboard/${ref}/practice/${next.unit.id}`,
            label: roadmap.stage === 'finished' ? t('band.finish') : t('band.continue'),
          }
        : roadmap.stage === 'finished'
          ? { href: '/programmes', label: t('band.explore') }
          : onSpace
            ? null
            : { href: `/dashboard/${ref}`, label: t('band.continue') }

  return (
    <section
      aria-labelledby="board-title"
      data-tone={tone}
      className={cn(BAND, GLOW, 'stagger')}
      style={RISE}
    >
      <div className="flex min-w-0 flex-[1_1_22.5rem] flex-col gap-3">
        <p className={cn(LABEL, 'text-tone-deep')}>{label}</p>
        <Heading id="board-title" className={TITLE}>
          {board.course.fullName}
        </Heading>
        <span role="img" aria-label={progressLabel} className="flex gap-1.5">
          {segments.map((pct, i) => (
            <span key={i} className="h-2 flex-1 overflow-hidden rounded-full bg-ink/15">
              <span className="block h-full rounded-full bg-yellow" style={{ width: `${pct}%` }} />
            </span>
          ))}
        </span>
        <p className="text-sm text-ink/80">{[progress, schedule].join(sep)}</p>
      </div>
      {action && (
        <Button asChild variant="accent" size="lg" className="px-6 font-bold">
          {action.join ? (
            <a href={action.href}>{action.label}</a>
          ) : (
            <Link href={action.href}>
              {action.label}
              <ArrowRight aria-hidden strokeWidth={2.5} />
            </Link>
          )}
        </Button>
      )}
    </section>
  )
}

/** The band while the learner's only enrolment waits for payment: finish enrolling (M25's done step). */
export async function PendingBand({ pending }: { pending: PendingView }) {
  const [t, tl] = await Promise.all([getTranslations('dashboard'), getTranslations('labels')])
  const label = [
    t('band.awaiting'),
    ...(pending.level ? [tl(`level.${pending.level}`)] : []),
    ...(pending.batchType ? [t('band.batch', { type: tl(`batchType.${pending.batchType}`) })] : []),
  ].join(t('separator'))
  return (
    <section
      aria-labelledby="board-title"
      className={cn(BAND, GLOW_YELLOW, 'stagger')}
      style={RISE}
    >
      <div className="flex min-w-0 flex-[1_1_22.5rem] flex-col gap-3">
        <p className={cn(LABEL, 'text-yellow')}>{label}</p>
        <h2 id="board-title" className={TITLE}>
          {pending.title}
        </h2>
        <p className="max-w-[38rem] text-sm text-ink/80">{t('band.pendingBody')}</p>
      </div>
      <Button asChild variant="accent" size="lg" className="px-6 font-bold">
        <Link href={checkoutStatusPath(pending.reference)}>
          {t('band.finishPayment')}
          <ArrowRight aria-hidden strokeWidth={2.5} />
        </Link>
      </Button>
    </section>
  )
}

/** The band before any enrolment: explore programmes, the programme finder or a demo class. */
export async function EmptyBand() {
  const t = await getTranslations('dashboard')
  return (
    <section
      aria-labelledby="board-title"
      className={cn(BAND, GLOW_YELLOW, 'stagger')}
      style={RISE}
    >
      <div className="flex min-w-0 flex-col gap-4">
        <p className={cn(LABEL, 'text-yellow')}>{t('empty.label')}</p>
        <h2 id="board-title" className={TITLE}>
          {t('empty.title')}
        </h2>
        <p className="max-w-[40rem] text-ink/80">{t('empty.body')}</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild variant="accent" size="lg" className="px-6 font-bold">
            <Link href="/programmes">{t('empty.explore')}</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href={FINDER_PATH}>{t('empty.finder')}</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
