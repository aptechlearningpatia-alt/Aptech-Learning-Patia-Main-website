import Image from 'next/image'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { initials } from '@/lib/utils'
import { imageRef } from '@/lib/media'
import type { ProgrammeSummary } from '@/modules/catalog/programmes'
import { listProgrammes, listSubjects } from '@/modules/catalog/queries'
import { subjectTone, type SubjectTone } from '@/modules/catalog/tones'
import type { Instructor, Subject } from '@/payload-types'

/** The programmes an instructor mentors, in programme order (with their colours). */
export function mentoredProgrammes(
  person: Instructor,
  programmes: ProgrammeSummary[],
): ProgrammeSummary[] {
  const ids = new Set((person.programmes ?? []).map((p) => (typeof p === 'object' ? p.id : p)))
  return programmes.filter((p) => ids.has(p.id))
}

/**
 * An instructor's portrait: their photo, else their initials on the wash of
 * their main programme's (or subject's) colour.
 */
export function InstructorPortrait({
  person,
  tone,
  size,
  sizes,
  className,
}: {
  person: Instructor
  tone: SubjectTone | undefined
  /** Tailwind size class, e.g. "size-[3.75rem]". */
  size: string
  /** next/image sizes, e.g. "60px". */
  sizes: string
  className?: string
}) {
  const photo = imageRef(person.photo)
  return (
    <span
      data-tone={tone}
      className={`relative shrink-0 overflow-hidden rounded-full bg-tone-wash ${size} ${className ?? ''}`}
    >
      {photo ? (
        <Image src={photo.url} alt="" fill sizes={sizes} className="object-cover" />
      ) : (
        <span
          aria-hidden
          className="flex size-full items-center justify-center font-display font-bold text-tone-deep"
        >
          {initials(person.name)}
        </span>
      )}
    </span>
  )
}

/**
 * Everyone who teaches, as cards (Stories board's mentor cards): portrait,
 * name (the card's link to their profile), role and years, the programmes
 * they mentor in their colours (or the subjects they teach) and their bio.
 */
export async function InstructorCards({
  instructors,
  intl,
}: {
  instructors: Instructor[]
  intl: string
}) {
  const [t, allSubjects, programmes] = await Promise.all([
    getTranslations('instructorsPage'),
    listSubjects(),
    listProgrammes(),
  ])
  const list = new Intl.ListFormat(intl)
  return (
    <ul className="grid [grid-template-columns:repeat(auto-fill,minmax(min(100%,18.75rem),1fr))] gap-4">
      {instructors.map((person) => {
        const mentors = mentoredProgrammes(person, programmes)
        const taught = (person.subjects ?? []).filter((s): s is Subject => typeof s === 'object')
        const tone =
          mentors[0]?.tone ?? (taught[0] ? subjectTone(taught[0], allSubjects) : undefined)
        return (
          <li key={person.id} className="flex">
            <article className="group relative flex w-full flex-col gap-4 rounded-xl border border-rule bg-paper-raised p-6 transition-[translate,box-shadow] duration-200 hover:shadow-lift motion-safe:hover:-translate-y-1">
              <div className="flex items-center gap-3.5">
                <InstructorPortrait
                  person={person}
                  tone={tone}
                  size="size-[3.75rem] text-lg"
                  sizes="60px"
                />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className="font-sans text-[1.0625rem] font-bold tracking-normal">
                    <Link
                      href={`/instructors/${person.slug}`}
                      className="underline-offset-4 after:absolute after:inset-0 after:rounded-xl group-hover:underline"
                    >
                      {person.name}
                    </Link>
                  </h2>
                  <p className="text-[0.8125rem] text-ink-soft">
                    {person.experienceYears
                      ? t('roleYears', { role: person.headline, years: person.experienceYears })
                      : person.headline}
                  </p>
                </div>
              </div>
              {mentors.length > 0 ? (
                <ul className="flex flex-col gap-1.5">
                  {mentors.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center gap-2 text-[0.8125rem] font-semibold text-ink-soft"
                    >
                      <span
                        aria-hidden
                        data-tone={p.tone}
                        className="size-[0.5625rem] shrink-0 rounded-full bg-tone"
                      />
                      {p.title}
                    </li>
                  ))}
                </ul>
              ) : taught.length > 0 ? (
                <p className="text-[0.8125rem] font-semibold text-ink-soft">
                  {t('teachesList', { subjects: list.format(taught.map((s) => s.name)) })}
                </p>
              ) : null}
              {person.bio && (
                <p className="line-clamp-3 text-[0.9375rem] leading-[1.6]">{person.bio}</p>
              )}
            </article>
          </li>
        )
      })}
    </ul>
  )
}
