import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { SectionHead } from '@/components/blueprint/section-head'
import { FINDER_PATH, type ProgrammeSummary } from '@/modules/catalog/programmes'

import {
  RoadmapButton,
  type RoadmapChoice,
  RoadmapForm,
  RoadmapRequestProvider,
} from './roadmap-request'

const hidden = (chunks: ReactNode) => <span className="sr-only">{chunks}</span>

/**
 * "One roadmap per programme" (Resources board, M32): a card per published
 * programme with its stages drawn as a route on a black panel in the
 * programme's colour, "Get the free PDF" (the request dialog; without
 * JavaScript the page reloads with `chosen`'s form open here) and a link to
 * the programme, then the way to the programme finder. `expired` shows a
 * notice for a visitor whose download link no longer works. No fees.
 */
export async function RoadmapsSection({
  programmes,
  chosen,
  expired,
  brand,
  step,
}: {
  programmes: ProgrammeSummary[]
  /** The roadmap whose form the page shows inline (`?roadmap=`), if any. */
  chosen?: ProgrammeSummary
  expired: boolean
  brand: string
  step: number
}) {
  const [t, tl] = await Promise.all([
    getTranslations('resources.roadmaps'),
    getTranslations('labels'),
  ])
  const withStages = programmes.filter((p) => p.phases.length > 0)
  const choices: RoadmapChoice[] = withStages.map((p) => ({
    slug: p.slug,
    title: p.title,
    tone: p.tone,
    stages: p.phases.length,
  }))
  const levelRange = (p: ProgrammeSummary) => {
    const first = p.levels[0]
    const last = p.levels.at(-1)
    if (!first || !last) return ''
    return first === last
      ? tl(`level.${first}`)
      : t('levelRange', { from: tl(`level.${first}`), to: tl(`level.${last}`) })
  }
  const inline = chosen && choices.find((c) => c.slug === chosen.slug)

  return (
    <section id="roadmaps" aria-labelledby="roadmaps-title" className="container-page pb-24">
      <SectionHead
        id="roadmaps-title"
        step={step}
        label={t('label')}
        title={t('title')}
        aside={<p className="text-[1.0625rem] leading-[1.6]">{t('lede')}</p>}
      />

      {expired && (
        <p
          role="status"
          className="mb-6 rounded-2xl border border-yellow/45 bg-saffron-wash px-5 py-4 font-semibold text-ink dark:border-yellow/25"
        >
          {t('expired')}
        </p>
      )}

      {inline && (
        <div
          id="get-roadmap"
          className="mx-auto mb-10 max-w-[33.75rem] scroll-mt-28 rounded-[1.75rem] border border-rule bg-paper-raised p-6 sm:p-[1.875rem]"
        >
          <RoadmapForm choice={inline} brand={brand} idPrefix="get-roadmap" headingLevel={3} />
        </div>
      )}

      {withStages.length === 0 ? (
        <p className="text-ink-soft">{t('empty')}</p>
      ) : (
        <RoadmapRequestProvider roadmaps={choices} brand={brand}>
          <ul className="grid [grid-template-columns:repeat(auto-fit,minmax(min(16.25rem,100%),1fr))] gap-4">
            {withStages.map((p) => {
              const stages = p.phases
              return (
                <li key={p.id} className="flex">
                  <article
                    aria-labelledby={`roadmap-${p.slug}-title`}
                    className="flex w-full flex-col gap-3.5 rounded-[1.75rem] border border-rule bg-paper-raised p-5 transition-[translate,box-shadow] duration-200 hover:shadow-lift motion-safe:hover:-translate-y-1.5"
                  >
                    <div
                      role="img"
                      aria-label={t('mapLabel', {
                        programme: p.title,
                        stages: stages.map((s) => s.title).join(t('then')),
                      })}
                      data-tone={p.tone}
                      className="on-black tone-glow flex flex-col overflow-hidden rounded-[1.25rem] px-[1.125rem] pt-[1.125rem] pb-3.5 dark:ring-1 dark:ring-rule dark:ring-inset"
                    >
                      <span className="annot mb-3 text-[0.6875rem] text-ink-soft">
                        {t('start')}
                      </span>
                      {stages.map((stage, i) => {
                        const last = i === stages.length - 1
                        return (
                          <span key={`${i}-${stage.title}`} className="flex items-stretch gap-3">
                            <span className="flex w-4 flex-col items-center">
                              <span
                                className={
                                  last
                                    ? 'size-4 shrink-0 rounded-full border-[3px] border-tone bg-paper'
                                    : 'size-4 shrink-0 rounded-full border-[3px] border-tone bg-tone'
                                }
                              />
                              {!last && <span className="min-h-4 w-[3px] flex-1 bg-tone/55" />}
                            </span>
                            <span className="-mt-0.5 flex flex-col gap-px pb-3">
                              <span className="text-sm leading-[1.3] font-semibold">
                                {stage.title}
                              </span>
                              <span className="annot text-[0.6875rem] leading-[1.3] text-ink-soft">
                                {tl(`phaseKind.${stage.kind}`)}
                              </span>
                            </span>
                          </span>
                        )
                      })}
                    </div>
                    <p className="annot flex items-start gap-2 text-ink-soft">
                      <span
                        aria-hidden
                        data-tone={p.tone}
                        className="mt-[0.3rem] size-2.5 shrink-0 rounded-full bg-tone"
                      />
                      <span>
                        {t.rich('meta', {
                          stages: stages.length,
                          levels: levelRange(p),
                          nowrap: (chunks) => <span className="whitespace-nowrap">{chunks}</span>,
                        })}
                      </span>
                    </p>
                    <h3
                      id={`roadmap-${p.slug}-title`}
                      className="text-[1.375rem] leading-[1.15] tracking-[-0.02em]"
                    >
                      {p.title}
                    </h3>
                    {p.tagline && (
                      <p className="text-[0.9375rem] leading-[1.55] text-ink-soft">{p.tagline}</p>
                    )}
                    <div className="mt-auto flex flex-wrap items-center gap-x-3.5 gap-y-2">
                      <RoadmapButton slug={p.slug}>
                        {t.rich('get', { programme: p.title, hidden })}
                      </RoadmapButton>
                      <Link
                        href={p.href}
                        className="inline-flex min-h-6 items-center text-sm font-semibold underline underline-offset-[0.18em]"
                      >
                        {t.rich('view', { programme: p.title, hidden })}
                      </Link>
                    </div>
                  </article>
                </li>
              )
            })}
          </ul>
        </RoadmapRequestProvider>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-yellow px-7 py-6 text-black">
        <div className="flex flex-col gap-1">
          <p className="font-display text-[clamp(1.25rem,2.2vw,1.75rem)] leading-[1.1] font-bold tracking-[-0.02em]">
            {t('finder.title')}
          </p>
          <p className="text-[0.9375rem]">{t('finder.lede')}</p>
        </div>
        <Link
          href={FINDER_PATH}
          className="on-black inline-flex min-h-[3.375rem] items-center justify-center rounded-full px-7 font-semibold transition-[translate] duration-150 motion-safe:hover:-translate-y-0.5"
        >
          {t('finder.action')}
        </Link>
      </div>
    </section>
  )
}
