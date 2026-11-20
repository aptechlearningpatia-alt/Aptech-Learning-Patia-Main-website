import type { Metadata } from 'next'
import Link from 'next/link'
import { createTranslator } from 'next-intl'

import { fontVariables } from './(frontend)/fonts'
import './(frontend)/globals.css'
import { BrandMark } from '@/components/blueprint/brand-mark'
import { DeadEnd } from '@/components/site/dead-end'
import { StoredTheme } from '@/components/site/stored-theme'
import { Button } from '@/components/ui/button'
import { defaultLocale } from '@/i18n/config'
import { catalogs } from '@/i18n/messages'

// Unmatched URLs. The app has two root layouts (site and admin), so this page
// brings its own <html>, styles, theme and translations instead of using a layout.
const messages = catalogs[defaultLocale]
const t = createTranslator({ locale: defaultLocale, messages, namespace: 'notFound' })

export const metadata: Metadata = {
  title: createTranslator({ locale: defaultLocale, messages, namespace: 'meta' })('notFound'),
}

export default function GlobalNotFound() {
  return (
    <html lang="en-IN" className={fontVariables} suppressHydrationWarning>
      <head>
        <StoredTheme />
      </head>
      <body className="flex min-h-dvh flex-col">
        <header className="on-black border-b border-rule">
          <div className="container-page flex h-16 items-center lg:h-[4.75rem]">
            <Link href="/" aria-label={t('home')} className="rounded-full">
              <BrandMark />
            </Link>
          </div>
        </header>
        <main className="flex-1">
          <DeadEnd
            label={t('label')}
            title={t('title')}
            body={t('bodyShort')}
            actions={
              <>
                <Button asChild size="lg">
                  <Link href="/programmes">{t('allProgrammes')}</Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link href="/">{t('home')}</Link>
                </Button>
              </>
            }
          />
        </main>
      </body>
    </html>
  )
}
