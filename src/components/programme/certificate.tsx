import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import { getTranslations } from 'next-intl/server'

import { Button } from '@/components/ui/button'
import { type Level, programmeHref } from '@/modules/catalog/programmes'
import type { SubjectTone } from '@/modules/catalog/tones'

import { ProgrammeHead } from './head'

/** A certificate line's place: lines write in one after another, as on the resume page. */
const line = (i: number) => ({ '--i': i }) as CSSProperties

const CALLOUTS = ['name', 'earn', 'projects', 'share'] as const

/**
 * "Your certificate" (D119): a sample of the completion certificate, tilted
 * in 3D, that writes itself in line by line with a scan and a seal as it
 * scrolls into view (like the resume on the resume-building page), with what
 * it says, how to earn it (the course's own requirements) and the syllabus
 * PDF and the seat dialog beside it. Only for an institute completion
 * certificate; the sample name and ID are placeholders, marked as a sample.
 * Motion is CSS only (opacity and transform) and stops with reduced motion.
 */
export async function ProgrammeCertificate({
  tone,
  slug,
  title,
  levels,
  projects,
  instituteName,
  requirements,
  offer,
}: {
  tone: SubjectTone
  slug: string
  title: string
  levels: Level[]
  projects: number
  instituteName: string
  requirements: string | null
  /** True while the introductory offer is on: "Claim your free seat". */
  offer: boolean
}) {
  const [t, tl] = await Promise.all([
    getTranslations('programme.certificate'),
    getTranslations('labels'),
  ])
  const by = instituteName
  const callouts = CALLOUTS.flatMap((key) => {
    if (key === 'earn' && !requirements) return []
    const body =
      key === 'name'
        ? t('callouts.name.body', { issuer: by })
        : key === 'earn'
          ? requirements!
          : key === 'projects'
            ? t('callouts.projects.body', { count: projects })
            : t('callouts.share.body')
    return [{ key, title: t(`callouts.${key}.title`), body }]
  })

  return (
    <section
      id="certificate"
      aria-labelledby="certificate-title"
      data-tone={tone}
      className="scroll-mt-24 overflow-hidden py-[6.5rem]"
    >
      <div className="container-page flex flex-col gap-12">
        <ProgrammeHead
          id="certificate-title"
          label={t('label')}
          title={t('title')}
          lede={t('lede')}
        />
        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <figure className="cert-stage">
            <div className="cert-card relative overflow-hidden rounded-[1.5rem] border border-rule bg-paper-raised p-[clamp(1.25rem,4vw,2.5rem)] shadow-lift">
              <span aria-hidden className="road-scan" />
              <div className="relative flex flex-col items-center gap-3 rounded-[1rem] border-2 border-dashed border-tone px-4 py-8 text-center sm:px-8">
                <p
                  className="road-write flex w-full items-center justify-between gap-3"
                  style={line(0)}
                >
                  <span className="font-display text-lg font-bold">{instituteName}</span>
                  <span className="rounded-full bg-saffron-wash px-3 py-1 text-xs font-semibold">
                    {t('sample')}
                  </span>
                </p>
                <p className="road-write annot pt-3 text-tone-deep" style={line(1)}>
                  {tl('certificate.institute_completion')}
                </p>
                <p className="road-write text-sm text-ink-soft" style={line(2)}>
                  {t('certifies')}
                </p>
                <p
                  className="road-write font-display text-[clamp(1.75rem,4vw,2.5rem)] leading-tight font-bold tracking-[-0.02em] underline decoration-tone decoration-2 underline-offset-8"
                  style={line(3)}
                >
                  {t('sampleName')}
                </p>
                <p className="road-write text-sm text-ink-soft" style={line(4)}>
                  {t('completed')}
                </p>
                <p
                  className="road-write text-title leading-[1.15] tracking-[-0.02em]"
                  style={line(5)}
                >
                  {title}
                </p>
                <p className="road-write flex flex-wrap justify-center gap-2" style={line(6)}>
                  {levels.length > 0 && (
                    <span className="rounded-full bg-tone px-3 py-1 text-[0.8125rem] font-semibold text-tone-ink">
                      {t('level', { level: tl(`level.${levels[0]!}`) })}
                    </span>
                  )}
                  <span className="rounded-full bg-tone-wash px-3 py-1 text-[0.8125rem] font-semibold text-tone-deep">
                    {t('projects', { count: projects })}
                  </span>
                </p>
                <div
                  className="road-write flex w-full items-end justify-between gap-4 pt-6 text-left"
                  style={line(7)}
                >
                  <span className="flex flex-col gap-1">
                    <span aria-hidden className="h-px w-32 bg-ink/40" />
                    <span className="text-xs text-ink-soft">{t('signed', { issuer: by })}</span>
                  </span>
                  <span
                    aria-hidden
                    className="road-tick flex size-16 shrink-0 items-center justify-center rounded-full border-4 border-double border-tone bg-tone-wash text-2xl font-extrabold text-tone-deep"
                  >
                    ✓
                  </span>
                </div>
              </div>
            </div>
            <figcaption className="pt-4 text-center text-sm text-ink-soft">
              {t('caption')}
            </figcaption>
          </figure>

          <div className="flex flex-col gap-6">
            <ul className="flex flex-col gap-3">
              {callouts.map((c) => (
                <li
                  key={c.key}
                  className="reveal flex items-start gap-3 rounded-[1rem] border border-rule bg-paper-raised p-4"
                >
                  <span
                    aria-hidden
                    className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-yellow font-extrabold text-black"
                  >
                    ✓
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <strong>{c.title}</strong>
                    <span className="text-[0.9375rem] leading-[1.5] text-ink-soft">{c.body}</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-3">
              {/* Opens the seat dialog with this course picked (D119); without JavaScript, the closing band. */}
              <Button asChild size="lg">
                <Link
                  href={`${programmeHref(slug)}#plan`}
                  data-seat-claim
                  data-seat-course={programmeHref(slug)}
                >
                  {offer ? t('claimSeat') : t('claimSeatNoOffer')} <ArrowRight aria-hidden />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
