import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export type TitleBlockRow = { label: string; value: ReactNode; wide?: boolean }

/**
 * A list of key facts: each a small label over its value, separated by thin
 * rules, two to a row (or full width). Used for course, batch and enrollment facts.
 */
export function TitleBlock({
  rows,
  className,
  label,
}: {
  rows: TitleBlockRow[]
  className?: string
  /** Accessible name for the list. */
  label: string
}) {
  return (
    <dl aria-label={label} className={cn('grid grid-cols-2 gap-x-6', className)}>
      {rows.map((row) => (
        <div
          key={row.label}
          className={cn('min-w-0 border-t border-rule py-3', row.wide && 'col-span-2')}
        >
          <dt className="annot text-ink-soft">{row.label}</dt>
          <dd className="mt-0.5 font-semibold">{row.value}</dd>
        </div>
      ))}
    </dl>
  )
}
