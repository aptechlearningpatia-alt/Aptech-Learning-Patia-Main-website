import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'

import { HomeFaq } from '@/components/home/faq'
import { HomeHeroCourses } from '@/components/home/hero-courses'
import { HowItWorks, ServiceOffers } from '@/components/home/offers'
import { createFormat } from '@/i18n/format'
import { env } from '@/lib/env'
import { homeProgrammes, levelSpans } from '@/modules/catalog/programmes'
import { getSiteSettings, listBatchTimings, listProgrammes } from '@/modules/catalog/queries'
import { getPageContent } from '@/modules/content/queries'

export async function generateMetadata(): Promise<Metadata> {
  const [settings, t] = await Promise.all([getSiteSettings(), getTranslations('home')])
  const title = t('metaTitle', { name: settings.instituteName })
  const description = settings.tagline?.trim() || t('metaDescription')
  return {
    title: { absolute: title },
    description,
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

/**
 * The home page in one direction (D134): the courses staff chose (D130) on
 * the first screen, the three career services, how it works as a path, then
 * common questions. Reserving a seat (header, phone bar, course cards) and
 * asking for a call back (help menu) are a click away on every page, so a
 * visitor's details are ours within a few clicks. All from live data; no
 * prices (D135).
 */
export default async function HomePage() {
  const [settings, programmes, timings, locale, content] = await Promise.all([
    getSiteSettings(),
    listProgrammes(),
    listBatchTimings(),
    getLocale(),
    getPageContent(),
  ])
  const home = content.home
  const format = createFormat(locale)
  const spans = levelSpans(programmes)

  const organization = {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    name: settings.instituteName,
    url: env.NEXT_PUBLIC_SERVER_URL,
    description: settings.tagline ?? undefined,
    email: settings.contactEmail ?? undefined,
    telephone: settings.contactPhone ?? undefined,
    sameAs: settings.socialLinks?.map((link) => link.url),
  }

  return (
    <>
      <script
        type="application/ld+json"
        // JSON.stringify output with "<" escaped cannot break out of the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organization).replace(/</g, '\\u003c') }}
      />
      <HomeHeroCourses
        programmes={homeProgrammes(programmes, settings.homeProgrammes)}
        subjects={programmes}
        total={programmes.length}
        content={home?.hero}
      />
      <ServiceOffers content={home?.services} />
      <HowItWorks content={home?.how} />
      <HomeFaq spans={spans} timings={timings} format={format} content={home?.faq} />
    </>
  )
}
