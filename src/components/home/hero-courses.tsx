import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { Button } from '@/components/ui/button'
import { MarkedText } from '@/components/site/marked-text'
import { type ProgrammeSummary } from '@/modules/catalog/programmes'
import { fillTokens, written } from '@/modules/content/page-content'
import type { PageContent } from '@/payload-types'

import { ART_ICONS } from './icons'

function Icon({ d, className = 'size-5' }: { d: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={d} />
    </svg>
  )
}

/**
 * The home page's opening (D130, D134): the courses are the stars. "Get
 * job-ready in …" with the subject changing, then the courses staff chose
 * for the home page as large cards that float and glow in the brand accent
 * (D131), each with "Explore the course" (its page) and "Reserve a seat" (the
 * seat dialog with that course picked, D119). No prices (D135). Warm lights
 * drift behind; all motion stops with reduced motion. The h1 itself is never
 * animated.
 */
type HeroContent = NonNullable<PageContent['home']>['hero']

/** Course cards per row from md up: as many as there are, up to three. */
const COLUMNS = ['', 'md:grid-cols-1', 'md:grid-cols-2', 'md:grid-cols-3'] as const

export async function HomeHeroCourses({
  programmes,
  total,
  content,
}: {
  programmes: ProgrammeSummary[]
  /** How many programmes are published in all (the cards show the ones chosen for home). */
  total: number
  /** Staff-written words from Page content (D141); empty fields use the built-in text. */
  content: HeroContent
}) {
  const t = await getTranslations('home.hero2')
  const courses = programmes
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
            {t('subjectsSr', { list: courses.map((p) => p.title).join(', ') })}
          </span>
          <span aria-hidden className="hero-cycle block">
            {courses.map((p) => (
              <span key={p.slug} data-tone={p.tone} className="text-[color:var(--tone)]">
                {p.shortName}
              </span>
            ))}
          </span>
        </h1>
        <p className="max-w-[40rem] text-xl font-medium text-ink/80">
          {lede ? fillTokens(lede, { count: total }) : t('lede', { count: total })}
        </p>

        <ul
          id="courses"
          className={`grid w-full max-w-[72rem] scroll-mt-28 gap-5 pt-2 text-left ${COLUMNS[Math.min(courses.length, 3)]}`}
        >
          {courses.map((p, i) => (
            <li
              key={p.slug}
              data-tone={p.tone}
              className="hero-card"
              style={{ animationDelay: `${-i * 1.6}s` }}
            >
              <Link href={p.href} className="flex flex-col gap-3 no-underline">
                <span className="flex items-center justify-between gap-3">
                  <span className="flex size-12 items-center justify-center rounded-2xl bg-tone text-tone-ink">
                    <Icon d={ART_ICONS[p.art]} className="size-6" />
                  </span>
                  <span className="rounded-full bg-paper-sunken px-3 py-1 text-xs font-semibold">
                    {t('levels', { count: p.levels.length })}
                  </span>
                </span>
                <span className="font-display text-[1.625rem] leading-[1.15] font-bold tracking-[-0.02em]">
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
