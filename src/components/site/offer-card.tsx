import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

/** The Services board's three card looks: a black band, a white card and a yellow wash. */
export const CARD_LOOKS = {
  black: {
    card: 'on-black border-transparent dark:border-rule',
    icon: 'bg-yellow text-black',
    sub: 'text-ink/80',
    rule: 'border-ink/15',
  },
  white: {
    card: 'border-rule bg-paper-raised',
    icon: 'bg-black text-yellow',
    sub: 'text-ink-soft',
    rule: 'border-rule',
  },
  yellow: {
    card: 'border-yellow/45 bg-saffron-wash dark:border-yellow/25',
    icon: 'bg-black text-yellow',
    sub: 'text-ink-soft',
    rule: 'border-yellow/45 dark:border-yellow/25',
  },
} as const

export type CardLook = keyof typeof CARD_LOOKS

/** Looks in turn for a row of cards: black, white, yellow, black… */
export const lookAt = (i: number): CardLook => (['black', 'white', 'yellow'] as const)[i % 3]!

/** A 24px line drawing inside the card's icon tile. */
export function LineIcon({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-[1.375rem]"
    >
      <path d={d} />
    </svg>
  )
}

/**
 * A card in the Career services style: an icon tile and a small label on top,
 * the title, a line of text, then "You get → …" over a rule and an optional
 * action. Used for courses and services on the home page and the service pages.
 */
export function OfferCard({
  id,
  look,
  icon,
  label,
  title,
  body,
  getLabel,
  get,
  action,
}: {
  /** Id of the h3, which names the card. */
  id: string
  look: CardLook
  icon: ReactNode
  label?: ReactNode
  title: ReactNode
  body: ReactNode
  /** "You get" (with its arrow). */
  getLabel?: ReactNode
  get?: ReactNode
  action?: ReactNode
}) {
  const style = CARD_LOOKS[look]
  return (
    <article
      aria-labelledby={id}
      className={cn('lift flex w-full flex-col gap-3.5 rounded-[1.75rem] border p-7', style.card)}
    >
      <div className="flex items-center justify-between gap-4">
        <span
          aria-hidden
          className={cn(
            'flex size-12 shrink-0 items-center justify-center rounded-[0.875rem] font-mono text-sm font-bold',
            style.icon,
          )}
        >
          {icon}
        </span>
        {label && <p className={cn('annot text-right', style.sub)}>{label}</p>}
      </div>
      <h3 id={id} className="mt-2 text-[1.6875rem] leading-[1.15] tracking-[-0.02em]">
        {title}
      </h3>
      <p className={cn('leading-[1.6]', style.sub)}>{body}</p>
      {get && (
        <p className={cn('mt-auto border-t pt-3.5 text-sm', style.rule)}>
          <span className={cn('annot', style.sub)}>{getLabel}</span>{' '}
          <span className="font-semibold">{get}</span>
        </p>
      )}
      {action && <div className={cn('pt-1', !get && 'mt-auto')}>{action}</div>}
    </article>
  )
}
