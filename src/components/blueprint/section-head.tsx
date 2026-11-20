import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

/**
 * The head of a page section: the heading, optionally with a short label
 * above it (and a step number when the sections really are a sequence), and a
 * sentence beside it on wide screens (it wraps under a long heading) or a
 * link next to it.
 */
export function SectionHead({
  id,
  title,
  label,
  step,
  stepTone = 'ink',
  aside,
  action,
  className,
}: {
  /** Id of the heading, for the section's aria-labelledby. */
  id?: string
  title: ReactNode
  /** A few words above the heading. */
  label?: string
  /** Position in a sequence of sections, shown as a small numbered tile (or a short word, e.g. "or"). */
  step?: number | string
  /** The step tile's colours: black (default), or yellow inside a black band. */
  stepTone?: 'ink' | 'yellow'
  /** A sentence beside the heading. */
  aside?: ReactNode
  /** A link beside the heading (takes only the room it needs). */
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'reveal mb-10 flex flex-wrap items-end justify-between gap-x-10 gap-y-4',
        className,
      )}
    >
      <div className="min-w-0">
        {(step !== undefined || label) && (
          <p className="mb-4 flex items-center gap-2.5">
            {step !== undefined && (
              <span
                aria-hidden
                className={cn(
                  'inline-flex size-[1.875rem] items-center justify-center rounded-[0.5625rem] font-mono text-xs font-bold tabular-nums',
                  stepTone === 'yellow'
                    ? 'bg-yellow text-black'
                    : 'bg-black text-yellow dark:bg-paper-sunken',
                )}
              >
                {typeof step === 'number' ? String(step).padStart(2, '0') : step}
              </span>
            )}
            {label && <span className="annot text-ink-soft">{label}</span>}
          </p>
        )}
        <h2 id={id} className="text-h2">
          {title}
        </h2>
      </div>
      {aside && <div className="max-w-[28.75rem] flex-[1_1_21.25rem] text-ink-soft">{aside}</div>}
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
