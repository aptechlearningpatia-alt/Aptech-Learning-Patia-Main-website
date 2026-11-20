import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

/**
 * The head of a programme-page section, as on the board: a small label (often
 * numbered, "01 / choose your starting point"), the heading, and a sentence
 * beside it (`aside`) or under it (`lede`). "Build your plan." uses it too, so
 * all the numbered heads match.
 */
export function ProgrammeHead({
  id,
  label,
  title,
  aside,
  lede,
  labelClassName,
}: {
  /** Id of the h2, for the section's aria-labelledby. */
  id: string
  label: string
  title: ReactNode
  aside?: ReactNode
  lede?: ReactNode
  /** Classes for the label; default quiet ink (pass `text-tone-deep` inside a black band). */
  labelClassName?: string
}) {
  return (
    <div className="reveal flex flex-wrap items-end justify-between gap-5">
      <div className="flex min-w-0 flex-[1_1_35rem] flex-col gap-3.5">
        <p className={cn('annot', labelClassName ?? 'text-ink-soft')}>{label}</p>
        <h2 id={id} className="text-h2">
          {title}
        </h2>
        {lede && (
          <p className="max-w-[51.25rem] text-[1.0625rem] leading-[1.6] text-ink-soft">{lede}</p>
        )}
      </div>
      {aside && (
        <p className="flex-[1_1_21.25rem] text-[1.0625rem] leading-[1.6] text-ink-soft">{aside}</p>
      )}
    </div>
  )
}
