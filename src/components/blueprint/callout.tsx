import { cn } from '@/lib/utils'

/** A numbered step marker. Only for content that really is a sequence. */
export function Callout({
  n,
  className,
  tone = 'plain',
}: {
  n: number
  className?: string
  /** 'accent' marks the stop that matters most (e.g. a path's goal). */
  tone?: 'plain' | 'accent'
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-full border font-display text-lg font-bold tabular-nums',
        tone === 'accent' ? 'border-transparent bg-tone text-tone-ink' : 'border-rule-strong',
        className,
      )}
    >
      {n}
    </span>
  )
}
