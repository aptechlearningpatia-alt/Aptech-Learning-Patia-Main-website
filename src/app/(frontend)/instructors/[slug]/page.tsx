import { peoplePagesShown } from '@/modules/content/visibility'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { InstructorPortrait, mentoredProgrammes } from '@/components/site/instructor-register'
import { EMPTY_CARD, PageHero, PLAIN_WRAP, SECTION_TITLE } from '@/components/site/page-hero'
import { ProgrammeTile } from '@/components/site/programme-tile'
import { Button } from '@/components/ui/button'
import { notFoundMetadata } from '@/i18n/metadata'
import { listProgrammes, listSubjects } from '@/modules/catalog/queries'
import { subjectTone } from '@/modules/catalog/tones'
import { getInstructorBySlug, listCoursesByInstructor } from '@/modules/content/queries'
import type { Subject } from '@/payload-types'

export async function generateMetadata({
  params,
}: PageProps<'/instructors/[slug]'>): Promise<Metadata> {
  const person = await getInstructorBySlug((await params).slug)
  if (!person || !(await peoplePagesShown())) return notFoundMetadata()
  return {
    title: person.name,
    description: person.headline,
    alternates: { canonical: `/instructors/${person.slug}` },
  }
}

/**
 * One instructor (Stories board's mentor look, as a profile): portrait on a
 * black panel in their programme's colour, role, years, bio and quote, and
 * the programmes they mentor (older single-level courses are retired, D98).
 */
export default async function InstructorPage({ params }: PageProps<'/instructors/[slug]'>) {
  if (!(await peoplePagesShown())) notFound()
  const person = await getInstructorBySlug((await params).slug)
  if (!person) notFound()
  const [courses, programmes, allSubjects, t] = await Promise.all([
    listCoursesByInstructor(person.id),
    listProgrammes(),
    listSubjects(),
    getTranslations('instructorsPage'),
  ])
  const mentors = mentoredProgrammes(person, programmes)
  // Programmes the instructor is listed on as a course instructor count too.
  const shown = [
    ...mentors,
    ...programmes.filter((p) => !mentors.includes(p) && courses.some((c) => c.id === p.id)),
  ]
  const subjects = (person.subjects ?? []).filter((s): s is Subject => typeof s === 'object')
  const tone = shown[0]?.tone ?? (subjects[0] ? subjectTone(subjects[0], allSubjects) : undefined)
  const first = person.name.split(' ')[0]

  return (
    <div className={PLAIN_WRAP}>
      <PageHero
        id="instructor-title"
        crumbs={[{ label: t('title'), href: '/instructors' }, { label: person.name }]}
        crumbsLabel={t('breadcrumb')}
        label={person.headline}
        title={person.name}
        lede={<p>{person.bio}</p>}
        aside={
          <div
            data-tone={tone}
            className="on-black tone-glow flex flex-col items-center gap-5 rounded-2xl border border-transparent p-8 text-center dark:border-rule"
          >
            <InstructorPortrait
              person={person}
              tone={tone}
              size="size-[9.5rem] text-[2.75rem]"
              sizes="152px"
              className="ring-4 ring-tone"
            />
            {person.quote && (
              <blockquote className="text-[0.9375rem] leading-[1.6] text-ink/90">
                <p>{t('quote', { quote: person.quote })}</p>
              </blockquote>
            )}
          </div>
        }
      >
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {person.experienceYears ? (
            <span className="inline-flex min-h-11 items-center rounded-full border border-rule bg-paper-raised px-[1.125rem] text-[0.9375rem] font-semibold">
              {t('experience', { years: person.experienceYears })}
            </span>
          ) : null}
          {shown.map((p) => (
            <span
              key={p.id}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-rule bg-paper-raised px-[1.125rem] text-[0.9375rem] font-semibold"
            >
              <span aria-hidden data-tone={p.tone} className="size-2.5 rounded-full bg-tone" />
              {p.shortName}
            </span>
          ))}
          {person.linkedinUrl && (
            <Button asChild variant="outline">
              <a href={person.linkedinUrl} target="_blank" rel="noopener noreferrer">
                {t('linkedin')}
              </a>
            </Button>
          )}
        </div>
      </PageHero>

      {shown.length > 0 && (
        <section aria-labelledby="mentors-programmes">
          <div className="container-page flex flex-col gap-7">
            <div className="flex flex-col gap-3">
              <p className="annot text-ink-soft">{t('programmesLabel')}</p>
              <h2 id="mentors-programmes" className={SECTION_TITLE}>
                {t('programmesTitle', { name: first })}
              </h2>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {shown.map((p) => (
                <li key={p.id} className="flex">
                  <ProgrammeTile programme={p} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {shown.length === 0 && (
        <section aria-labelledby="mentors-programmes">
          <div className="container-page flex flex-col gap-7">
            <div className="flex flex-col gap-3">
              <p className="annot text-ink-soft">{t('programmesLabel')}</p>
              <h2 id="mentors-programmes" className={SECTION_TITLE}>
                {t('programmesTitle', { name: first })}
              </h2>
            </div>
            <div className={EMPTY_CARD}>
              <p className="leading-[1.6] text-ink-soft">{t('noProgrammes')}</p>
              <p>
                <Link href="/programmes" className="font-semibold underline underline-offset-4">
                  {t('allProgrammes')}
                </Link>
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
