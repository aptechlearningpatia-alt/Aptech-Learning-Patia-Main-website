import config from '@payload-config'
import { LogOut } from 'lucide-react'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'
import type { ReactNode } from 'react'

import { logoutAction } from '@/app/(frontend)/actions/auth'
import { BrandMark } from '@/components/blueprint/brand-mark'
import { MobileMenu } from '@/components/site/main-nav'
import { cn } from '@/lib/utils'
import { getCurrentUser } from '@/modules/accounts/current-user'
import { getSiteSettings } from '@/modules/catalog/queries'

import { CommunityLink } from './community-link'
import { NAV_ITEM_CLASS } from './learner-links'
import { LearnerNav } from './learner-nav'

const SKIP =
  'sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-yellow focus:px-4 focus:py-2 focus:font-semibold focus:text-black'

/** The brand, home link (board: 30px mark, 21px name). */
function Brand({ name, className }: { name: string; className?: string }) {
  return (
    <Link
      href="/"
      className={cn(
        'flex shrink-0 items-center gap-2.5 font-display text-[1.3125rem] leading-none font-bold tracking-[-0.02em]',
        className,
      )}
    >
      <BrandMark className="size-[1.875rem]" />
      {name}
    </Link>
  )
}

/** Signs out and goes home. */
function SignOut({ label }: { label: string }) {
  return (
    <form action={logoutAction}>
      <button type="submit" className={cn(NAV_ITEM_CLASS, 'cursor-pointer')}>
        <LogOut aria-hidden className="size-[1.125rem] shrink-0" strokeWidth={2} />
        {label}
      </button>
    </form>
  )
}

/**
 * The learner frame (M27, D83; the Dashboard board's sidebar): from 1024px a
 * black sidebar with the brand, the learner nav, Sign out and the WhatsApp
 * community card; below it a slim black top bar with the brand and a menu
 * holding the same. The site's own header, footer and floating buttons are
 * switched off on these pages (ownChromeRoutes, LEARNER_PAGES), so the shell
 * renders the page's `<main>`. Reads what it needs itself; any learner page can
 * use it (M28: students' profile).
 */
export async function LearnerShell({ children }: { children: ReactNode }) {
  const user = await getCurrentUser()
  // Visitors: the page sends them to log in; render nothing of the frame meanwhile.
  if (!user)
    return (
      <main id="main" className="flex-1">
        {children}
      </main>
    )
  const payload = await getPayload({ config })
  const [settings, { totalDocs }, t, tn] = await Promise.all([
    getSiteSettings(),
    // Section links only for learners with a board (a confirmed or completed enrolment) — their own count.
    payload.count({
      collection: 'enrollments',
      where: { student: { equals: user.id }, status: { in: ['confirmed', 'completed'] } },
      user,
      overrideAccess: false,
    }),
    getTranslations('learner'),
    getTranslations('nav'),
  ])
  const sections = totalDocs > 0
  const instituteName = settings.instituteName
  const communityUrl = settings.whatsappCommunityUrl ?? null

  return (
    <div data-learner-shell className="flex-1 lg:flex lg:min-h-dvh">
      <a href="#learner-content" className={SKIP}>
        {tn('skip')}
      </a>
      {/* Below 1024px: a slim black bar with the brand and the menu. */}
      <div className="on-black sticky top-0 z-40 flex h-16 items-center justify-between gap-4 border-b border-rule bg-paper/95 px-5 backdrop-blur-md lg:hidden">
        <Brand name={instituteName} />
        <MobileMenu label={tn('menu')}>
          <div className="flex flex-col gap-1.5 px-5 py-4">
            <LearnerNav sections={sections} />
            <SignOut label={t('signOut')} />
            {communityUrl && (
              <CommunityLink
                variant="card"
                url={communityUrl}
                instituteName={instituteName}
                className="mt-3"
              />
            )}
          </div>
        </MobileMenu>
      </div>
      {/* From 1024px: the board's sidebar, black down the whole page; its contents stay in view. */}
      <div className="on-black hidden w-60 shrink-0 bg-paper lg:block lg:border-r lg:border-transparent lg:dark:border-rule">
        <div className="sticky top-0 flex h-dvh flex-col gap-1.5 overflow-y-auto px-4 py-6">
          <Brand name={instituteName} className="px-2.5 pb-[1.375rem]" />
          <LearnerNav sections={sections} />
          <SignOut label={t('signOut')} />
          {communityUrl && (
            <div className="mt-auto pt-4">
              <CommunityLink variant="card" url={communityUrl} instituteName={instituteName} />
            </div>
          )}
        </div>
      </div>
      <main
        id="learner-content"
        className="mx-auto flex w-full max-w-[75rem] min-w-0 flex-1 flex-col gap-5 p-[clamp(1.25rem,3vw,2.5rem)]"
      >
        {children}
      </main>
    </div>
  )
}
