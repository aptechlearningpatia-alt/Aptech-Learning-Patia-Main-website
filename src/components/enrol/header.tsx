import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { BrandMark } from '@/components/blueprint/brand-mark'
import { contactLinks } from '@/components/site/contact-links'
import { ThemeToggle } from '@/components/site/theme-toggle'
import { getSiteSettings } from '@/modules/catalog/queries'

/**
 * The enrolment pages' own slim header ("Enrol & pay" board; it replaces the
 * site header there, ownChromeRoutes): a black band with the brand (home),
 * "/ enrolment", "Questions? Talk to an advisor" (the career-call form) and
 * the theme switch — no navigation, so nothing pulls the learner away
 * mid-payment. Phones drop "/ enrolment" and "Questions?", as the board does.
 */
export async function EnrolHeader() {
  const [settings, t, tn] = await Promise.all([
    getSiteSettings(),
    getTranslations('enrol.header'),
    getTranslations('nav'),
  ])
  return (
    <header className="on-black bg-paper text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-yellow focus:px-4 focus:py-2 focus:font-semibold focus:text-black"
      >
        {tn('skip')}
      </a>
      <div className="container-page flex min-h-18 flex-wrap items-center gap-x-5 gap-y-3 py-3">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 font-display text-[1.3125rem] leading-none font-bold tracking-[-0.02em]"
        >
          <BrandMark className="size-[1.875rem]" />
          {settings.instituteName}
        </Link>
        <span className="annot text-ink-soft max-sm:hidden">{t('crumb')}</span>
        <span className="ml-auto flex items-center gap-3">
          <Link
            href={contactLinks.advisor()}
            className="text-sm font-semibold underline underline-offset-2"
          >
            <span className="max-sm:hidden">{t('questions')} </span>
            {tn('advisor')}
          </Link>
          <ThemeToggle toDark={tn('toDark')} toLight={tn('toLight')} />
        </span>
      </div>
    </header>
  )
}

/**
 * The frame of every enrolment page: its own header, then the page's
 * `<main id="main">` (the site's frame is switched off there, so the page
 * brings its landmark after its banner). No footer and no floating buttons,
 * as the board shows.
 */
export function EnrolFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <EnrolHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
    </>
  )
}
