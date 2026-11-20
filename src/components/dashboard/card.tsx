import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import type { ComponentProps, ReactNode } from 'react'

import { cn } from '@/lib/utils'

/**
 * The board's card (`.card`): raised panel, 24px padding and radius, 14px gap
 * and the board's normal line height (the site's body text runs looser). The
 * companion's card uses it too.
 */
export const CARD_CLASS =
  'flex min-w-0 flex-col gap-3.5 rounded-xl border border-rule bg-paper-raised p-6 leading-[1.25]'

/** The gap between a card's rows (the board's card gap: 14px). */
export const ROWS_CLASS = 'flex flex-col gap-3.5'

/** The board's card grid: as many 300px columns as fit (3 at 1440, 2 at tablet widths, 1 on phones). */
export const BOARD_GRID_CLASS =
  'grid grid-cols-[repeat(auto-fit,minmax(min(100%,18.75rem),1fr))] gap-5'

/** A dashboard card: a section named by its h2 (`<id>-title`). */
export function DashboardCard({
  id,
  title,
  className,
  children,
  ...rest
}: Omit<ComponentProps<'section'>, 'id' | 'title'> & { id: string; title: ReactNode }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn(CARD_CLASS, className)}
      {...rest}
    >
      <h2 id={`${id}-title`} className="text-h3">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** The links at the bottom of a card. */
export function CardFooter({ children }: { children: ReactNode }) {
  return <div className="mt-auto flex flex-wrap gap-x-5 gap-y-1 pt-1">{children}</div>
}

/** A card's "see more" link (board: 14px bold, underlined, arrow). */
export function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="group inline-flex items-center gap-1 text-sm font-bold underline-offset-4"
    >
      <span className="underline group-hover:decoration-2">{children}</span>
      <ArrowRight aria-hidden className="size-3.5 shrink-0" strokeWidth={2.5} />
    </Link>
  )
}
