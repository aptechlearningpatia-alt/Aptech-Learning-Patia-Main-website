import { Bell } from 'lucide-react'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { StudentIdChip } from '@/components/site/student-id-chip'
import { ThemeToggle } from '@/components/site/theme-toggle'
import { cn } from '@/lib/utils'
import { getCurrentUser } from '@/modules/accounts/current-user'
import { PROFILE_PATH } from '@/modules/accounts/profile-rules'

/**
 * The top of a learner page (Dashboard board): a breadcrumb or a mono
 * eyebrow, the page's h1, and the tools — theme switch, a bell that leads to
 * the announcements and the learner's name and student ID (to the profile).
 */
export async function LearnerHeader({
  eyebrow,
  title,
  crumbs,
  meta,
  bellHref = '/dashboard#announcements',
  chipCurrent = false,
  chipLook = 'black',
}: {
  eyebrow?: string
  title?: ReactNode
  /** A line of facts under the h1 (the lesson page: "Lesson 2 of 3 · 4 min video · Mentor …"). */
  meta?: ReactNode
  /** Breadcrumb; the last item is the page itself (no href); earlier items without href are plain text. */
  crumbs?: { label: string; href?: string }[]
  /** Where the bell leads (the Announcements card); null hides it when the page has none. */
  bellHref?: string | null
  /** True on the profile page itself (M28). */
  chipCurrent?: boolean
  /** The student ID pill's look: black (Dashboard, Profile boards) or light (Lesson board). */
  chipLook?: 'black' | 'light'
}) {
  const [user, t, tn] = await Promise.all([
    getCurrentUser(),
    getTranslations('learner'),
    getTranslations('nav'),
  ])
  return (
    <header
      className={cn(
        'flex flex-wrap justify-between gap-4',
        // With a facts line (lesson page) the tools sit level with the breadcrumb, as on the board.
        meta ? 'items-start gap-x-6' : 'items-center',
      )}
    >
      <div className={cn('flex min-w-0 flex-col gap-1', meta && 'flex-[1_1_32.5rem] gap-2')}>
        {crumbs && (
          <nav aria-label={t('breadcrumb')}>
            <ol className="flex flex-wrap items-center gap-1.5 text-sm text-ink-soft">
              {crumbs.map((c, i) => (
                <li key={i} className="flex items-center gap-1.5">
                  {c.href ? (
                    <Link
                      href={c.href}
                      className="font-semibold underline underline-offset-[0.1875rem] hover:text-ink"
                    >
                      {c.label}
                    </Link>
                  ) : i === crumbs.length - 1 ? (
                    <span aria-current="page">{c.label}</span>
                  ) : (
                    <span>{c.label}</span>
                  )}
                  {/* After the item, so a wrapped line ends with it (board). */}
                  {i < crumbs.length - 1 && <span aria-hidden>/</span>}
                </li>
              ))}
            </ol>
          </nav>
        )}
        {eyebrow && <p className="annot text-xs text-ink-soft">{eyebrow}</p>}
        {title && (
          <h1 className={cn('text-h2 leading-[1.1]', meta && 'text-title leading-[1.15]')}>
            {title}
          </h1>
        )}
        {meta}
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <ThemeToggle
          toDark={tn('toDark')}
          toLight={tn('toLight')}
          className="size-[2.875rem] rounded-md border-rule bg-paper-raised hover:border-ink hover:bg-paper-raised"
        />
        {bellHref && (
          <Link
            href={bellHref}
            className="inline-flex size-[2.875rem] shrink-0 items-center justify-center rounded-md border border-rule bg-paper-raised text-ink transition-colors duration-150 hover:border-ink"
          >
            <Bell aria-hidden className="size-[1.125rem]" />
            <span className="sr-only">{t('announcements')}</span>
          </Link>
        )}
        {user?.studentId && (
          <StudentIdChip
            name={user.name}
            studentId={user.studentId}
            href={PROFILE_PATH}
            current={chipCurrent}
            look={chipLook}
            className="max-w-[min(100%,20rem)]"
          />
        )}
      </div>
    </header>
  )
}
