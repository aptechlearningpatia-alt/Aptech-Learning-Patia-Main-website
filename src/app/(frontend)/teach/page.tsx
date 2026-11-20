import config from '@payload-config'
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { hasRole } from '@/access/roles'
import {
  ROW,
  TEACH_CARD,
  TEACH_CARD_TITLE,
  TEACH_PAGE,
  TeachBand,
  TeachEmpty,
} from '@/components/teach/parts'
import { Button } from '@/components/ui/button'
import { createFormat } from '@/i18n/format'
import { cn } from '@/lib/utils'
import { homeFor, requireUser } from '@/modules/accounts/current-user'
import { listSubjects } from '@/modules/catalog/queries'
import { reviewableHackathons } from '@/modules/hackathons/service'
import { subjectTone } from '@/modules/catalog/tones'
import { teachingBatches } from '@/modules/learning/teaching'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('teach'), robots: { index: false } }
}

/** The instructor's home (Dashboard board look): the batches they teach, current first. */
export default async function TeachPage() {
  const user = await requireUser('/teach')
  if (!hasRole(user, 'admin', 'staff', 'instructor')) redirect(homeFor(user.role))
  const payload = await getPayload({ config })
  const [cards, t, locale, subjects, judging] = await Promise.all([
    teachingBatches(payload, user),
    getTranslations('teach'),
    getLocale(),
    listSubjects(),
    reviewableHackathons(payload, user),
  ])
  const format = createFormat(locale)
  const current = cards.filter((c) => c.batch.status !== 'completed')
  const past = cards.filter((c) => c.batch.status === 'completed')

  return (
    <div className={TEACH_PAGE}>
      <TeachBand
        id="teach-title"
        label={t('label')}
        title={t('title')}
        facts={t('hello', { name: user.name })}
      />

      {judging.length > 0 && (
        <p className="rounded-xl bg-yellow p-5 text-black">
          <Link
            href="/teach/hackathons"
            className="font-bold underline decoration-2 underline-offset-4 focus-visible:outline-black"
          >
            {t('hackathonsLink', { count: judging.length })}
          </Link>
        </p>
      )}

      {hasRole(user, 'admin', 'staff') && (
        <p className="rounded-xl border border-rule-strong bg-paper-raised p-5">
          <Link
            href="/teach/evaluations"
            className="font-bold underline decoration-2 underline-offset-4"
          >
            {t('evaluationsLink')}
          </Link>
        </p>
      )}

      {cards.length === 0 && (
        <TeachEmpty title={t('none')}>
          <p>{t('noneHint')}</p>
        </TeachEmpty>
      )}

      {current.length > 0 && (
        <section aria-labelledby="current-batches" className="flex flex-col gap-4 pt-4">
          <h2 id="current-batches" className="text-title leading-[1.1]">
            {t('currentTitle', { count: current.length })}
          </h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] gap-5">
            {current.map(({ batch, course, students, next }) => (
              <li key={batch.id} className="flex">
                <article
                  data-tone={course.tone ?? subjectTone(course.subject, subjects)}
                  className={cn(TEACH_CARD, 'w-full')}
                >
                  <p className="flex items-center gap-2">
                    <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-tone" />
                    <span className="annot text-ink-soft">{batch.code}</span>
                  </p>
                  <h3 className={TEACH_CARD_TITLE}>{course.title}</h3>
                  <p className="text-[0.9375rem] text-ink-soft">
                    {format.dateRange(batch.startDate, batch.endDate)}
                    <span aria-hidden> · </span>
                    <span className="font-semibold text-ink">
                      {t('students', { count: students })}
                    </span>
                  </p>
                  <p className={cn(ROW, 'text-sm leading-[1.5]')}>
                    {next
                      ? t('nextClass', {
                          when: format.instant(new Date(next.startsAt), batch.timezone),
                        })
                      : t('noNextClass')}
                  </p>
                  <div className="mt-auto pt-1">
                    <Button asChild>
                      <Link href={`/teach/${batch.code.toLowerCase()}`}>{t('open')}</Link>
                    </Button>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        </section>
      )}

      {past.length > 0 && (
        <details className={cn(TEACH_CARD, 'mt-4')}>
          <summary className="cursor-pointer py-2 font-semibold">
            {t('past', { count: past.length })}
          </summary>
          <ul className="flex flex-col gap-2">
            {past.map(({ batch, course }) => (
              <li key={batch.id}>
                <Link
                  href={`/teach/${batch.code.toLowerCase()}`}
                  className="font-semibold underline underline-offset-4"
                >
                  {course.title} ({batch.code})
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
