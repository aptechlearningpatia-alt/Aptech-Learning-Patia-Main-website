import { ArrowRight } from 'lucide-react'
import type { CSSProperties } from 'react'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { ProgrammeArt } from '@/components/blueprint/programme-art'
import { Button } from '@/components/ui/button'
import { MarkedText } from '@/components/site/marked-text'
import { type ProgrammeSummary } from '@/modules/catalog/programmes'
import { fillTokens, written } from '@/modules/content/page-content'
import type { PageContent } from '@/payload-types'

type HeroContent = NonNullable<PageContent['home']>['hero']

/** The most subjects the heading cycles through (`.hero-cycle-n2` … `-n6` in globals.css). */
const MAX_SUBJECTS = 6

/**
 * The home page's opening (D130, D134): the courses are the stars. "Get
 * job-ready in …" with the subject changing through every published course,
 * then the courses staff chose for the home page as large cards that float
 * and glow in the brand accent (D131), each with its illustration, "Explore the course" (its page) and "Reserve a seat" (the
 * seat dialog with that course picked, D119). No prices (D135). Warm lights
 * drift behind; all motion stops with reduced motion. The h1 itself is never
 * animated.
 */
/** Course cards per row: one on phones, two on tablets, then as many as there are, up to four. */
const COLUMNS = [
  '',
  'md:grid-cols-1',
  'md:grid-cols-2',
  'md:grid-cols-2 lg:grid-cols-3',
  'md:grid-cols-2 xl:grid-cols-4',
] as const

export async function HomeHeroCourses({
  programmes,
  subjects,
  total,
  content,
}: {
  programmes: ProgrammeSummary[]
  /** Every published programme, in order: the names the heading cycles through. */
  subjects: ProgrammeSummary[]
  /** How many programmes are published in all (the cards show the ones chosen for home). */
  total: number
  /** Staff-written words from Page content (D141); empty fields use the built-in text. */
  content: HeroContent
}) {
  const t = await getTranslations('home.hero2')
  const courses = programmes
  const names = subjects.slice(0, MAX_SUBJECTS)
  const badge = written(content?.badge)
  const title = written(content?.title)
  const lede = written(content?.lede)

  return (
    <section aria-labelledby="hero-title" className="on-black relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(color-mix(in_srgb,var(--ink)_8%,transparent)_1px,transparent_1.4px)] bg-[length:22px_22px]" />
        {courses.map((p, i) => (
          <span key={p.slug} data-tone={p.tone} className={`hero-orb hero-orb-${i + 1}`} />
        ))}
      </div>

      <div className="relative container-page flex flex-col items-center gap-7 pt-14 pb-12 text-center">
        <p className="flex items-center gap-2.5 rounded-full border border-rule bg-paper-raised px-4 py-2 text-[0.9375rem] font-medium">
          <span aria-hidden className="hero-ping size-2.5 rounded-full bg-yellow" />
          {badge ?? t('badge')}
        </p>

        <h1
          id="hero-title"
          className="text-[clamp(2.75rem,6.4vw,5.75rem)] leading-[1.02] font-extrabold tracking-[-0.04em]"
        >
          <span className="block">
            {title ? (
              <MarkedText text={title} />
            ) : (
              t.rich('title', { mark: (chunks) => <span className="text-yellow">{chunks}</span> })
            )}
          </span>
          <span className="sr-only">
            {t('subjectsSr', { list: names.map((p) => p.title).join(', ') })}
          </span>
          <span
            aria-hidden
            className={`hero-cycle hero-cycle-n${names.length} block max-sm:text-[0.72em]`}
            style={{ '--n': names.length } as CSSProperties}
          >
            {names.map((p, i) => (
              <span
                key={p.slug}
                data-tone={p.tone}
                className="text-[color:var(--tone)]"
                style={{ '--i': i } as CSSProperties}
              >
                {p.shortName}
              </span>
            ))}
          </span>
        </h1>
        <p className="max-w-[40rem] text-xl font-medium text-balance text-ink/80">
          {lede ? fillTokens(lede, { count: total }) : t('lede', { count: total })}
        </p>

        <ul
          id="courses"
          className={`grid w-full max-w-[80rem] scroll-mt-28 gap-5 pt-2 text-left ${COLUMNS[Math.min(courses.length, 4)]}`}
        >
          {courses.map((p, i) => (
            <li
              key={p.slug}
              data-tone={p.tone}
              className="hero-card"
              style={{ animationDelay: `${-i * 1.6}s` }}
            >
              <Link href={p.href} className="flex flex-col gap-3 no-underline">
                <span className="relative block aspect-[16/7] overflow-hidden rounded-[1.125rem]">
                  <ProgrammeArt
                    art={p.art}
                    tone={p.tone}
                    variant={p.artVariant}
                    className="size-full"
                  />
                  <span className="absolute right-2.5 bottom-2.5 rounded-full bg-black px-3 py-1 text-xs font-semibold text-white">
                    {t('levels', { count: p.levels.length })}
                  </span>
                </span>
                <span className="pt-1 font-display text-[1.5rem] leading-[1.15] font-bold tracking-[-0.02em]">
                  {p.title}
                </span>
                <span className="text-[0.9375rem] leading-[1.5] text-ink/75">{p.tagline}</span>
              </Link>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-4">
                <Button asChild>
                  <Link href={p.href}>
                    {t('explore')} <ArrowRight aria-hidden />
                  </Link>
                </Button>
                {/* Opens the seat dialog with this course picked (D119); without JavaScript, the course page. */}
                <Link
                  href={p.href}
                  data-seat-claim
                  data-seat-course={p.href}
                  className="inline-flex min-h-11 items-center text-[0.9375rem] font-semibold underline decoration-yellow decoration-2 underline-offset-4"
                >
                  {t('claimSeatNoOffer')}
                </Link>
              </div>
            </li>
          ))}
        </ul>
        {total > courses.length && (
          <Link
            href="/programmes"
            className="inline-flex min-h-11 items-center font-semibold underline decoration-yellow decoration-2 underline-offset-4"
          >
            {t('all', { count: total })}
          </Link>
        )}
      </div>
    </section>
  )
}
