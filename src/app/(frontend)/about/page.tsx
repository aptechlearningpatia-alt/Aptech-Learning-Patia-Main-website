import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'

import { storyInitials } from '@/components/site/story-note'
import { Button } from '@/components/ui/button'
import { createFormat } from '@/i18n/format'
import type { Weekday } from '@/lib/time'
import { cn } from '@/lib/utils'
import { LEVELS } from '@/modules/catalog/programmes'
import {
  getSiteSettings,
  listBatchTimings,
  listProgrammeMentors,
  listProgrammes,
} from '@/modules/catalog/queries'
import { contactLinks } from '@/components/site/contact-links'
import { MarkedText } from '@/components/site/marked-text'
import { written } from '@/modules/content/page-content'
import { getPageContent } from '@/modules/content/queries'

export async function generateMetadata(): Promise<Metadata> {
  const [t, settings] = await Promise.all([getTranslations('about'), getSiteSettings()])
  return {
    title: t('metaTitle', { name: settings.instituteName }),
    description: t('metaDescription', { name: settings.instituteName }),
    alternates: { canonical: '/about' },
  }
}

const BELIEFS = ['work', 'build', 'feedback', 'ready'] as const

/** The board's card looks for the week: a black band, a white card and the yellow weekend. */
const WEEK_LOOKS = {
  black: { card: 'on-black border-black bg-paper dark:border-rule', sub: 'text-ink/80' },
  white: { card: 'border-rule bg-paper-raised', sub: 'text-ink-soft' },
  yellow: { card: 'border-yellow bg-yellow text-black', sub: 'text-black/75' },
} as const

type WeekKey = Extract<Weekday, 'mon' | 'tue' | 'wed' | 'thu' | 'fri'> | 'weekend'

/** A typical week, in the board's order: live classes on the Weekday batch's class days. */
const WEEK: { key: WeekKey; look: keyof typeof WEEK_LOOKS; live: boolean }[] = [
  { key: 'mon', look: 'black', live: true },
  { key: 'tue', look: 'white', live: false },
  { key: 'wed', look: 'black', live: true },
  { key: 'thu', look: 'white', live: false },
  { key: 'fri', look: 'black', live: true },
  { key: 'weekend', look: 'yellow', live: false },
]

const PROMISES = ['numbers', 'stories', 'fees', 'jobs'] as const

/** The marked words of the title: a yellow block. */
const TITLE_MARK = 'inline-block rounded-xl bg-yellow px-[0.12em] text-black'

/** The boards wrap headings and text plainly (the site's default balances headings). */
const PLAIN_WRAP = 'block [&_:is(h1,h2,h3,p)]:text-wrap'

/**
 * About ("About" board, M31; replaces the staff-edited About page): why we
 * exist with the programmes, levels and batch types from live data, four
 * beliefs, a typical week (the Weekday batch's real days and times; no
 * timetable), the transparency promise, the mentors and the way to an
 * advisor. No figures, prices or promises.
 */
export default async function AboutPage() {
  const [content, programmes, timings, mentors, settings, locale, t, tl, tn] = await Promise.all([
    getPageContent(),
    listProgrammes(),
    listBatchTimings(),
    listProgrammeMentors(),
    getSiteSettings(),
    getLocale(),
    getTranslations('about'),
    getTranslations('labels'),
    getTranslations('nav'),
  ])
  const format = createFormat(locale)
  const name = settings.instituteName
  const separator = t('separator')
  const about = content.about
  const showPromise = about?.promise?.show !== false
  const title = written(about?.title)
  const beliefs = about?.beliefs?.items?.length
    ? about.beliefs.items.map((item, i) => ({
        key: item.id ?? String(i),
        title: item.title,
        body: item.body,
      }))
    : BELIEFS.map((key) => ({
        key,
        title: t(`beliefs.items.${key}.title`),
        body: t(`beliefs.items.${key}.body`),
      }))
  const promises = about?.promise?.items?.length
    ? about.promise.items.map((item, i) => ({ key: item.id ?? String(i), text: item.text }))
    : PROMISES.map((key) => ({ key, text: t(`promise.items.${key}`) }))

  const levels = LEVELS.filter((level) => programmes.some((p) => p.levels.includes(level)))
  const facts = [
    { key: 'programmes' as const, items: programmes.map((p) => p.shortName) },
    { key: 'levels' as const, items: levels.map((level) => tl(`level.${level}`)) },
    { key: 'batches' as const, items: timings.map((row) => tl(`batchType.${row.batchType}`)) },
  ].filter((fact) => fact.items.length > 0)

  const weekday = timings.find((row) => row.batchType === 'weekday')
  const others = timings.filter((row) => row !== weekday)
  const when = (row: (typeof timings)[number]) => ({
    days: format.days(row.weekdays),
    time: format.zonedTimeRange(row.startTime, row.durationMinutes, row.timezone, row.startDate),
  })
  const weekLede = weekday
    ? [
        t('week.ledeShown', { type: tl('batchType.weekday'), ...when(weekday) }),
        others.length > 0 &&
          t('week.ledeOthers', {
            batches: format.list(
              others.map((row, i) =>
                t(i === 0 ? 'week.firstOtherBatch' : 'week.otherBatch', {
                  type: tl(`batchType.${row.batchType}`),
                  ...when(row),
                }),
              ),
            ),
            count: others.length,
          }),
      ]
        .filter(Boolean)
        .join(' ')
    : t('week.ledeAll')
  const dayLabel = (key: WeekKey, live: boolean) => {
    if (key === 'weekend') return t('week.weekend')
    const day = format.weekdayName(key)
    return live && weekday?.weekdays.includes(key)
      ? t('week.dayTime', {
          day,
          time: format.shortTimeRange(weekday.startTime, weekday.durationMinutes),
        })
      : day
  }

  return (
    <div className={PLAIN_WRAP}>
      <section aria-labelledby="about-title" className="pt-24 pb-18">
        <div className="container-page flex flex-col gap-6 motion-safe:animate-rise">
          <p className="annot text-ink-soft">{t('hero.label', { name })}</p>
          <h1 id="about-title" className="max-w-[68.75rem] text-h1 leading-[1.15]">
            {title ? (
              <MarkedText text={title} markClass={TITLE_MARK} />
            ) : (
              t.rich('hero.title', {
                mark: (chunks) => <span className={TITLE_MARK}>{chunks}</span>,
              })
            )}
          </h1>
          {facts.length > 0 && (
            <dl
              aria-label={t('hero.factsLabel')}
              className="flex flex-wrap gap-x-8 gap-y-3 pt-3 text-[0.9375rem]"
            >
              {facts.map((fact) => (
                <div key={fact.key} className="flex flex-wrap items-baseline gap-2.5">
                  <dt className="annot text-ink-soft">{t(`hero.${fact.key}`)}</dt>
                  <dd className="font-semibold">{fact.items.join(separator)}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>

      {about?.beliefs?.show !== false && (
        <section
          aria-labelledby="beliefs-title"
          className="on-black border-y border-transparent bg-paper bg-[radial-gradient(40%_60%_at_100%_0%,color-mix(in_srgb,var(--yellow)_16%,transparent),transparent_70%)] py-24 dark:border-rule"
        >
          <div className="container-page flex flex-col gap-10">
            <div className="flex max-w-[47.5rem] flex-col gap-3">
              <p className="annot text-yellow">{t('beliefs.label')}</p>
              <h2 id="beliefs-title" className="text-h2 leading-[1.15]">
                {written(about?.beliefs?.title) ?? t('beliefs.title')}
              </h2>
            </div>
            <ol className="grid [grid-template-columns:repeat(auto-fit,minmax(min(100%,16.25rem),1fr))] gap-4">
              {beliefs.map((belief, i) => (
                <li
                  key={belief.key}
                  className="flex flex-col gap-3 rounded-3xl border border-ink/10 bg-paper-raised p-[1.625rem]"
                >
                  <span
                    aria-hidden
                    className="font-display text-[2.75rem] leading-none font-bold tracking-[-0.02em] text-yellow"
                  >
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <h3 className="text-[1.375rem] leading-[1.15] tracking-[-0.02em]">
                    {belief.title}
                  </h3>
                  <p className="text-[0.9375rem] leading-[1.6] text-ink/80">{belief.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {about?.week?.show !== false && (
        <section aria-labelledby="week-title" className="py-24">
          <div className="container-page flex flex-col gap-8">
            <div className="flex max-w-[51.25rem] flex-col gap-3">
              <p className="annot text-ink-soft">{t('week.label')}</p>
              <h2 id="week-title" className="text-h2 leading-[1.15]">
                {t('week.title', { name })}
              </h2>
              <p className="leading-[1.6] text-ink-soft">{weekLede}</p>
            </div>
            <ol className="grid [grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-2.5">
              {WEEK.map(({ key, look, live }) => {
                const style = WEEK_LOOKS[look]
                return (
                  <li
                    key={key}
                    className={cn(
                      'flex min-h-[12.5rem] flex-col gap-2.5 rounded-[1.375rem] border p-5',
                      style.card,
                    )}
                  >
                    <p className={cn('annot', style.sub)}>{dayLabel(key, live)}</p>
                    <h3 className="text-xl leading-[1.15] tracking-[-0.02em]">
                      {t(`week.items.${key}.title`)}
                    </h3>
                    <p className={cn('text-sm leading-normal', style.sub)}>
                      {t(`week.items.${key}.body`)}
                    </p>
                  </li>
                )
              })}
            </ol>
          </div>
        </section>
      )}

      <section aria-labelledby={showPromise ? 'promise-title' : 'about-mentors'} className="pb-24">
        <div className="container-page flex flex-wrap gap-4">
          {showPromise && (
            <div className="flex flex-[1_1_26.25rem] flex-col gap-3.5 rounded-[1.75rem] bg-yellow p-8 text-black">
              <p className="annot">{t('promise.label')}</p>
              <h2 id="promise-title" className="text-[1.875rem] leading-[1.1]">
                {written(about?.promise?.title) ?? t('promise.title')}
              </h2>
              <ul className="flex list-disc flex-col gap-2 pl-5 leading-normal">
                {promises.map((promise) => (
                  <li key={promise.key}>{promise.text}</li>
                ))}
              </ul>
            </div>
          )}
          {mentors.length > 0 && (
            <div className="flex min-w-0 flex-[2_1_35rem] flex-col gap-4 rounded-[1.75rem] border border-rule bg-paper-raised p-8">
              <h2 id="about-mentors" className="annot text-ink-soft">
                {t('mentors.label')}
              </h2>
              <ul className="grid [grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-3.5">
                {mentors.map((mentor) => (
                  <li key={mentor.id} className="flex flex-col gap-2">
                    <span
                      data-tone={mentor.programme.tone}
                      className="relative block aspect-square overflow-hidden rounded-[1.25rem] bg-tone-wash"
                    >
                      {mentor.photo ? (
                        <Image
                          src={mentor.photo.url}
                          alt=""
                          fill
                          sizes="(min-width: 1024px) 13rem, 50vw"
                          className="object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden
                          className="flex size-full items-center justify-center font-display text-5xl font-bold text-tone-deep"
                        >
                          {storyInitials(mentor.name)}
                        </span>
                      )}
                    </span>
                    <h3 className="font-sans text-base font-bold tracking-normal">{mentor.name}</h3>
                    <p className="text-[0.8125rem] leading-[1.45] text-ink-soft">
                      {mentor.years != null
                        ? t('mentors.years', { role: mentor.headline, years: mentor.years })
                        : mentor.headline}
                    </p>
                    <p className="flex items-center gap-[0.4375rem] text-[0.8125rem] font-semibold">
                      <span
                        aria-hidden
                        data-tone={mentor.programme.tone}
                        className="size-[0.5625rem] shrink-0 rounded-full bg-tone"
                      />
                      {mentor.programme.title}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="about-cta-title" className="pb-24">
        <div className="container-page">
          <div className="on-black flex flex-wrap items-center justify-between gap-5 rounded-[1.75rem] border border-black bg-paper p-[clamp(1.5rem,3vw,2.25rem)] dark:border-rule">
            <h2 id="about-cta-title" className="text-title leading-[1.15]">
              {t('cta.title')}
            </h2>
            <div className="flex flex-wrap gap-2.5">
              <Button asChild size="lg" variant="accent">
                <Link href={contactLinks.advisor()}>{tn('advisor')}</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="border-ink/40">
                <Link href="/programmes">{t('cta.explore')}</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
