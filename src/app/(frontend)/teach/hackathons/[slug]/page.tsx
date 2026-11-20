import config from '@payload-config'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { hasRole } from '@/access/roles'
import { PublishForm } from '@/components/forms/hackathon-forms'
import { PhaseChip } from '@/components/site/hackathon-card'
import { Crumbs } from '@/components/site/page-hero'
import {
  ROW,
  TABLE_HEAD,
  TEACH_CARD,
  TEACH_PAGE,
  TeachBand,
  TeachCard,
} from '@/components/teach/parts'
import { Button } from '@/components/ui/button'
import { createFormat } from '@/i18n/format'
import { cn } from '@/lib/utils'
import { requireUser } from '@/modules/accounts/current-user'
import { ENTRY_STATUSES, initials } from '@/modules/hackathons/rules'
import { hackathonForReview } from '@/modules/hackathons/service'

type Props = PageProps<'/teach/hackathons/[slug]'>

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('teachHackathons'), robots: { index: false } }
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/** One event's entries for its reviewers; staff also preview and publish the results here. */
export default async function TeachHackathonPage({ params, searchParams }: Props) {
  const { slug } = await params
  const query = await searchParams
  const q = first(query.q) ?? ''
  const status = ENTRY_STATUSES.find((s) => s === first(query.status)) ?? ''
  const user = await requireUser(`/teach/hackathons/${slug}`)
  const payload = await getPayload({ config })
  const review = await hackathonForReview(payload, user, slug, { q, status })
  if (!review) notFound()
  const [t, th, locale] = await Promise.all([
    getTranslations('teach.hackathons'),
    getTranslations('hackathons'),
    getLocale(),
  ])
  const format = createFormat(locale)
  const { event, phase, entries } = review
  const staff = hasRole(user, 'admin', 'staff')
  const ranked = entries.filter((e) => e.entry.rank).sort((a, b) => a.entry.rank! - b.entry.rank!)

  return (
    <div className={TEACH_PAGE}>
      <Crumbs
        label={t('breadcrumb')}
        items={[
          { label: t('teaching'), href: '/teach' },
          { label: t('title'), href: '/teach/hackathons' },
          { label: event.title },
        ]}
      />
      <TeachBand
        id="event-title"
        label={<PhaseChip phase={phase} />}
        title={event.title}
        facts={
          <>
            {t('deadline', { when: format.instant(new Date(event.closesAt), event.timezone) })}
            {phase === 'active' || phase === 'upcoming' ? `. ${t('scoreAfter')}` : ''}
          </>
        }
      />

      <form
        role="search"
        className={cn(TEACH_CARD, 'flex-row flex-wrap items-end gap-3')}
        action={`/teach/hackathons/${slug}`}
      >
        <div className="flex min-w-0 flex-[1_1_16rem] flex-col gap-1.5">
          <label htmlFor="entries-q" className="text-sm font-semibold">
            {t('searchLearner')}
          </label>
          <input
            id="entries-q"
            name="q"
            type="search"
            defaultValue={q}
            maxLength={100}
            className="h-11 w-full rounded-md border border-rule-strong bg-paper-raised px-3"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="entries-status" className="text-sm font-semibold">
            {t('statusLabel')}
          </label>
          <select
            id="entries-status"
            name="status"
            defaultValue={status}
            className="h-11 rounded-md border border-rule-strong bg-paper-raised px-3 font-semibold"
          >
            <option value="">{t('allStatuses')}</option>
            {ENTRY_STATUSES.map((s) => (
              <option key={s} value={s}>
                {th(`entryState.${s}`)}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" variant="outline">
          {t('filter')}
        </Button>
      </form>

      <TeachCard id="entries" title={t('entries', { count: entries.length })}>
        {entries.length === 0 ? (
          <p className="text-ink-soft">{t('noEntries')}</p>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <caption className="sr-only">{t('entries', { count: entries.length })}</caption>
              <thead className={TABLE_HEAD}>
                <tr>
                  <th scope="col" className="py-2 pr-4">
                    {t('learner')}
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    {t('statusLabel')}
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    {t('total')}
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    {t('rank')}
                  </th>
                  <th scope="col" className="py-2">
                    <span className="sr-only">{t('open')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {entries.map(({ entry, learner }) => (
                  <tr key={entry.id} className="border-t border-rule">
                    <th scope="row" className="py-3 pr-4 text-[0.9375rem] font-bold">
                      {learner.name}
                    </th>
                    <td className="py-3 pr-4">{th(`entryState.${entry.status}`)}</td>
                    <td className="py-3 pr-4 tabular-nums">{entry.totalScore ?? '–'}</td>
                    <td className="py-3 pr-4">
                      {entry.rank ? `${entry.rank}${entry.award ? `, ${entry.award}` : ''}` : '–'}
                    </td>
                    <td className="py-3">
                      <Link
                        href={`/teach/hackathons/${slug}/${entry.id}`}
                        className="font-bold underline underline-offset-4"
                      >
                        {t('openEntry', { name: learner.name })}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </TeachCard>

      {staff && (
        <TeachCard
          id="results-preview"
          title={event.resultsPublishedAt ? t('publishedResults') : t('previewTitle')}
        >
          {event.resultsPublishedAt ? (
            <p role="status" className="font-semibold">
              {t('publishedOn', {
                when: format.instant(new Date(event.resultsPublishedAt), event.timezone),
              })}
            </p>
          ) : (
            <p className="text-[0.9375rem] leading-[1.55] text-ink-soft">{t('previewHint')}</p>
          )}
          {ranked.length === 0 ? (
            <p className="text-ink-soft">{t('noRanked')}</p>
          ) : (
            <ol className="grid gap-3 sm:grid-cols-2">
              {ranked.map(({ entry, learner }) => (
                <li key={entry.id} className={cn(ROW, 'flex flex-col gap-1')}>
                  <p className="annot text-xs font-bold">
                    {th('rankLine', { rank: entry.rank! })}
                    {entry.award ? `, ${entry.award}` : ''}
                  </p>
                  <p className="text-lg font-bold">
                    {entry.showName ? learner.name : initials(learner.name)}
                  </p>
                  <p className="text-sm text-ink-soft">
                    {entry.publicSummary || t('summaryMissing')}
                  </p>
                </li>
              ))}
            </ol>
          )}
          {!event.resultsPublishedAt && phase === 'review' && (
            <div className={cn(ROW, 'flex flex-col gap-3')}>
              <p className="text-sm">{t('publishHint')}</p>
              <PublishForm hackathonId={event.id} slug={slug} />
            </div>
          )}
        </TeachCard>
      )}
    </div>
  )
}
