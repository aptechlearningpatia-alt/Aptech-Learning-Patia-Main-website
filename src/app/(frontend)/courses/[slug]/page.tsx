import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, permanentRedirect, redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { Callout } from '@/components/blueprint/callout'
import { Dimension } from '@/components/blueprint/dimension'
import { TitleBlock } from '@/components/blueprint/title-block'
import { BatchList } from '@/components/site/batch-list'
import { contactLinks } from '@/components/site/contact-links'
import { TrackView } from '@/components/site/track-view'
import { Button } from '@/components/ui/button'
import { createFormat } from '@/i18n/format'
import { getCurrentUser } from '@/modules/accounts/current-user'
import {
  getCourseBySlug,
  getSiteSettings,
  listBatchesForCourse,
  listSubjects,
} from '@/modules/catalog/queries'
import { isProgramme, parsePlanParams, planHref } from '@/modules/catalog/programmes'
import { maySeeOlderCourse, RETIRED_CATALOGUE_TARGET } from '@/modules/catalog/retired'
import { subjectTone } from '@/modules/catalog/tones'
import { nextBatch } from '@/modules/catalog/views'
import type { Category, Instructor, Media, Subject } from '@/payload-types'
import { notFoundMetadata } from '@/i18n/metadata'

export async function generateMetadata({
  params,
}: PageProps<'/courses/[slug]'>): Promise<Metadata> {
  const { slug } = await params
  const course = await getCourseBySlug(slug)
  if (!course) return notFoundMetadata()
  // A programme's old address redirects to its own page (D69), which has its own metadata.
  if (isProgramme(course)) return {}
  const poster = typeof course.poster === 'object' ? (course.poster as Media | null) : null
  const title = course.seo?.metaTitle || course.title
  const description = course.seo?.metaDescription || course.overview
  return {
    title,
    description,
    // Retired from the public catalogue (D98): only its own learners and staff still open it.
    robots: { index: false, follow: false },
    alternates: { canonical: `/courses/${course.slug}` },
    openGraph: {
      type: 'website',
      title,
      description,
      url: `/courses/${course.slug}`,
      // Without a poster, the generated opengraph-image card is used.
      ...(poster?.url ? { images: [{ url: poster.url, alt: poster.alt }] } : {}),
    },
  }
}

const bold = (chunks: ReactNode) => <strong>{chunks}</strong>

/** A section of the course page, opened by a thin rule (except the first) and a heading. */
function Section({ id, title, children }: { id: string; title: ReactNode; children: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="space-y-5 border-t border-rule pt-8 first:border-t-0 first:pt-0"
    >
      <h2 id={id} className="text-title leading-[1.15]">
        {title}
      </h2>
      {children}
    </section>
  )
}

export default async function CoursePage({ params, searchParams }: PageProps<'/courses/[slug]'>) {
  const { slug } = await params
  const course = await getCourseBySlug(slug)
  if (!course) notFound()
  // Programmes have their own page (D69); old links keep working, with a chosen plan.
  if (isProgramme(course))
    permanentRedirect(planHref(course.slug!, parsePlanParams(await searchParams), null))
  // An older single-level course is retired (D98): only its own learners and staff still see it.
  if (!(await maySeeOlderCourse(await getCurrentUser(), course.id)))
    redirect(RETIRED_CATALOGUE_TARGET)

  const [settings, batches, subjects, locale, t, tl] = await Promise.all([
    getSiteSettings(),
    listBatchesForCourse(course.id),
    listSubjects(),
    getLocale(),
    getTranslations('course'),
    getTranslations('labels'),
  ])
  const format = createFormat(locale)
  const category = course.category as Category
  const subject = course.subject as Subject
  const tone = subjectTone(subject, subjects)
  const instructors = (course.instructors ?? []).filter(
    (i): i is Instructor => typeof i === 'object',
  )
  const next = nextBatch(batches)
  const serverUrl = process.env.NEXT_PUBLIC_SERVER_URL ?? ''

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.title,
    description: course.overview,
    url: `${serverUrl}/courses/${course.slug}`,
    provider: { '@type': 'Organization', name: settings.instituteName, sameAs: serverUrl },
    inLanguage: course.language === 'hindi' ? 'hi' : 'en',
    educationalLevel: tl(`level.${course.level}`),
    teaches: course.outcomes?.map((o) => o.item),
    hasCourseInstance: batches
      .filter((b) => b.status === 'open' || b.status === 'upcoming')
      .map((b) => ({
        '@type': 'CourseInstance',
        courseMode: 'Online',
        startDate: b.startDate,
        endDate: b.endDate,
        offers: { '@type': 'Offer', price: b.feePaise / 100, priceCurrency: 'INR' },
      })),
  }

  return (
    <>
      <TrackView courseId={course.id} />
      <script
        type="application/ld+json"
        // JSON.stringify output with "<" escaped cannot break out of the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />

      <div
        data-tone={tone}
        className="container-page grid gap-x-14 gap-y-12 pt-10 pb-6 lg:grid-cols-[minmax(0,1fr)_22rem]"
      >
        <header className="on-black tone-glow space-y-6 rounded-2xl border border-transparent p-6 motion-safe:animate-rise sm:p-10 lg:col-start-1 dark:border-rule">
          <nav aria-label={t('breadcrumb')} className="annot text-ink-soft">
            <ol className="flex flex-wrap gap-2">
              <li>
                <Link href="/" className="underline">
                  {t('home')}
                </Link>
                <span aria-hidden> /</span>
              </li>
              <li>{category.name}</li>
            </ol>
          </nav>
          <p className="annot flex items-center gap-2 font-bold text-tone-deep">
            <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-tone" />
            {subject.name}
          </p>
          <h1 className="measure text-h2 leading-[1.15]">{course.title}</h1>
          <div className="max-w-2xl text-tone-deep">
            <Dimension
              label={t('factLengthValue', { weeks: course.durationWeeks })}
              animate="load"
            />
          </div>
          <p className="measure text-lg leading-[1.6] text-ink/80">{course.overview}</p>
        </header>

        {/* Key facts: right under the header on phones, a sticky sidebar on large screens. */}
        <aside aria-label={t('summary')} className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="space-y-5 rounded-2xl border border-rule bg-paper-raised p-6 lg:sticky lg:top-24">
            <TitleBlock
              label={t('summary')}
              rows={[
                {
                  label: t('nextBatch'),
                  wide: true,
                  value: next ? (
                    <>
                      {t('starts', { date: format.date(next.startDate, 'weekdayDayMonth') })}
                      <span className="block font-normal">
                        {next.days}, {next.time}
                      </span>
                    </>
                  ) : (
                    t('tba')
                  ),
                },
                { label: t('factLevel'), value: tl(`level.${course.level}`) },
                { label: t('factSubject'), value: subject.name },
                {
                  label: t('factLength'),
                  value: t('factLengthValue', { weeks: course.durationWeeks }),
                },
                {
                  label: t('factLive'),
                  value: t('factLiveValue', { hours: course.teachingHours }),
                },
                { label: t('factLanguage'), value: tl(`language.${course.language}`), wide: true },
              ]}
            />
            <div className="flex flex-col gap-3">
              <Button asChild size="lg">
                <a href="#batches">{t('seeBatches')}</a>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href={contactLinks.course(course.slug!)}>{t('ask')}</Link>
              </Button>
            </div>
          </div>
        </aside>

        <div className="min-w-0 space-y-12 rounded-2xl border border-rule bg-paper-raised p-6 sm:p-10 lg:col-start-1">
          <Section id="for-whom" title={t('forWhom')}>
            <p className="font-bold">
              {new Intl.ListFormat(format.intl).format(
                course.audiences.map((a) => tl(`audience.${a}`)),
              )}
            </p>
            {course.audienceNote && <p className="measure">{course.audienceNote}</p>}
            <div className="grid gap-8 sm:grid-cols-2">
              {(course.prerequisites?.length ?? 0) > 0 && (
                <div>
                  <h3 className="mb-2">{t('beforeYouStart')}</h3>
                  <ul className="space-y-1.5">
                    {course.prerequisites!.map((p) => (
                      <li
                        key={p.id ?? p.item}
                        className="before:mr-2 before:font-bold before:content-['—']"
                      >
                        {p.item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {(course.requiredTools?.length ?? 0) > 0 && (
                <div>
                  <h3 className="mb-2">{t('whatYouNeed')}</h3>
                  <ul className="space-y-1.5">
                    {course.requiredTools!.map((tool) => (
                      <li
                        key={tool.id ?? tool.item}
                        className="before:mr-2 before:font-bold before:content-['—']"
                      >
                        {tool.item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </Section>

          <Section id="outcomes" title={t('outcomes')}>
            <ul className="measure space-y-3">
              {course.outcomes?.map((o) => (
                <li key={o.id ?? o.item} className="grid grid-cols-[1.75rem_1fr]">
                  <span aria-hidden className="mt-2.5 size-2.5 shrink-0 rounded-full bg-tone" />
                  {o.item}
                </li>
              ))}
            </ul>
          </Section>

          {(course.modules?.length ?? 0) > 0 && (
            <Section
              id="syllabus"
              title={
                <>
                  {t('syllabus')}
                  <span className="annot ml-4 align-middle font-sans text-ink-soft normal-case">
                    {t('modulesCount', { count: course.modules!.length })}
                  </span>
                </>
              }
            >
              <ol className="measure">
                {course.modules!.map((module, index) => {
                  const last = index === course.modules!.length - 1
                  return (
                    <li
                      key={module.id ?? index}
                      className="relative grid grid-cols-[2.25rem_1fr] gap-4 pb-5 last:pb-0"
                    >
                      <Callout n={index + 1} className="relative z-10 bg-paper-raised" />
                      {!last && (
                        <span
                          aria-hidden
                          className="absolute top-9 bottom-0 left-[1.0625rem] border-l border-dashed border-rule-strong"
                        />
                      )}
                      <details className="group" open={index === 0}>
                        <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-4 font-bold [&::-webkit-details-marker]:hidden">
                          {module.title}
                          <span
                            aria-hidden
                            className="font-display text-2xl leading-none transition-transform group-open:rotate-45"
                          >
                            +
                          </span>
                        </summary>
                        <div className="space-y-2 pt-2 pb-1">
                          {module.summary && <p className="text-ink-soft">{module.summary}</p>}
                          <ul className="annot flex flex-wrap gap-2 text-ink">
                            {module.topics?.map((topic) => (
                              <li
                                key={topic.id ?? topic.item}
                                className="rounded-full bg-paper-sunken px-3 py-1"
                              >
                                {topic.item}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </details>
                    </li>
                  )
                })}
              </ol>
            </Section>
          )}

          {(course.projects?.length ?? 0) > 0 && (
            <Section id="projects" title={t('projects')}>
              <ul className="grid gap-6 sm:grid-cols-2">
                {course.projects!.map((p) => (
                  <li key={p.id ?? p.title} className="rounded-lg border border-rule p-4">
                    <h3 className="text-lg">{p.title}</h3>
                    <p className="text-ink-soft">{p.description}</p>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section id="how" title={t('how')}>
            <ul className="measure space-y-3">
              <li>{t.rich('howLive', { b: bold })}</li>
              <li>
                {course.weeklyPracticeHours
                  ? t.rich('howHoursPractice', {
                      b: bold,
                      hours: course.teachingHours,
                      weeks: course.durationWeeks,
                      practice: course.weeklyPracticeHours,
                    })
                  : t.rich('howHours', {
                      b: bold,
                      hours: course.teachingHours,
                      weeks: course.durationWeeks,
                    })}
              </li>
              {course.support && (
                <li>{t.rich('howSupport', { b: bold, support: course.support })}</li>
              )}
              <li>
                {course.recordings?.available && course.recordings.accessDays
                  ? t.rich('howRecordings', { b: bold, days: course.recordings.accessDays })
                  : t.rich('howNoRecordings', { b: bold })}
              </li>
            </ul>
            {course.sampleLesson?.videoUrl && (
              <p>
                <a
                  href={course.sampleLesson.videoUrl}
                  className="font-bold underline decoration-2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {course.sampleLesson.title
                    ? t('sampleLessonTitled', { title: course.sampleLesson.title })
                    : t('sampleLesson')}
                </a>
              </p>
            )}
          </Section>

          {instructors.length > 0 && (
            <Section id="teachers" title={t('instructors', { count: instructors.length })}>
              <ul className="measure space-y-5">
                {instructors.map((person) => (
                  <li key={person.id}>
                    <h3 className="text-lg">{person.name}</h3>
                    <p className="font-bold text-ink-soft">{person.headline}</p>
                    <p>{person.bio}</p>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <section
            id="batches"
            aria-labelledby="batches-heading"
            className="scroll-mt-6 space-y-4 border-t border-rule pt-8"
          >
            <h2 id="batches-heading" className="text-h2">
              {t('batches')}
            </h2>
            <p className="measure text-ink-soft">{t('batchesNote')}</p>
            <BatchList batches={batches} courseSlug={course.slug!} format={format} />
          </section>

          <Section id="certificate" title={t('certificate')}>
            <p className="font-bold">{tl(`certificate.${course.certificate.type}`)}</p>
            {course.certificate.issuer && (
              <p>{t('issuedBy', { issuer: course.certificate.issuer })}</p>
            )}
            {course.certificate.requirements && (
              <p>{t.rich('toEarn', { b: bold, requirements: course.certificate.requirements })}</p>
            )}
          </Section>

          {(course.faqs?.length ?? 0) > 0 && (
            <Section id="faq" title={t('faq')}>
              <div className="measure divide-y divide-rule border-y border-rule">
                {course.faqs!.map((faq) => (
                  <details key={faq.id ?? faq.question} className="group py-4">
                    <summary className="flex cursor-pointer list-none justify-between gap-4 font-bold [&::-webkit-details-marker]:hidden">
                      {faq.question}
                      <span
                        aria-hidden
                        className="font-display text-2xl leading-none transition-transform group-open:rotate-45"
                      >
                        +
                      </span>
                    </summary>
                    <p className="pt-2 text-ink-soft">{faq.answer}</p>
                  </details>
                ))}
              </div>
            </Section>
          )}
        </div>
      </div>
    </>
  )
}
