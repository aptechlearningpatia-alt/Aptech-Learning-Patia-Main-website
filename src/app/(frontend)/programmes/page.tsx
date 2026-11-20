import type { Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import {
  BAND_PRIMARY,
  BAND_SECONDARY,
  EMPTY_CARD,
  PageHero,
  PLAIN_WRAP,
  YellowBand,
  heroMark,
} from '@/components/site/page-hero'
import { ProgrammeTile } from '@/components/site/programme-tile'
import { Button } from '@/components/ui/button'
import { FINDER_PATH, LEVELS } from '@/modules/catalog/programmes'
import { listProgrammes } from '@/modules/catalog/queries'
import { contactLinks } from '@/components/site/contact-links'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('programmesIndex')
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    alternates: { canonical: '/programmes' },
  }
}

/**
 * Every programme on one page (M33, D88): the home board's programme cards
 * without fees, and the ways to choose — the programme finder or an
 * advisor. Counts and level wording follow the data.
 */
export default async function ProgrammesIndex() {
  const [programmes, t, tn] = await Promise.all([
    listProgrammes(),
    getTranslations('programmesIndex'),
    getTranslations('nav'),
  ])
  const levels = programmes.every((p) => LEVELS.every((level) => p.levels.includes(level)))
    ? 'all'
    : 'some'
  return (
    <div className={PLAIN_WRAP}>
      <PageHero
        id="programmes-title"
        crumbs={[{ label: t('crumbHome'), href: '/' }, { label: t('crumb') }]}
        crumbsLabel={t('crumbLabel')}
        label={t('label')}
        title={t.rich('title', { count: programmes.length, mark: heroMark })}
        lede={<p>{t('lede', { levels })}</p>}
      />

      <section aria-labelledby="programmes-list-title" className="pb-24">
        <h2 id="programmes-list-title" className="sr-only">
          {t('listTitle')}
        </h2>
        <div className="container-page">
          {programmes.length === 0 ? (
            <div className={EMPTY_CARD}>
              <p className="leading-[1.6] text-ink-soft">{t('empty')}</p>
            </div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {programmes.map((p) => (
                <li key={p.id} className="flex">
                  <ProgrammeTile programme={p} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <YellowBand
        className="pb-0"
        id="programmes-choose-title"
        title={t('choose.title')}
        lede={t('choose.lede')}
      >
        <Button asChild size="lg" className={BAND_PRIMARY}>
          <Link href={FINDER_PATH}>{t('choose.finder')}</Link>
        </Button>
        <Button asChild size="lg" className={BAND_SECONDARY}>
          <Link href={contactLinks.advisor()}>{tn('advisor')}</Link>
        </Button>
      </YellowBand>
    </div>
  )
}
