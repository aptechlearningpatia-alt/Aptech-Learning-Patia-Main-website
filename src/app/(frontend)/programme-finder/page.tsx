import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import type { CSSProperties } from 'react'

import { FinderBrowse } from '@/components/finder/finder-browse'
import { FinderEmpty } from '@/components/finder/finder-empty'
import { FinderIntro } from '@/components/finder/finder-intro'
import { ProgrammeFinder } from '@/components/finder/programme-finder'
import { createFormat } from '@/i18n/format'
import { FINDER_PATH, isComplete, readFinderAnswers } from '@/modules/catalog/finder'
import { getFinderCatalog, getSiteSettings } from '@/modules/catalog/queries'

export async function generateMetadata({
  searchParams,
}: PageProps<'/programme-finder'>): Promise<Metadata> {
  const [settings, t, params] = await Promise.all([
    getSiteSettings(),
    getTranslations('meta'),
    searchParams,
  ])
  const title = t('finder')
  const description = t('finderDescription')
  // Any answer in the address (even one no longer offered) makes a page variant.
  const answered = ['who', 'goal', 'experience', 'schedule'].some((q) => params[q] !== undefined)
  return {
    title,
    description,
    alternates: { canonical: FINDER_PATH },
    // Answers in the address make endless variants of one page.
    ...(answered ? { robots: { index: false, follow: true } } : {}),
    // A page's openGraph replaces the layout's, so its fields are repeated here.
    openGraph: {
      type: 'website',
      siteName: settings.instituteName,
      locale: 'en_IN',
      title,
      description,
    },
  }
}

/** The boards wrap headings and text plainly (the site's default balances headings). */
const PLAIN_WRAP = 'block [&_:is(h1,h2,h3,p)]:text-wrap'

/**
 * The programme finder ("Programme finder" board, M23): four questions, one at
 * a time, then a suggested programme, level and batch from live data, and a
 * way to get the plan on WhatsApp from a person. Works without JavaScript: the
 * answers travel in the address (?who=&goal=&experience=&schedule=; `edit=1`
 * reopens the questions, `submitted=1` marks the no-JS form).
 */
export default async function ProgrammeFinderPage({
  searchParams,
}: PageProps<'/programme-finder'>) {
  const params = await searchParams
  const flag = (name: string) =>
    (Array.isArray(params[name]) ? params[name][0] : params[name]) === '1'
  const [catalog, t, locale] = await Promise.all([
    getFinderCatalog(),
    getTranslations('finder'),
    getLocale(),
  ])
  const answers = readFinderAnswers(params, catalog.programmes)
  const ready = catalog.programmes.length > 0
  return (
    <div className={PLAIN_WRAP}>
      <FinderIntro showFacts={ready} />
      <section
        id="finder"
        aria-label={t('stage')}
        className="stagger container-page scroll-mt-24 pb-24"
        style={{ '--i': 2 } as CSSProperties}
      >
        {ready ? (
          <ProgrammeFinder
            catalog={catalog}
            initialAnswers={answers}
            startAt={!flag('edit') && isComplete(answers) ? 'result' : 'quiz'}
            incomplete={flag('submitted') && !isComplete(answers)}
          />
        ) : (
          <FinderEmpty />
        )}
      </section>
      {ready && <FinderBrowse catalog={catalog} format={createFormat(locale)} />}
    </div>
  )
}
