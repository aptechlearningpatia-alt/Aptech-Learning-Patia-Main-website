import { ArrowRight, Check } from 'lucide-react'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import type { Format } from '@/i18n/format'
import { todayIn } from '@/lib/time'
import { cn } from '@/lib/utils'
import type { LessonLink } from '@/modules/learning/lessons'
import type { Roadmap, RoadmapStep, StepState } from '@/modules/learning/rules'

import { DashboardCard } from './card'

const MARK: Record<StepState, string> = {
  done: 'border-black bg-black text-yellow dark:border-rule-strong',
  current: 'border-yellow bg-yellow text-black',
  catch_up: 'border-saffron-deep bg-saffron-wash text-saffron-deep',
  upcoming: 'border-rule bg-paper-raised text-ink',
}

/**
 * "My roadmap": the learner's phases (or syllabus modules) in order, each with
 * where it stands — completed, classes done with practice to finish, in
 * progress with its share of classes held, up next, or when it starts. A
 * phase with recorded lessons (M29) links to its first one.
 */
export async function RoadmapCard({
  roadmap,
  zone,
  format,
  lessons = [],
}: {
  roadmap: Roadmap
  zone: string
  format: Format
  /** The course's lessons the learner can see, in teaching order (listLessons). */
  lessons?: LessonLink[]
}) {
  const t = await getTranslations('dashboard')
  const hasCurrent = roadmap.steps.some((s) => s.state === 'current')
  const firstUpcoming = roadmap.steps.findIndex((s) => s.state === 'upcoming')
  const status = (step: RoadmapStep, i: number) => {
    switch (step.state) {
      case 'done':
        return t('roadmap.done')
      case 'catch_up':
        return t('roadmap.catchUp', { count: step.tasks - step.tasksDone })
      case 'current':
        return t('roadmap.current', { percent: step.percent })
      case 'upcoming':
        if (hasCurrent && i === firstUpcoming) return t('roadmap.next')
        return step.startsAt
          ? t('roadmap.starts', {
              date: format.date(todayIn(zone, new Date(step.startsAt)), 'weekdayDayMonth'),
            })
          : t('roadmap.later')
    }
  }
  return (
    <DashboardCard id="roadmap" title={t('roadmap.title')}>
      {roadmap.kind === null ? (
        <p className="text-sm text-ink-soft">{t('roadmap.empty')}</p>
      ) : (
        <ol className="flex flex-col">
          {roadmap.steps.map((step, i) => (
            <li
              key={i}
              aria-current={roadmap.current === i && step.state === 'current' ? 'step' : undefined}
              className="flex gap-3.5"
            >
              <span className="flex w-[1.625rem] shrink-0 flex-col items-center">
                <span
                  aria-hidden
                  className={cn(
                    'flex size-[1.625rem] shrink-0 items-center justify-center rounded-full border-2 text-xs font-extrabold tabular-nums',
                    MARK[step.state],
                  )}
                >
                  {step.state === 'done' ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                </span>
                {i < roadmap.steps.length - 1 && (
                  <span aria-hidden className="min-h-[1.125rem] w-0.5 flex-1 bg-rule" />
                )}
              </span>
              <span className="flex min-w-0 flex-col gap-0.5 pb-4">
                <span className="font-semibold">{step.title}</span>
                <span className="text-[0.8125rem] text-ink-soft">{status(step, i)}</span>
                {step.phase !== null && <PhaseLessonsLink lessons={lessons} step={step} />}
              </span>
            </li>
          ))}
        </ol>
      )}
    </DashboardCard>
  )
}

/** "3 recorded lessons →" under a phase that has lessons: to its first one. */
async function PhaseLessonsLink({ lessons, step }: { lessons: LessonLink[]; step: RoadmapStep }) {
  const inPhase = lessons.filter((l) => l.phase === step.phase)
  if (!inPhase.length) return null
  const t = await getTranslations('dashboard.roadmap')
  return (
    <Link
      href={inPhase[0]!.href}
      className="group mt-1 inline-flex items-center gap-1 self-start text-[0.8125rem] font-bold underline-offset-4"
    >
      <span className="underline group-hover:decoration-2">
        {t.rich('lessons', {
          count: inPhase.length,
          phase: step.title,
          sr: (chunks) => <span className="sr-only">{chunks}</span>,
        })}
      </span>
      <ArrowRight aria-hidden className="size-3.5 shrink-0" strokeWidth={2.5} />
    </Link>
  )
}
