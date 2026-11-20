import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

const chipVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.8125rem] leading-tight font-semibold',
  {
    variants: {
      tone: {
        /** A plain fact or state. */
        neutral: 'bg-paper-sunken text-ink',
        /** Something not started yet. */
        outline: 'border border-rule-strong text-ink',
        /** Something that no longer applies. */
        dashed: 'border border-dashed border-rule-strong text-ink-soft',
        /** Waiting on someone else, or coming up. */
        info: 'bg-sky-wash text-ink',
        /** In progress, or waiting on the learner. */
        notice: 'bg-saffron-wash text-saffron-deep',
        success: 'bg-success-wash text-ink',
        danger: 'bg-danger-wash text-danger',
        /** Done. */
        solid: 'bg-ink text-paper-raised',
        /** In the current programme's colour (inside a [data-tone]). */
        programme: 'bg-tone-wash text-tone-deep',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
)

/**
 * A small rounded label for a state or a fact (batch availability, review
 * status, phase). The words carry the meaning; the colour repeats it.
 */
export function Chip({
  tone,
  className,
  ...props
}: ComponentProps<'span'> & VariantProps<typeof chipVariants>) {
  return <span className={cn(chipVariants({ tone }), className)} {...props} />
}
