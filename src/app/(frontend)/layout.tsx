import type { Metadata, Viewport } from 'next'
import { cookies } from 'next/headers'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getTranslations } from 'next-intl/server'
import React from 'react'

import { AuthDialog } from '@/components/site/auth-dialog'
import { FloatingActions } from '@/components/site/floating-actions'
import { PageTransition } from '@/components/site/page-transition'
import { SeatClaim } from '@/components/site/seat-claim'
import { ownChromeRoutes } from '@/components/site/own-chrome'
import { SiteChrome, SiteChromeGate, SiteMain } from '@/components/site/site-chrome'
import { SiteContactProvider } from '@/components/site/site-contact'
import { SiteFooter } from '@/components/site/site-footer'
import { SiteHeader } from '@/components/site/site-header'
import { env } from '@/lib/env'
import { parseTheme, THEME_COOKIE } from '@/lib/theme'
import { getCurrentUser } from '@/modules/accounts/current-user'
import { googleEnabled } from '@/modules/accounts/google'
import { listPolicies } from '@/modules/content/queries'
import { getSiteSettings, listBatchTimings, listProgrammes } from '@/modules/catalog/queries'

import { HEX } from '@/components/blueprint/palette'

import { fontVariables } from './fonts'
import './globals.css'

// Render on every request so staff edits appear immediately. Caching with
// on-publish revalidation is added in M7.
export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const [settings, t] = await Promise.all([getSiteSettings(), getTranslations('meta')])
  const description = settings.tagline ?? t('defaultDescription')
  return {
    metadataBase: new URL(env.NEXT_PUBLIC_SERVER_URL),
    title: { default: settings.instituteName, template: `%s | ${settings.instituteName}` },
    description,
    applicationName: settings.instituteName,
    openGraph: { type: 'website', siteName: settings.instituteName, locale: 'en_IN', description },
    twitter: { card: 'summary_large_image' },
  }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // The header is a black band in both themes; the browser's own bar matches it.
  themeColor: HEX.black,
}

/**
 * Public site shell, the same on every public page (M37): the black header,
 * the page, one footer and the floating "Talk to Advisor", plus the seat,
 * call-back and sign-in dialogs. Only the account pages, the enrolment steps
 * and the learner area bring their own frame (ownChromeRoutes). The visitor's
 * theme choice (a cookie) is rendered on <html>, so the first paint is already
 * in that theme; without a choice the CSS follows the system.
 */
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [settings, locale, user, cookieStore, programmes, timings, policies] = await Promise.all([
    getSiteSettings(),
    getLocale(),
    getCurrentUser(),
    cookies(),
    listProgrammes(),
    listBatchTimings(),
    listPolicies(),
  ])
  const published = new Set(policies.map((page) => page.slug))
  const theme = parseTheme(cookieStore.get(THEME_COOKIE)?.value)
  const ownChrome = ownChromeRoutes({
    student: user?.role === 'student',
  })
  return (
    <html
      lang={locale === 'en' ? 'en-IN' : locale}
      data-theme={theme}
      data-scroll-behavior="smooth"
      className={fontVariables}
    >
      <body className="flex min-h-dvh flex-col">
        <NextIntlClientProvider>
          <SiteContactProvider
            whatsappNumber={settings.whatsappNumber || null}
            communityUrl={settings.whatsappCommunityUrl || null}
            programmes={programmes.map((p) => ({
              id: p.id,
              title: p.title,
              shortName: p.shortName,
              href: p.href,
            }))}
          >
            <PageTransition />
            <SiteChrome routes={ownChrome}>
              <SiteChromeGate part="header">
                <SiteHeader instituteName={settings.instituteName} user={user} />
              </SiteChromeGate>
              <SiteMain>{children}</SiteMain>
              <SiteChromeGate part="footer">
                <SiteFooter settings={settings} />
              </SiteChromeGate>
              <SiteChromeGate part="floating">
                <FloatingActions programmes={programmes} timings={timings} />
              </SiteChromeGate>
              <SeatClaim
                courses={programmes.map((p) => ({
                  id: p.id,
                  title: p.title,
                  tagline: p.tagline,
                  href: p.href,
                  tone: p.tone,
                  art: p.art,
                }))}
                batchTypes={[...new Set(timings.map((row) => row.batchType))]}
                // No prices on the public site (D135).
                offerWas={null}
                show={!user || user.role === 'student'}
              />
              <AuthDialog
                signedIn={!!user}
                googleOn={googleEnabled()}
                programmes={programmes.map(({ id, title }) => ({ id, title }))}
                policies={{ terms: published.has('terms'), privacy: published.has('privacy') }}
              />
            </SiteChrome>
          </SiteContactProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
