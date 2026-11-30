'use client'

import { ArrowRight, Flag } from 'lucide-react'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import { useTranslations } from 'next-intl'

import { useOffer } from '@/components/site/offer-context'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { levelRoute, type ProgrammePhase, programmeHref } from '@/modules/catalog/programmes'
import type { SubjectTone } from '@/modules/catalog/tones'

import { ProgrammeHead } from './head'
import { useProgramme } from './programme-state'

/** A roadmap line's place in its card: lines write in one after another, as on the resume page. */
const line = (i: number) => ({ '--i': i }) as CSSProperties

/**
 * The animated roadmap (D117): the whole route for the level on show, with
 * nothing to click through. A road runs down the page and fills in the
 * programme's colour as it scrolls past; each phase is a stop on it (alternating
 * sides on wide screens) with its weeks, kind, title, outcome, what you'll learn,
 * the project you'll build and why it matters, sliding in as it arrives and
 * then writing itself in line by line with a scan and a tick, like the resume
 * on the resume-building page. The
 * road ends at "Job-ready" with "Claim your free seat" (the seat dialog,
 * D119) and the syllabus PDF, so the next step is one click. Changing the level redraws the road. Motion is CSS only (opacity and
 * transform) and stops with reduced motion; everything shows without it.
 */
export function Curriculum({
  tone,
  phases,
  slug,
}: {
  tone: SubjectTone
  phases: ProgrammePhase[]
  slug: string
}) {
  const t = useTranslations('programme.curriculum')
  const tl = useTranslations('labels')
  const offer = useOffer()
  const { level, levelChanged } = useProgramme()
  if (!level) return null
  const route = levelRoute(phases, level)
  // Each phase's first week: 1, then after the weeks of the phases before it.
  const starts = route.map((_, i) =>
    route.slice(0, i).reduce((sum, phase) => sum + phase.levelWeeks, 1),
  )
  const total = route.reduce((sum, phase) => sum + phase.levelWeeks, 0)

  return (
    <section
      id="modules"
      aria-labelledby="modules-title"
      data-tone={tone}
      className="scroll-mt-24 pt-10 pb-[6.5rem]"
    >
      <div className="container-page flex flex-col gap-10">
        <ProgrammeHead
          id="modules-title"
          label={t('label')}
          title={t('title')}
          lede={t('lede', { level: tl(`level.${level}`), count: route.length, weeks: total })}
        />

        <ol key={level} className="roadmap relative flex flex-col gap-8 md:gap-4">
          <span aria-hidden className="roadmap-road">
            <span className="roadmap-fill journey-fill-y" />
          </span>
          {route.map((phase, i) => {
            const from = starts[i]!
            const side = i % 2 === 0 ? 'left' : 'right'
            return (
              <li key={`${level}-${i}`} className={cn('roadmap-stop', `roadmap-${side}`)}>
                <span aria-hidden className="roadmap-node font-mono">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <article
                  className={cn(
                    'roadmap-card lift relative flex flex-col gap-3.5 overflow-hidden rounded-[1.5rem] border border-rule bg-paper-raised p-[clamp(1.25rem,2.5vw,1.75rem)]',
                    levelChanged && 'motion-safe:animate-[rise_400ms_var(--ease-out-quint)_both]',
                  )}
                >
                  <span aria-hidden className="road-scan" />
                  <span
                    aria-hidden
                    className="road-tick absolute top-4 right-4 flex size-7 items-center justify-center rounded-lg bg-yellow font-extrabold text-black"
                  >
                    ✓
                  </span>
                  <p className="road-write flex flex-wrap items-center gap-2 pr-10" style={line(0)}>
                    <span className="rounded-[0.5rem] bg-tone px-2.5 py-1 text-[0.8125rem] font-semibold text-tone-ink">
                      {phase.levelWeeks === 1
                        ? t('weekOne', { week: from })
                        : t('weeksRange', { from, to: from + phase.levelWeeks - 1 })}
                    </span>
                    <span className="annot rounded-[0.5rem] bg-tone-wash px-2.5 py-1 text-tone-deep">
                      {tl(`phaseKind.${phase.kind}`)}
                    </span>
                  </p>
                  <h3
                    className="road-write text-title leading-[1.15] tracking-[-0.02em] text-wrap"
                    style={line(1)}
                  >
                    {phase.title}
                  </h3>
                  <p className="road-write leading-[1.6] text-ink-soft" style={line(2)}>
                    {phase.outcome}
                  </p>
                  {phase.topics.length > 0 && (
                    <div className="road-write flex flex-col gap-2" style={line(3)}>
                      <p id={`phase-learn-${i}`} className="annot text-ink-soft">
                        {t('learn')}
                      </p>
                      <ul aria-labelledby={`phase-learn-${i}`} className="flex flex-wrap gap-1.5">
                        {phase.topics.map((topic, n) => (
                          <li
                            key={`${n}-${topic.title}`}
                            title={topic.detail ?? undefined}
                            className="rounded-full border border-rule px-3 py-1 text-[0.875rem] font-medium"
                          >
                            {topic.title}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div
                    data-tone={tone}
                    className="road-write on-black flex flex-col gap-1 rounded-[1.125rem] bg-paper p-4 dark:border dark:border-rule"
                    style={line(4)}
                  >
                    <p className="annot text-tone-deep">{t('build')}</p>
                    <p className="text-[1.0625rem] leading-tight font-bold">{phase.project}</p>
                    {phase.whyItMatters && (
                      <p className="pt-1 text-[0.875rem] leading-[1.5] text-ink/75">
                        {phase.whyItMatters}
                      </p>
                    )}
                  </div>
                </article>
              </li>
            )
          })}
          <li className="roadmap-stop roadmap-finish">
            <span aria-hidden className="roadmap-node roadmap-node-finish">
              <Flag className="size-5" />
            </span>
            <div className="roadmap-card flex flex-col items-center gap-3 rounded-[1.5rem] border border-rule bg-paper-raised p-6 text-center">
              <h3 className="text-title leading-[1.15] tracking-[-0.02em]">{t('finishTitle')}</h3>
              <p className="max-w-[32rem] leading-[1.6] text-ink-soft">
                {t('finishBody', { count: route.length })}
              </p>
              <div aria-hidden className="flex w-full max-w-[22rem] flex-col gap-1.5">
                <span className="flex justify-between text-xs font-bold">
                  <span>{t('meter')}</span>
                  <span className="font-mono">
                    {route.length} / {route.length}
                  </span>
                </span>
                <span className="h-2.5 overflow-hidden rounded-full bg-paper-sunken">
                  <span className="road-meter" />
                </span>
              </div>
              <span className="flex flex-wrap justify-center gap-3">
                {/* Opens the seat dialog with this course picked (D119); without JavaScript, the closing band. */}
                <Button asChild size="lg">
                  <Link
                    href={`${programmeHref(slug)}#plan`}
                    data-seat-claim
                    data-seat-course={programmeHref(slug)}
                  >
                    {offer ? t('enrolFree') : t('enrol')} <ArrowRight aria-hidden />
                  </Link>
                </Button>
              </span>
            </div>
          </li>
        </ol>
      </div>
    </section>
  )
}
