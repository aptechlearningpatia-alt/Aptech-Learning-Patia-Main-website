import Link from 'next/link'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

/** The boards wrap headings and text plainly (the site's default balances headings). */
export const PLAIN_WRAP = 'block [&_:is(h1,h2,h3,p)]:text-wrap'

/** A raised panel (forms, lists, long text): the boards' 28px card. */
export const PANEL =
  'rounded-2xl border border-rule bg-paper-raised p-[clamp(1.25rem,3.5vw,2.5rem)]'

/** A card in a grid (events, mentors, batches): the boards' 24px card. */
export const CARD = 'rounded-xl border border-rule bg-paper-raised p-6'

/**
 * The home board's form look for a form inside a PANEL: paper-filled wells,
 * 14px semibold labels, and error lines that take room only once they have
 * something to say (CareerCallForm does the same on its card).
 */
export const BOARD_FIELDS =
  '[&_[id$=-error]:empty]:hidden [&_input:not([type=radio],[type=checkbox])]:bg-paper [&_label.block]:text-sm [&_label.block]:font-semibold [&_select]:bg-paper [&_select]:font-normal [&_textarea]:bg-paper'

/** "Nothing here yet": a dashed card. */
export const EMPTY_CARD =
  'flex flex-col gap-2.5 rounded-2xl border-[1.5px] border-dashed border-rule-strong bg-paper-raised p-8'

/** A section heading below the hero (smaller than the home page's section heads). */
export const SECTION_TITLE = 'text-h2 leading-[1.15]'

/** A card's heading (the boards' h3: display, tight). */
export const CARD_TITLE = 'text-[1.5rem] leading-[1.15] tracking-[-0.02em]'

/** The yellow highlight behind a word or two of a paper hero's h1 (Resources, Stories boards). */
export function heroMark(chunks: ReactNode) {
  return <span className="inline-block rounded-xl bg-yellow px-[0.12em] text-black">{chunks}</span>
}

/** The yellow words of a black hero's h1 (Services board). */
export function heroMarkOnBlack(chunks: ReactNode) {
  return <span className="text-yellow">{chunks}</span>
}

/** One step of a breadcrumb trail; the page itself has no href. */
export type Crumb = { label: string; href?: string }

/** A breadcrumb trail ("Home / Hackathons / …"), as on the Resources board. */
export function Crumbs({
  label,
  items,
  className,
}: {
  /** The navigation's accessible name. */
  label: string
  items: Crumb[]
  className?: string
}) {
  return (
    <nav aria-label={label} className={className}>
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
        {items.map((item, i) => (
          <li key={`${i}-${item.label}`} className="flex min-w-0 items-center gap-2">
            {i > 0 && <span aria-hidden>/</span>}
            {item.href ? (
              <Link
                href={item.href}
                className="inline-flex min-h-6 items-center font-semibold text-ink underline underline-offset-[0.18em] hover:decoration-2"
              >
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="break-words">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

/**
 * The top of a page in the new design: an optional breadcrumb, a small mono
 * label, the page's h1, a lede and its actions. `paper` is the Resources /
 * Stories intro on the page colour; `black` is the Services hero band with
 * the yellow glow (an `aside`, e.g. a short promise, sits beside it). Staff
 * and learner tools use `size="compact"` for a smaller heading.
 */
export function PageHero({
  id,
  title,
  top,
  label,
  lede,
  crumbs,
  crumbsLabel,
  aside,
  children,
  look = 'paper',
  size = 'page',
  className,
}: {
  /** Id of the h1, which names the section. */
  id: string
  title: ReactNode
  /** Chips or other small things above the label (e.g. an event's phase). */
  top?: ReactNode
  label?: ReactNode
  lede?: ReactNode
  crumbs?: Crumb[]
  crumbsLabel?: string
  /** A card beside the heading (wraps under it on narrow screens). */
  aside?: ReactNode
  /** Actions or facts under the lede. */
  children?: ReactNode
  look?: 'paper' | 'black'
  size?: 'page' | 'compact'
  className?: string
}) {
  const black = look === 'black'
  return (
    <section
      aria-labelledby={id}
      className={cn(
        black
          ? 'on-black border-b border-transparent bg-paper bg-[radial-gradient(45%_60%_at_85%_30%,color-mix(in_srgb,var(--yellow)_18%,transparent),transparent_70%)] dark:border-rule'
          : size === 'compact'
            ? 'pt-8 pb-10'
            : crumbs
              ? 'pt-10 pb-14'
              : // The Stories / About boards: 88px under the header, 48px to the content.
                'pt-22 pb-12',
        className,
      )}
    >
      <div
        className={cn(
          'container-page flex flex-col gap-[1.375rem]',
          black && (size === 'compact' ? 'py-14' : 'py-[clamp(3.5rem,8vw,5.5rem)]'),
        )}
      >
        {crumbs && crumbsLabel && <Crumbs label={crumbsLabel} items={crumbs} />}
        <div
          className={cn(
            'flex flex-wrap items-end gap-x-10 gap-y-8',
            crumbs && size === 'page' && 'pt-4',
          )}
        >
          <div className="flex min-w-0 flex-[1_1_35rem] flex-col gap-5 motion-safe:animate-rise">
            {top}
            {label && (
              <p className={cn('annot', black ? 'text-yellow' : 'text-ink-soft')}>{label}</p>
            )}
            <h1
              id={id}
              className={cn(
                'max-w-[65rem] break-words',
                size === 'compact' ? 'text-h2 leading-[1.15]' : 'text-h1 leading-[1.15]',
              )}
            >
              {title}
            </h1>
            {lede && (
              <div
                className={cn(
                  'max-w-[42.5rem] leading-[1.6]',
                  size === 'compact' ? 'text-[1.0625rem]' : 'text-lg',
                  black ? 'text-ink/80' : 'text-ink-soft',
                )}
              >
                {lede}
              </div>
            )}
            {children}
          </div>
          {aside && (
            <div className="flex min-w-0 flex-[1_1_18.75rem] flex-col motion-safe:animate-rise motion-safe:[animation-delay:150ms]">
              {aside}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

/** A short note beside a hero (the Services board's "honest promise" card). */
export function HeroNote({
  label,
  children,
  className,
}: {
  label: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-2.5 rounded-xl border border-ink/10 bg-paper-raised p-[1.375rem]',
        className,
      )}
    >
      <p className="annot text-ink-soft">{label}</p>
      <div className="leading-[1.6]">{children}</div>
    </div>
  )
}

/**
 * Numbered steps in a hero note ("what happens" on the demo page, "how it
 * works" on hackathons), with the boards' black 01/02/03 tiles.
 */
export function HeroSteps({ label, steps }: { label: ReactNode; steps: ReactNode[] }) {
  return (
    <HeroNote label={label} className="border-rule">
      <ol className="flex flex-col gap-3">
        {steps.map((step, i) => (
          <li key={i} className="flex items-start gap-3">
            <span
              aria-hidden
              className="inline-flex size-[1.875rem] shrink-0 items-center justify-center rounded-[0.5625rem] bg-black font-mono text-xs font-bold text-yellow tabular-nums dark:bg-paper-sunken"
            >
              {String(i + 1).padStart(2, '0')}
            </span>
            <span className="pt-0.5">{step}</span>
          </li>
        ))}
      </ol>
    </HeroNote>
  )
}

/**
 * The closing yellow band (Services, Stories boards): a heading and up to
 * two actions — an ink pill and a light one, never a second yellow action.
 * Before the site's full footer (which keeps its own top margin) pass
 * `className="pb-0"`.
 */
export function YellowBand({
  id,
  title,
  lede,
  children,
  className,
}: {
  id: string
  title: ReactNode
  lede?: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <section aria-labelledby={id} className={cn('pb-24', className)}>
      <div className="container-page">
        <div className="flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-yellow p-[clamp(1.5rem,3vw,2.25rem)] text-black">
          <div className="flex max-w-[40rem] min-w-0 flex-[1_1_22rem] flex-col gap-2">
            <h2 id={id} className="text-title leading-[1.15]">
              {title}
            </h2>
            {lede && <p className="leading-[1.6]">{lede}</p>}
          </div>
          {children && <div className="flex flex-wrap gap-2.5">{children}</div>}
        </div>
      </div>
    </section>
  )
}

/** The ink pill on the yellow band (black in both themes). */
export const BAND_PRIMARY =
  'on-black bg-paper text-ink hover:bg-paper-sunken focus-visible:outline-black'

/** The light pill on the yellow band. */
export const BAND_SECONDARY =
  'bg-paper-raised text-ink hover:bg-paper-sunken focus-visible:outline-black dark:bg-ink dark:text-paper dark:hover:bg-ink-raised'
