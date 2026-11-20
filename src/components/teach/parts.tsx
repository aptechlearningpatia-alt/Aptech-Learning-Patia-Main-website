import type { ReactNode } from 'react'

import type { Format } from '@/i18n/format'
import { weekdayOf } from '@/lib/time'
import { cn } from '@/lib/utils'
import type { SubjectTone } from '@/modules/catalog/tones'

/**
 * The teaching area in the new design, derived from the Dashboard board:
 * a breadcrumb, a black band with the page's h1, then raised cards. These
 * are its shared pieces (the area keeps the site header and footer).
 */

/** The page column: breadcrumb, band and cards, with the dashboard's 20px rhythm. */
export const TEACH_PAGE = 'container-page flex flex-col gap-5 pt-8 pb-24'

/** The board's card: raised panel, 24px padding and radius. */
export const TEACH_CARD =
  'flex min-w-0 flex-col gap-4 rounded-xl border border-rule bg-paper-raised p-6'

/** A card's heading (the board's h2 in a card). */
export const TEACH_CARD_TITLE = 'text-[1.5rem] leading-[1.15] tracking-[-0.02em]'

/** Column headings of a table inside a card. */
export const TABLE_HEAD = 'annot text-xs text-ink-soft'

/** A list row inside a card: the board's sunken row. */
export const ROW = 'rounded-lg bg-paper p-4 dark:bg-paper-sunken'

/**
 * The page's black band (the dashboard's programme band): a small label, the
 * h1, a line of facts and the page's actions, with a glow in the programme's
 * colour (yellow when there is none).
 */
export function TeachBand({
  id,
  label,
  title,
  facts,
  tone,
  children,
}: {
  /** Id of the h1, which names the band. */
  id: string
  /** A mono label (string), or chips and the like (laid out in a row). */
  label?: ReactNode
  title: ReactNode
  facts?: ReactNode
  tone?: SubjectTone | null
  /** Actions or chips on the right. */
  children?: ReactNode
}) {
  return (
    <section
      aria-labelledby={id}
      data-tone={tone ?? undefined}
      className={cn(
        'on-black flex flex-wrap items-center gap-6 rounded-2xl border border-transparent bg-paper p-[clamp(1.375rem,3vw,2rem)] text-ink motion-safe:animate-rise dark:border-rule',
        tone
          ? 'bg-[radial-gradient(50%_80%_at_100%_0%,color-mix(in_srgb,var(--tone)_32%,transparent),transparent_70%)]'
          : 'bg-[radial-gradient(50%_80%_at_100%_0%,color-mix(in_srgb,var(--yellow)_18%,transparent),transparent_70%)]',
      )}
    >
      <div className="flex min-w-0 flex-[1_1_22.5rem] flex-col gap-3">
        {typeof label === 'string' ? (
          <p className={cn('annot text-xs', tone ? 'text-tone-deep' : 'text-yellow')}>{label}</p>
        ) : (
          label && <div className="flex flex-wrap items-center gap-2.5">{label}</div>
        )}
        <h1 id={id} className="text-h2 leading-[1.15] break-words">
          {title}
        </h1>
        {facts && <div className="text-[0.9375rem] leading-[1.5] text-ink/80">{facts}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
    </section>
  )
}

/** A card named by its h2 (`id`), with an optional line or link beside the heading. */
export function TeachCard({
  id,
  title,
  aside,
  className,
  children,
}: {
  id: string
  title: ReactNode
  aside?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className={cn(TEACH_CARD, className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={id} className={TEACH_CARD_TITLE}>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** A class date as the board's black tile: weekday in yellow mono, day number in display type. */
export function DateTile({ day, format }: { day: string; format: Format }) {
  return (
    <span
      aria-hidden
      className="on-black flex w-[3.25rem] shrink-0 flex-col items-center rounded-[0.75rem] bg-paper py-1.5 text-ink"
    >
      <span className="font-mono text-xs text-yellow uppercase">
        {format.weekdayName(weekdayOf(day))}
      </span>
      <span className="font-display text-xl leading-tight font-bold tabular-nums">
        {format.date(day, 'day')}
      </span>
    </span>
  )
}

/** "Nothing here yet" inside the teaching area. */
export function TeachEmpty({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5 rounded-2xl border-[1.5px] border-dashed border-rule-strong bg-paper-raised p-8">
      <p className="font-display text-[1.5rem] leading-[1.15] font-bold tracking-[-0.02em]">
        {title}
      </p>
      {children && <div className="max-w-[40rem] leading-[1.6] text-ink-soft">{children}</div>}
    </div>
  )
}
