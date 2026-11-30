import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'

import { RichText } from '@/components/content/rich-text'
import { CARD, PageHero, PANEL, PLAIN_WRAP } from '@/components/site/page-hero'
import { Button } from '@/components/ui/button'
import { createFormat } from '@/i18n/format'
import { todayIn } from '@/lib/time'
import { cn } from '@/lib/utils'
import { getSiteSettings, listProgrammes } from '@/modules/catalog/queries'
import { redirectFor } from '@/modules/content/page-content'
import { getPageBySlug } from '@/modules/content/queries'
import { notFoundMetadata } from '@/i18n/metadata'

const SLUG = /^[a-z0-9-]{1,80}$/

/**
 * An address of the previous website (Site settings → Old addresses, e.g.
 * /about-us.php) moves permanently to its new page; anything else carries on.
 */
async function followOldAddress(segment: string): Promise<void> {
  const [settings, programmes] = await Promise.all([getSiteSettings(), listProgrammes()])
  const to = redirectFor(
    `/${decodeURIComponent(segment)}`,
    settings.redirects ?? [],
    (id) => programmes.find((p) => p.id === id)?.href ?? null,
  )
  if (to) permanentRedirect(to)
}

export async function generateMetadata({ params }: PageProps<'/[page]'>): Promise<Metadata> {
  const { page: slug } = await params
  await followOldAddress(slug)
  const page = SLUG.test(slug) ? await getPageBySlug(slug) : null
  if (!page) return notFoundMetadata()
  return {
    title: page.seo?.metaTitle || page.title,
    description: page.seo?.metaDescription || page.summary || undefined,
    alternates: { canonical: `/${page.slug}` },
  }
}

/** Staff-managed pages at /<slug> (privacy, terms, refund policy…) in the new design: hero, text panel and a way to ask. */
export default async function ContentPage({ params }: PageProps<'/[page]'>) {
  const { page: slug } = await params
  await followOldAddress(slug)
  const page = SLUG.test(slug) ? await getPageBySlug(slug) : null
  if (!page) notFound()
  const [locale, t] = await Promise.all([getLocale(), getTranslations('page')])
  const format = createFormat(locale)

  return (
    <div className={PLAIN_WRAP}>
      <PageHero
        id="page-title"
        crumbs={[{ label: t('home'), href: '/' }, { label: page.title }]}
        crumbsLabel={t('breadcrumb')}
        label={
          <time dateTime={page.updatedAt}>
            {t('updated', {
              date: format.date(todayIn('Asia/Kolkata', new Date(page.updatedAt))),
            })}
          </time>
        }
        title={page.title}
        lede={page.summary ? <p>{page.summary}</p> : undefined}
      />
      <div className="container-page grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <article aria-labelledby="page-title" className={PANEL}>
          <div className="max-w-[46rem]">
            <RichText data={page.body} />
          </div>
        </article>
        <aside aria-label={t('helpLabel')} className={cn(CARD, 'flex flex-col gap-3')}>
          <p className="font-display text-[1.375rem] leading-[1.15] font-bold tracking-[-0.02em]">
            {t('helpTitle')}
          </p>
          <p className="text-[0.9375rem] leading-[1.6] text-ink-soft">{t('helpBody')}</p>
          <Button asChild variant="outline" className="self-start">
            <Link href="/contact">{t('helpLink')}</Link>
          </Button>
        </aside>
      </div>
    </div>
  )
}
