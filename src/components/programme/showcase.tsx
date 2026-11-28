import { ArrowDown, ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { Button } from '@/components/ui/button'
import {
  type BatchType,
  isCoursePhase,
  type Level,
  phaseLevels,
  planHref,
  type ProgrammeDetail,
  programmeHref,
} from '@/modules/catalog/programmes'

import { ProgrammeScene } from './scene'

/**
 * The programme page's opening (M36, D111): the programme's name and promise,
 * its 3D scene, "Reserve a seat" (the seat dialog, D119), the facts in a line
 * and a nudge to scroll for the whole course. No fees (D135).
 */
export async function ProgrammeShowcase({
  programme,
  batchTypes,
  offerPrice,
}: {
  programme: ProgrammeDetail
  batchTypes: BatchType[]
  /** "₹49" while the introductory offer is on: shown struck beside "Free right now" (D112). */
  offerPrice: string | null
}) {
  const [t, tl] = await Promise.all([
    getTranslations('programme.showcase'),
    getTranslations('labels'),
  ])
  // The course's own phases: the internship's four weeks are listed in its own level further down.
  const phases = programme.phases.filter((p) => isCoursePhase(phaseLevels(p.weeks)))
  const skills = phases.flatMap((p) => p.skills)
  return (
    <section
      aria-labelledby="programme-title"
      data-tone={programme.tone}
      className="on-black relative overflow-hidden bg-[radial-gradient(50%_50%_at_50%_70%,color-mix(in_srgb,var(--tone)_26%,transparent),transparent_70%)]"
    >
      <div className="container-page flex flex-col items-center gap-5 pt-14 pb-14 text-center">
        <p className="flex flex-wrap justify-center gap-2">
          <span className="rounded-full bg-tone px-3 py-1 text-[0.8125rem] font-semibold text-tone-ink">
            {t('course')}
          </span>
          <span className="rounded-full bg-paper-sunken px-3 py-1 text-[0.8125rem] font-semibold">
            {t('live')}
          </span>
          {programme.levels.length > 0 && (
            <span className="rounded-full bg-paper-sunken px-3 py-1 text-[0.8125rem] font-semibold">
              {programme.levels.map((l) => tl(`level.${l}`)).join(' · ')}
            </span>
          )}
        </p>
        <h1
          id="programme-title"
          className="max-w-[60rem] text-[clamp(2.75rem,6vw,5.5rem)] leading-[1.03] font-extrabold tracking-[-0.035em]"
        >
          {programme.title}
        </h1>
        <p className="max-w-[44rem] text-xl leading-[1.55] text-ink/80">
          {programme.tagline ?? programme.overview}
        </p>

        <ProgrammeScene
          art={programme.art}
          phases={phases.map((p) => p.title)}
          cloudLabels={skills.slice(0, 3)}
        />

        {offerPrice && (
          <p className="flex flex-wrap items-baseline justify-center gap-x-3 gap-y-1 rounded-full border border-yellow/40 bg-paper-raised px-5 py-2">
            <span className="text-lg text-ink/60 line-through decoration-2">{offerPrice}</span>
            <span className="font-display text-2xl font-extrabold text-yellow">{t('freeNow')}</span>
            <span className="text-sm text-ink/70">{t('freeNowNote')}</span>
          </p>
        )}
        <div className="flex flex-wrap justify-center gap-3.5">
          {/* Opens the seat dialog with this course picked (D119); without JavaScript, the closing band. */}
          <Button asChild size="lg" className="h-[3.75rem] px-9 text-lg">
            <Link
              href={`${programmeHref(programme.slug)}#plan`}
              data-seat-claim
              data-seat-course={programmeHref(programme.slug)}
            >
              {offerPrice ? t('claimSeat') : t('claimSeatNoOffer')} <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>
        <dl className="flex flex-wrap justify-center gap-x-10 gap-y-3 pt-2">
          {programme.levels.length > 0 && (
            <div>
              <dt className="text-[0.8125rem] text-ink/70">{t('length')}</dt>
              <dd className="font-semibold">
                {programme.levels
                  .map((l: Level) =>
                    t('weeks', { level: tl(`level.${l}`), weeks: programme.weeks[l] }),
                  )
                  .join(' · ')}
              </dd>
            </div>
          )}
          {batchTypes.length > 0 && (
            <div>
              <dt className="text-[0.8125rem] text-ink/70">{t('batches')}</dt>
              <dd className="font-semibold">
                {batchTypes.map((b) => tl(`batchType.${b}`)).join(' · ')}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-[0.8125rem] text-ink/70">{t('build')}</dt>
            <dd className="font-semibold">{t('projects', { count: phases.length })}</dd>
          </div>
        </dl>
        <Link
          href={planHref(programme.slug, {}, 'levels')}
          className="flex items-center gap-1.5 pt-1 text-sm text-ink/70 no-underline hover:text-ink"
        >
          {t('scroll')} <ArrowDown aria-hidden className="size-4 motion-safe:animate-bounce" />
        </Link>
      </div>
    </section>
  )
}
