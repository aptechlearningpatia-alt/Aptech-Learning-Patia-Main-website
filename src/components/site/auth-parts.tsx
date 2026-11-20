import type { ComponentProps, ReactNode, Ref } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Form and state titles on the account pages (board: 34px). */
export const AUTH_TITLE = 'text-[2.125rem] leading-[1.1]'
/** A short paragraph under a title. */
export const AUTH_LEDE = 'text-base leading-relaxed text-ink-soft'
/**
 * The board's field look on the account pages: 14px semibold labels,
 * normal-weight selects, 50px fields with 14px corners on the raised surface;
 * an error line takes room only once it has a message.
 */
export const AUTH_FIELDS =
  '[&_label]:text-sm [&_label]:leading-[1.2] [&_label]:font-semibold [&_input]:h-[3.125rem] [&_input]:px-3.5 [&_select]:h-[3.125rem] [&_select]:px-3.5 [&_select]:font-normal [&_button[aria-pressed]]:h-[3.125rem] [&_[id$=-error]:empty]:hidden'
/** The board's full-width 54px pills. */
export const AUTH_BUTTON = 'h-[3.375rem] w-full font-bold'
/** An underlined text link on the account pages. */
export const AUTH_LINK = 'text-sm font-semibold underline underline-offset-[0.18em]'

/**
 * A finished or blocked state of an account page (the board's welcome card):
 * an icon tile, the page's h1, then text and actions. Pass `titleRef` when a
 * form swaps to this card, so focus can move to its title.
 */
export function AuthCard({
  icon,
  tone = 'accent',
  title,
  titleRef,
  className,
  children,
  ...props
}: Omit<ComponentProps<'div'>, 'title'> & {
  icon: ReactNode
  /** accent = done (yellow tile); notice = something didn't work (saffron tile). */
  tone?: 'accent' | 'notice'
  title: string
  titleRef?: Ref<HTMLHeadingElement>
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-[1.125rem] rounded-xl border border-rule bg-paper-raised p-7',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className={cn(
          'flex size-12 items-center justify-center rounded-md [&_svg]:size-[1.375rem]',
          tone === 'accent' ? 'bg-yellow text-black' : 'bg-saffron-wash text-saffron-deep',
        )}
      >
        {icon}
      </span>
      <h1 ref={titleRef} tabIndex={titleRef ? -1 : undefined} className="text-[2rem] leading-[1.1]">
        {title}
      </h1>
      {children}
    </div>
  )
}

/** "or" between the email form and Google, with a hairline on each side. */
export function OrDivider({ label }: { label: string }) {
  return (
    <p className="annot flex items-center gap-3 text-ink-soft before:h-px before:flex-1 before:bg-rule after:h-px after:flex-1 after:bg-rule">
      {label}
    </p>
  )
}

/** "Continue with Google": a full-page visit to the route that starts Google sign-in, so a plain link (not next/link). */
export function GoogleLink({ href, label }: { href: string; label: string }) {
  return (
    <Button asChild variant="outline" size="lg" className={AUTH_BUTTON}>
      <a href={href}>{label}</a>
    </Button>
  )
}
