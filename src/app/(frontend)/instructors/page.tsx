import { peoplePagesShown } from '@/modules/content/visibility'
import { notFoundMetadata } from '@/i18n/metadata'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'

import { InstructorCards } from '@/components/site/instructor-register'
import {
  BAND_PRIMARY,
  BAND_SECONDARY,
  EMPTY_CARD,
  PageHero,
  PLAIN_WRAP,
  YellowBand,
  heroMark,
} from '@/components/site/page-hero'
import { Button } from '@/components/ui/button'
import { intlLocales } from '@/i18n/config'
import { listInstructors } from '@/modules/catalog/queries'
import { contactLinks } from '@/components/site/contact-links'

export async function generateMetadata(): Promise<Metadata> {
  if (!(await peoplePagesShown())) return notFoundMetadata()
  const t = await getTranslations('instructorsPage')
  return { title: t('title'), description: t('lede') }
}

/** Everyone who teaches, as mentor cards (Stories board), and the way to an advisor. */
export default async function InstructorsPage() {
  if (!(await peoplePagesShown())) notFound()
  const [instructors, locale, t, tn] = await Promise.all([
    listInstructors(),
    getLocale(),
    getTranslations('instructorsPage'),
    getTranslations('nav'),
  ])
  return (
    <div className={PLAIN_WRAP}>
      <PageHero
        id="instructors-title"
        label={t('label')}
        title={t.rich('heading', { mark: heroMark })}
        lede={<p>{t('lede')}</p>}
      />
      <section aria-label={t('listLabel')} className="pb-24">
        <div className="container-page">
          {instructors.length === 0 ? (
            <div className={EMPTY_CARD}>
              <p className="leading-[1.6] text-ink-soft">{t('empty')}</p>
            </div>
          ) : (
            <InstructorCards instructors={instructors} intl={intlLocales[locale]} />
          )}
        </div>
      </section>
      <YellowBand className="pb-0" id="instructors-cta-title" title={t('cta.title')}>
        <Button asChild size="lg" className={BAND_PRIMARY}>
          <Link href={contactLinks.advisor()}>{tn('advisor')}</Link>
        </Button>
        <Button asChild size="lg" className={BAND_SECONDARY}>
          <Link href="/programmes">{t('cta.programmes')}</Link>
        </Button>
      </YellowBand>
    </div>
  )
}
