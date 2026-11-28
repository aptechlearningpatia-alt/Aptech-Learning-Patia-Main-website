import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { OfferProvider } from '@/components/site/offer-context'
import { ProgrammeCertificate } from '@/components/programme/certificate'
import { Curriculum } from '@/components/programme/curriculum'
import { ProgrammeFaq } from '@/components/programme/faq'
import { LevelPicker } from '@/components/programme/levels'
import { ProgrammeProvider } from '@/components/programme/programme-state'
import { ReserveBand } from '@/components/programme/reserve-band'
import { ProgrammeShowcase } from '@/components/programme/showcase'
import { TrackView } from '@/components/site/track-view'
import { notFoundMetadata } from '@/i18n/metadata'
import { env } from '@/lib/env'
import { imageRef } from '@/lib/media'
import { resolvePlan } from '@/modules/catalog/plan'
import {
  BATCH_TYPES,
  isCoursePhase,
  isProgramme,
  levelRoute,
  parsePlanParams,
  phaseLevels,
  planHref,
  programmeHref,
} from '@/modules/catalog/programmes'
import {
  getCourseBySlug,
  getProgrammeDetail,
  getProgrammePlan,
  getSiteSettings,
} from '@/modules/catalog/queries'
import { jsonLdScript, programmeJsonLd } from '@/modules/catalog/structured-data'

type Props = PageProps<'/programmes/[slug]'>

/**
 * The programme's own title, description, address and social card (D69). The
 * address is always the bare page: a plan picked in the URL isn't a new page.
 * Without a poster, the generated card (opengraph-image.tsx, no fee) is used.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const course = await getCourseBySlug(slug)
  if (!course || !isProgramme(course)) return notFoundMetadata()
  const poster = typeof course.poster === 'object' ? course.poster : null
  const title = course.seo?.metaTitle || course.fullName || course.title
  const description = course.seo?.metaDescription || course.overview
  const path = programmeHref(course.slug!)
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      title,
      description,
      url: path,
      ...(poster?.url ? { images: [{ url: poster.url, alt: poster.alt }] } : {}),
    },
  }
}

/**
 * A programme's page ("Programme" board; D68, D69; trimmed in M37) in the
 * site's own header and footer: the hero, the levels with the curriculum they
 * rearrange, a sample certificate (D119), FAQs and a closing "Reserve a seat"
 * band — no fees and no online enrolment (D135). All from live data; what
 * differs between programmes comes from the record.
 */
export default async function ProgrammePage({ params, searchParams }: Props) {
  const { slug } = await params
  const course = await getCourseBySlug(slug)
  if (!course || !isProgramme(course)) notFound()
  const [programme, plan, settings, tl, tseo, query] = await Promise.all([
    getProgrammeDetail(slug),
    getProgrammePlan(course), // live seats
    getSiteSettings(),
    getTranslations('labels'),
    getTranslations('programme.seo'),
    searchParams,
  ])
  if (!programme) notFound()

  // The plan on show and the page's level: from the address (?level=&type=&batch=), else the defaults.
  const selection = resolvePlan(plan, parsePlanParams(query))
  // Batch types that have a listed batch (names only: no fee reaches the hero or the assistant).
  const batchTypes = BATCH_TYPES.filter((type) => plan.batches.some((b) => b.type === type))
  const hasLevels = programme.levels.length > 0
  const poster = imageRef(course.poster)
  const jsonLd = programmeJsonLd({
    siteUrl: env.NEXT_PUBLIC_SERVER_URL,
    instituteName: settings.instituteName,
    course,
    imageUrl: poster ? `${env.NEXT_PUBLIC_SERVER_URL}${poster.url}` : null,
    plan,
    levelLabel: (level) => tl(`level.${level}`),
    instanceName: (batch) =>
      tseo('instance', {
        programme: course.title,
        level: tl(`level.${batch.level}`),
        type: tl(`batchType.${batch.type}`),
      }),
  })

  return (
    // No prices on the public site (D135): the offer is never shown.
    <OfferProvider offer={null}>
      <ProgrammeProvider initialLevel={selection.level}>
        <ProgrammeShowcase programme={programme} batchTypes={batchTypes} offerPrice={null} />
        {hasLevels && (
          <>
            <LevelPicker
              // Without JavaScript the form adds ?level= to this address.
              action={planHref(programme.slug, {}, 'levels')}
              tone={programme.tone}
              levels={programme.levels.map((level) => ({
                level,
                weeks: programme.weeks[level],
                phases: levelRoute(programme.phases, level).length,
              }))}
            />
            <Curriculum tone={programme.tone} phases={programme.phases} slug={programme.slug} />
          </>
        )}
        {course.certificate.type === 'institute_completion' && (
          <ProgrammeCertificate
            tone={programme.tone}
            slug={programme.slug}
            title={programme.title}
            levels={programme.levels}
            projects={programme.phases.filter((p) => isCoursePhase(phaseLevels(p.weeks))).length}
            instituteName={settings.instituteName}
            requirements={course.certificate.requirements?.trim() || null}
            offer={false}
          />
        )}
        <ProgrammeFaq programme={programme} />
        <ReserveBand href={programme.href} shortName={programme.shortName} />
        <TrackView courseId={course.id} />
        {/* Last, not first: the page's first element is what Next scrolls to on arrival. */}
        <script
          type="application/ld+json"
          // "<" is escaped, so the JSON can't close the script tag.
          dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
        />
      </ProgrammeProvider>
    </OfferProvider>
  )
}
