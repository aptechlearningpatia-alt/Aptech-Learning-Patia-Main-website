import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, permanentRedirect, redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'

import { Dimension } from '@/components/blueprint/dimension'
import { StatusMark } from '@/components/blueprint/status-mark'
import { TitleBlock } from '@/components/blueprint/title-block'
import { WeekPattern } from '@/components/blueprint/week-pattern'
import { contactLinks } from '@/components/site/contact-links'
import { Crumbs } from '@/components/site/page-hero'
import { ViewerTime } from '@/components/site/viewer-time'
import { Button } from '@/components/ui/button'
import { createFormat } from '@/i18n/format'
import { getCurrentUser } from '@/modules/accounts/current-user'
import {
  courseBatchesHref,
  courseHref,
  enrolPath,
  isProgramme,
  programmeHref,
} from '@/modules/catalog/programmes'
import { getBatchByCode, getCourseBySlug, listSubjects } from '@/modules/catalog/queries'
import { maySeeOlderCourse, RETIRED_CATALOGUE_TARGET } from '@/modules/catalog/retired'
import { subjectTone } from '@/modules/catalog/tones'
import { notFoundMetadata } from '@/i18n/metadata'

type Props = PageProps<'/courses/[slug]/batches/[code]'>

async function load(params: Props['params']) {
  const { slug, code } = await params
  const course = await getCourseBySlug(slug)
  if (!course) return null
  const batch = await getBatchByCode(course, code)
  if (!batch) return null
  return { course, ...batch }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await load(params)
  if (!data) return notFoundMetadata()
  const { course, view } = data
  if (isProgramme(course)) permanentRedirect(programmeHref(course.slug ?? ''))
  const [t, locale] = await Promise.all([getTranslations('meta'), getLocale()])
  const format = createFormat(locale)
  const title = t('batchTitle', { course: course.title, date: format.date(view.startDate) })
  // No fee in the description: prices appear only inside the plan and the enrol flow (D60, D69).
  const description = t('batchDescription', { days: view.days, time: view.time, dates: view.dates })
  return {
    title,
    description,
    // An older course's batch is retired from the public site with its course (D98).
    ...(isProgramme(course) ? {} : { robots: { index: false, follow: false } }),
    alternates: { canonical: `/courses/${course.slug}/batches/${view.code.toLowerCase()}` },
    openGraph: { title, description },
  }
}

/** A shareable page for one batch: its schedule, fee and what's included. */
export default async function BatchPage({ params }: Props) {
  const data = await load(params)
  if (!data) notFound()
  const { course, view, instructors } = data
  // A programme's batch is chosen on the call, and its fee isn't shown publicly (D135): its course page.
  if (isProgramme(course)) permanentRedirect(programmeHref(course.slug ?? ''))
  // An older course's batch only for its own learners and staff (D98).
  if (!(await maySeeOlderCourse(await getCurrentUser(), course.id)))
    redirect(RETIRED_CATALOGUE_TARGET)
  const [locale, t, tc, subjects] = await Promise.all([
    getLocale(),
    getTranslations('batch'),
    getTranslations('course'),
    listSubjects(),
  ])
  const format = createFormat(locale)

  return (
    <div
      data-tone={subjectTone(course.subject, subjects)}
      className="container-page flex max-w-5xl flex-col gap-5 pt-8"
    >
      <Crumbs
        label={tc('breadcrumb')}
        items={[
          isProgramme(course)
            ? { label: tc('programmes'), href: RETIRED_CATALOGUE_TARGET }
            : { label: tc('home'), href: '/' },
          { label: course.title, href: courseHref(course) },
          { label: view.code },
        ]}
      />

      <header className="on-black tone-glow space-y-6 rounded-2xl border border-transparent p-6 motion-safe:animate-rise sm:p-10 dark:border-rule">
        <StatusMark status={view.status} />
        <h1 className="text-h2 leading-[1.15]">
          {t('pageTitle', {
            course: course.title,
            date: format.date(view.startDate, 'weekdayDayMonth'),
          })}
        </h1>
        <div className="max-w-xl text-tone-deep">
          <Dimension label={view.dates} animate="load" />
        </div>
        <p className="measure text-lg leading-[1.6] text-ink/80">{course.overview}</p>
      </header>

      <div className="grid gap-10 rounded-2xl border border-rule bg-paper-raised p-6 sm:p-10 md:grid-cols-[1fr_16rem]">
        <div className="space-y-8">
          <TitleBlock
            label={t('daysTime')}
            rows={[
              {
                label: t('daysTime'),
                wide: true,
                value: (
                  <>
                    {view.days}, {view.time}
                    <span className="mt-2 block">
                      <WeekPattern weekdays={view.weekdays} format={format} />
                    </span>
                    <span className="mt-2 block text-sm font-normal">
                      <ViewerTime instant={view.firstClassAt} batchTimeZone={view.timezone} />
                    </span>
                  </>
                ),
              },
              { label: t('dates'), value: view.dates },
              { label: t('eachClass'), value: view.duration },
              { label: t('capacity'), value: t('capacityValue', { count: view.capacity }) },
              ...(instructors.length
                ? [
                    {
                      label: t('instructors', { count: instructors.length }),
                      value: new Intl.ListFormat(format.intl).format(
                        instructors.map((i) => i.name),
                      ),
                    },
                  ]
                : []),
            ]}
          />

          {view.inclusions.length > 0 && (
            <section aria-labelledby="included" className="space-y-3">
              <h2 id="included" className="text-[1.75rem] leading-[1.1]">
                {t('included')}
              </h2>
              <ul className="space-y-2">
                {view.inclusions.map((item) => (
                  <li key={item} className="grid grid-cols-[1.75rem_1fr]">
                    <span aria-hidden className="mt-2.5 size-2.5 shrink-0 rounded-full bg-tone" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="space-y-4 md:border-l md:border-rule md:pl-8">
          <p className="annot text-ink-soft">{t('fee')}</p>
          <p className="font-display text-5xl leading-none font-bold tracking-[-0.02em] tabular-nums">
            {view.fee}
          </p>
          <div className="flex flex-col gap-3 pt-2">
            {view.status === 'cancelled' ? (
              <p className="font-bold text-destructive">
                {t('cancelled')}{' '}
                <Link href={courseBatchesHref(course)} className="underline">
                  {t('otherBatches')}
                </Link>
              </p>
            ) : view.offersWaitlist ? (
              <Button asChild size="lg">
                <Link href={contactLinks.waitlist(course.slug!, view.code)}>{t('waitlist')}</Link>
              </Button>
            ) : view.canEnroll ? (
              <>
                <Button asChild size="lg">
                  <Link href={enrolPath(course.slug!, view.code)}>{t('enroll')}</Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link href={contactLinks.batch(course.slug!, view.code)}>{t('ask')}</Link>
                </Button>
              </>
            ) : (
              <Button asChild size="lg">
                <Link href={contactLinks.batch(course.slug!, view.code)}>{t('ask')}</Link>
              </Button>
            )}
            <Button asChild size="lg" variant="outline">
              <Link href={courseHref(course)}>{t('fullSyllabus')}</Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
