import config from '@payload-config'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { AnnouncementForm, MaterialForm, SessionForms } from '@/components/forms/teach-forms'
import { Crumbs } from '@/components/site/page-hero'
import {
  DateTile,
  ROW,
  TEACH_CARD,
  TEACH_CARD_TITLE,
  TEACH_PAGE,
  TeachBand,
  TeachCard,
} from '@/components/teach/parts'
import { Button } from '@/components/ui/button'
import { createFormat } from '@/i18n/format'
import { todayIn, type Weekday } from '@/lib/time'
import { cn, initials } from '@/lib/utils'
import { requireUser } from '@/modules/accounts/current-user'
import { openDoubtCount } from '@/modules/learning/doubts'
import { teachDoubtsPath } from '@/modules/learning/rules'
import { teachingBatch } from '@/modules/learning/teaching'

type Props = PageProps<'/teach/[code]'>

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('teach'), robots: { index: false } }
}

/** Clock time of an instant in a zone as HH:MM, for the reschedule form. */
const hhmm = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(at)

/**
 * One batch from the instructor's side (Dashboard board look): the band,
 * coming classes, practice and career prep, announcements, materials and
 * the learners.
 */
export default async function TeachBatchPage({ params }: Props) {
  const { code } = await params
  const user = await requireUser(`/teach/${code}`)
  const payload = await getPayload({ config })
  const space = await teachingBatch(payload, user, code)
  if (!space) notFound()
  const { batch, course, sessions, students, announcements, materials } = space
  const [t, locale, waitingDoubts] = await Promise.all([
    getTranslations('teach'),
    getLocale(),
    openDoubtCount(payload, batch.id),
  ])
  const format = createFormat(locale)
  const now = new Date()
  const comingUp = sessions.filter((s) => s.join !== 'over' && s.status !== 'cancelled').slice(0, 6)

  /** One class: date tile, number and topic, status, Start button, and (if ahead) change forms. */
  const row = (s: (typeof sessions)[number], scope: 'next' | 'all') => {
    const start = new Date(s.startsAt)
    const day = todayIn(batch.timezone, start)
    const ahead = start > now && s.status !== 'cancelled'
    return (
      <li key={s.id} className={ROW}>
        <div className="flex flex-wrap items-center gap-3.5">
          <DateTile day={day} format={format} />
          <div className="flex min-w-0 flex-[1_1_10rem] flex-col gap-0.5">
            <p
              className={cn(
                'text-[0.9375rem] leading-[1.3] font-semibold',
                s.status === 'cancelled' && 'line-through',
              )}
            >
              <span className="sr-only">{format.date(day, 'weekdayDayMonth')}: </span>
              {s.number ? t('classNumber', { n: s.number }) : t('sessionStatus.cancelled')}
              {s.topic ? `: ${s.topic}` : ''}
            </p>
            <p className="text-[0.8125rem] text-ink-soft">{format.clock(start, batch.timezone)}</p>
            {s.status !== 'scheduled' && (
              <p
                className={cn(
                  'annot text-xs font-bold',
                  s.status === 'cancelled' ? 'text-danger' : 'text-ink-soft',
                )}
              >
                {t(`sessionStatus.${s.status}`)}
              </p>
            )}
          </div>
          {s.join === 'open' && (
            <Button asChild size="sm">
              <a href={`/dashboard/join/${s.id}`}>{t('start')}</a>
            </Button>
          )}
        </div>
        {ahead && (
          <details className="mt-3 border-t border-rule">
            <summary className="cursor-pointer py-3 text-sm font-semibold underline underline-offset-4">
              {t('change')}
            </summary>
            <SessionForms
              scope={scope}
              sessionId={s.id}
              code={batch.code}
              topic={s.topic ?? ''}
              date={day}
              time={hhmm(start, batch.timezone)}
              timezone={batch.timezone}
            />
          </details>
        )}
      </li>
    )
  }

  return (
    <div className={TEACH_PAGE}>
      <Crumbs
        label={t('breadcrumb')}
        items={[{ label: t('title'), href: '/teach' }, { label: batch.code }]}
      />
      <TeachBand
        id="batch-title"
        tone={course.tone ?? null}
        label={t('batchLabel', { code: batch.code })}
        title={course.title}
        facts={
          <>
            {format.days((batch.weekdays ?? []) as Weekday[])},{' '}
            {format.zonedTime(batch.startTime, batch.timezone, batch.startDate)}.{' '}
            {format.dateRange(batch.startDate, batch.endDate)}
          </>
        }
      >
        <Button asChild variant="outline">
          <Link href={`/teach/${code}/practice`}>{t('practiceShort')}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={`/teach/${code}/career`}>{t('career.short')}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={teachDoubtsPath(batch.code)}>
            {waitingDoubts ? t('doubts.shortWaiting', { count: waitingDoubts }) : t('doubts.short')}
          </Link>
        </Button>
      </TeachBand>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-5">
          <TeachCard id="classes" title={t('comingUp')}>
            {comingUp.length === 0 ? (
              <p className="text-ink-soft">{t('noNextClass')}</p>
            ) : (
              <ol className="flex flex-col gap-3">{comingUp.map((s) => row(s, 'next'))}</ol>
            )}
            {sessions.length > 0 && (
              <details className="border-t border-rule">
                <summary className="cursor-pointer py-3 text-sm font-bold">
                  {t('allClasses', { count: sessions.length })}
                </summary>
                <ol className="flex flex-col gap-3">{sessions.map((s) => row(s, 'all'))}</ol>
              </details>
            )}
          </TeachCard>

          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            <section
              aria-labelledby="practice-link"
              className="flex flex-col gap-2 rounded-xl bg-sky-wash p-6"
            >
              <h2 id="practice-link" className={TEACH_CARD_TITLE}>
                {t('practiceTitle')}
              </h2>
              <p className="text-[0.9375rem] leading-[1.55] text-ink-soft">{t('practiceHint')}</p>
              <Link
                href={`/teach/${code}/practice`}
                className="mt-auto pt-2 text-sm font-bold underline underline-offset-4"
              >
                {t('practiceOpen')}
              </Link>
            </section>
            <section
              aria-labelledby="career-link"
              className="flex flex-col gap-2 rounded-xl bg-saffron-wash p-6"
            >
              <h2 id="career-link" className={TEACH_CARD_TITLE}>
                {t('career.linkTitle')}
              </h2>
              <p className="text-[0.9375rem] leading-[1.55] text-ink-soft">
                {t('career.linkHint')}
              </p>
              <Link
                href={`/teach/${code}/career`}
                className="mt-auto pt-2 text-sm font-bold underline underline-offset-4"
              >
                {t('career.linkOpen')}
              </Link>
            </section>
            <section
              aria-labelledby="doubts-link"
              className="flex flex-col gap-2 rounded-xl border border-rule bg-paper-raised p-6 sm:col-span-2 xl:col-span-1"
            >
              <h2 id="doubts-link" className={TEACH_CARD_TITLE}>
                {t('doubts.linkTitle')}
              </h2>
              <p className="text-[0.9375rem] leading-[1.55] text-ink-soft">
                {t('doubts.linkHint')}
              </p>
              <Link
                href={teachDoubtsPath(batch.code)}
                className="mt-auto pt-2 text-sm font-bold underline underline-offset-4"
              >
                {t('doubts.linkOpen')}
              </Link>
            </section>
          </div>

          <TeachCard id="announcements" title={t('announcements')}>
            <div className={ROW}>
              <p className="mb-4 text-sm">{t('announcementHint', { count: students.length })}</p>
              <AnnouncementForm batchId={batch.id} code={batch.code} />
            </div>
            {announcements.length > 0 && (
              <ul className="flex flex-col">
                {announcements.map((a) => (
                  <li
                    key={a.id}
                    className="flex flex-col gap-1 border-t border-rule py-4 first:border-t-0 first:pt-1"
                  >
                    <p className="annot text-xs text-ink-soft">
                      {a.publishedAt
                        ? format.instant(new Date(a.publishedAt), batch.timezone)
                        : t('draft')}
                    </p>
                    <h3 className="font-sans text-[1.0625rem] font-bold tracking-normal">
                      {a.title}
                    </h3>
                    <p className="text-[0.9375rem] leading-[1.55] whitespace-pre-line text-ink-soft">
                      {a.body}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </TeachCard>

          <TeachCard id="materials" title={t('materials')}>
            <div className={ROW}>
              <MaterialForm
                batchId={batch.id}
                code={batch.code}
                modules={(course.modules ?? []).map((m) => m.title)}
              />
            </div>
            {materials.length > 0 && (
              <ul className="flex flex-col">
                {materials.map((m) => (
                  <li
                    key={m.id}
                    className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-rule py-3 first:border-t-0 first:pt-1"
                  >
                    <a
                      href={`/dashboard/materials/${m.id}`}
                      className="font-semibold underline underline-offset-4"
                    >
                      {m.title}
                    </a>
                    <span className="annot text-xs text-ink-soft">
                      {m.module ?? t('general')}
                      {m.batch ? '' : `, ${t('allBatches')}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </TeachCard>
        </div>

        <aside aria-labelledby="learners" className={TEACH_CARD}>
          <h2 id="learners" className={TEACH_CARD_TITLE}>
            {t('learners', { count: students.length })}
          </h2>
          {students.length === 0 ? (
            <p className="text-ink-soft">{t('noLearners')}</p>
          ) : (
            <ul className="flex flex-col">
              {students.map((s) => (
                <li
                  key={s.id}
                  className="flex gap-3 border-t border-rule py-3 first:border-t-0 first:pt-0"
                >
                  <span
                    aria-hidden
                    className="flex size-10 shrink-0 items-center justify-center rounded-full bg-paper font-display text-sm font-bold dark:bg-paper-sunken"
                  >
                    {initials(s.name)}
                  </span>
                  <div className="flex min-w-0 flex-col gap-0.5 text-sm">
                    <p className="text-[0.9375rem] font-bold">
                      {s.name}
                      {s.preferredName && (
                        <span className="font-normal text-ink-soft">
                          {' '}
                          ({t('prefers', { name: s.preferredName })})
                        </span>
                      )}
                    </p>
                    {s.timezone && <p className="text-ink-soft">{s.timezone}</p>}
                    {s.currentWork && <p>{s.currentWork}</p>}
                    {s.aim && (
                      <p>
                        {t(`aim.${s.aim}`)}
                        {s.roles.length ? ` · ${s.roles.join(', ')}` : ''}
                      </p>
                    )}
                    {s.skills && (
                      <p className="text-ink-soft">{t('knows', { skills: s.skills })}</p>
                    )}
                    {s.goals && <p className="text-ink-soft">{t('wants', { goals: s.goals })}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  )
}
