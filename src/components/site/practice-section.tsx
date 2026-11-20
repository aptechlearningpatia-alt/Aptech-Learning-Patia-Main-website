import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { CARD_CLASS } from '@/components/dashboard/card'
import type { Format } from '@/i18n/format'
import { cn } from '@/lib/utils'
import type { SubjectTone } from '@/modules/catalog/tones'
import type { PracticeOverview } from '@/modules/learning/practice'

import { ClassProgress } from './class-progress'
import { PracticeStatus } from './practice-status'

/**
 * A learner's practice in one batch ("Projects & assignments" card on the
 * enrolment page): course progress, the next task and every unit with its
 * status and dates. Units that haven't opened aren't links.
 */
export async function PracticeSection({
  reference,
  practice,
  timezone,
  format,
  tone,
}: {
  reference: string
  practice: PracticeOverview
  timezone: string
  format: Format
  /** The programme colour for links and the next-task panel. */
  tone?: SubjectTone
}) {
  const t = await getTranslations('practice')
  if (!practice.units.length) return null
  const href = (unitId: number) => `/dashboard/${reference}/practice/${unitId}`
  const next = practice.next
  const now = new Date()
  /** Due date, or "was due" once it has passed without the work being done. */
  const due = (v: (typeof practice.units)[number], lower = false) => {
    const when = format.instant(new Date(v.dueAt), timezone)
    const overdue = !v.complete && new Date(v.dueAt) < now
    return t(overdue ? (lower ? 'nextWasDue' : 'wasDue') : lower ? 'nextDue' : 'dueOn', { when })
  }
  return (
    <section
      id="practice"
      aria-labelledby="practice-title"
      data-tone={tone}
      className={cn(CARD_CLASS, 'gap-5')}
    >
      <h2 id="practice-title" className="text-h3">
        {t('title')}
      </h2>
      {practice.progress && (
        <ClassProgress
          done={practice.progress.done}
          total={practice.progress.total}
          label={t('progress', practice.progress)}
        />
      )}
      {next && (
        <p className="rounded-lg bg-tone-wash p-4" data-testid="next-task">
          <span className="font-bold">{t('nextTask')} </span>
          {next.state === 'locked' ? (
            t('nextOpens', {
              n: next.unit.classNumber,
              title: next.unit.title,
              when: format.instant(new Date(next.opensAt), timezone),
            })
          ) : (
            <>
              <Link
                href={href(next.unit.id)}
                className="font-semibold underline decoration-tone decoration-2"
              >
                {t('unitName', { n: next.unit.classNumber, title: next.unit.title })}
              </Link>
              , {due(next, true)}
            </>
          )}
        </p>
      )}
      <ol>
        {practice.units.map((v) => (
          <li
            key={v.unit.id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border py-3 last:border-0"
          >
            <div className="min-w-0 space-y-0.5">
              <p className="font-bold">
                {v.state === 'locked' ? (
                  t('unitName', { n: v.unit.classNumber, title: v.unit.title })
                ) : (
                  <Link
                    href={href(v.unit.id)}
                    className="underline decoration-tone decoration-2 underline-offset-4"
                  >
                    {t('unitName', { n: v.unit.classNumber, title: v.unit.title })}
                  </Link>
                )}
                {v.unit.required === false && (
                  <span className="annot ml-2 font-semibold text-ink-soft">{t('optional')}</span>
                )}
              </p>
              <p className="text-sm text-ink-soft">
                {v.state === 'locked'
                  ? t('opensOn', { when: format.instant(new Date(v.opensAt), timezone) })
                  : due(v)}
              </p>
            </div>
            <PracticeStatus state={v.state} />
          </li>
        ))}
      </ol>
    </section>
  )
}
