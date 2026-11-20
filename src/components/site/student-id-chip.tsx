import Link from 'next/link'
import { useTranslations } from 'next-intl'

import { cn, initials } from '@/lib/utils'

/**
 * The signed-in learner's name and student ID on a pill that opens their
 * profile: black on the Dashboard and Profile boards, light (`look="light"`) on
 * the Lesson board. Only for the learner themself, in
 * signed-in pages (D75). Screen readers get one sentence, "Your profile:
 * {name}, student ID {id}" (it contains every visible word); the drawn parts
 * are hidden from them.
 */
export function StudentIdChip({
  name,
  studentId,
  href = '/account',
  current = false,
  look = 'black',
  className,
}: {
  name: string
  studentId: string
  /** The profile page. */
  href?: string
  /** True on the profile page itself (aria-current="page"). */
  current?: boolean
  /** Black pill with the ID in yellow (default), or a light card pill with the ID in mono grey. */
  look?: 'black' | 'light'
  className?: string
}) {
  const t = useTranslations('studentId')
  return (
    <Link
      href={href}
      aria-current={current ? 'page' : undefined}
      className={cn(
        'relative inline-flex min-h-[2.875rem] max-w-full items-center gap-2.5 rounded-full border py-[0.1875rem] pr-4 pl-[0.1875rem] text-ink no-underline transition-colors duration-150',
        look === 'black'
          ? 'on-black border-black bg-paper hover:bg-paper-raised focus-visible:outline-black dark:border-rule dark:focus-visible:outline-yellow'
          : 'border-rule bg-paper-raised hover:border-ink',
        className,
      )}
    >
      <span className="sr-only">{t('chipName', { name, studentId })}</span>
      <span
        aria-hidden
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-full bg-paper-sunken font-display text-sm font-bold',
          look === 'black' && 'border-2 border-yellow',
        )}
      >
        {initials(name) || '?'}
      </span>
      <span aria-hidden className="flex min-w-0 flex-col leading-[1.2]">
        <span
          className={cn(
            'truncate',
            look === 'black'
              ? 'text-[0.8125rem] font-semibold text-ink/85'
              : 'text-sm font-bold text-ink',
          )}
        >
          {name}
        </span>
        <span
          translate="no"
          className={cn(
            'font-mono',
            look === 'black'
              ? 'text-sm font-medium tracking-[0.04em] text-yellow'
              : 'text-xs text-ink-soft',
          )}
        >
          {studentId}
        </span>
      </span>
    </Link>
  )
}
