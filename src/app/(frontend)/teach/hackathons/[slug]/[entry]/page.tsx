import config from '@payload-config'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { hasRole } from '@/access/roles'
import { ResultForm, ScoreForm } from '@/components/forms/hackathon-forms'
import { Crumbs } from '@/components/site/page-hero'
import { ROW, TEACH_PAGE, TeachBand, TeachCard } from '@/components/teach/parts'
import { createFormat } from '@/i18n/format'
import { cn } from '@/lib/utils'
import { requireUser } from '@/modules/accounts/current-user'
import { entryReference } from '@/modules/hackathons/rules'
import { entryForReview } from '@/modules/hackathons/service'

type Props = PageProps<'/teach/hackathons/[slug]/[entry]'>

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('teachHackathons'), robots: { index: false } }
}

/** One entry: the answers, the scoring form and (staff) the result. */
export default async function ReviewEntryPage({ params }: Props) {
  const { slug, entry: entryParam } = await params
  const user = await requireUser(`/teach/hackathons/${slug}/${entryParam}`)
  const payload = await getPayload({ config })
  const found = await entryForReview(payload, user, Number(entryParam))
  if (!found || found.event.slug !== slug) notFound()
  const [t, th, locale] = await Promise.all([
    getTranslations('teach.hackathons'),
    getTranslations('hackathons'),
    getLocale(),
  ])
  const format = createFormat(locale)
  const { event, phase, entry, learner } = found
  const answers = new Map((entry.answers ?? []).map((a) => [a.question, a.answer ?? '']))
  const scores = Object.fromEntries((entry.scores ?? []).map((s) => [s.criterion, s.score]))
  const staff = hasRole(user, 'admin', 'staff')

  return (
    <div className={TEACH_PAGE}>
      <Crumbs
        label={t('breadcrumb')}
        items={[
          { label: t('teaching'), href: '/teach' },
          { label: t('title'), href: '/teach/hackathons' },
          { label: event.title, href: `/teach/hackathons/${slug}` },
          { label: entryReference(entry.id) },
        ]}
      />
      <TeachBand
        id="entry-title"
        label={`${entryReference(entry.id)}, ${th(`entryState.${entry.status}`)}`}
        title={learner.name}
        facts={
          <>
            {entry.submittedAt && (
              <p>
                {t('submittedAt', {
                  when: format.instant(new Date(entry.submittedAt), event.timezone),
                  count: entry.submissionCount ?? 1,
                })}
              </p>
            )}
            <p>{entry.showName ? t('consentYes') : t('consentNo')}</p>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-start">
        <TeachCard id="answers" title={t('answersTitle')}>
          <ol className="flex flex-col gap-3">
            {(event.questions ?? []).map((q, i) => (
              <li key={q.id} className={cn(ROW, 'flex flex-col gap-1')}>
                <p className="annot text-xs text-ink-soft">{th('questionNumber', { n: i + 1 })}</p>
                <p className="font-semibold whitespace-pre-line">{q.prompt}</p>
                <p className="pt-2 leading-[1.6] whitespace-pre-line">
                  {answers.get(q.id!) || t('noAnswer')}
                </p>
              </li>
            ))}
          </ol>
          {entry.link && (
            <p>
              <span className="annot block text-xs text-ink-soft">{th('linkLabel')}</span>
              <a
                href={entry.link}
                className="font-semibold break-all underline underline-offset-4"
                rel="noopener noreferrer"
                target="_blank"
              >
                {entry.link}
              </a>
            </p>
          )}
        </TeachCard>

        <div className="flex min-w-0 flex-col gap-5">
          <TeachCard id="scores" title={t('scoresTitle')}>
            {phase === 'review' && (entry.status === 'submitted' || entry.status === 'reviewed') ? (
              <ScoreForm
                entryId={entry.id}
                slug={slug}
                criteria={(event.criteria ?? []).map((c) => ({
                  name: c.name,
                  weight: c.weight,
                  description: c.description ?? null,
                }))}
                scores={scores}
                feedback={entry.feedback ?? ''}
              />
            ) : entry.totalScore !== null && entry.totalScore !== undefined ? (
              <p>{t('totalLine', { total: entry.totalScore })}</p>
            ) : (
              <p className="text-ink-soft">
                {phase === 'active' || phase === 'upcoming' ? t('scoreAfter') : t('notSubmitted')}
              </p>
            )}
          </TeachCard>

          {staff && entry.status === 'reviewed' && (
            <TeachCard id="result" title={t('resultTitle')}>
              <ResultForm
                entryId={entry.id}
                slug={slug}
                rank={entry.rank ?? null}
                award={entry.award ?? ''}
                summary={entry.publicSummary ?? ''}
                correction={!!event.resultsPublishedAt}
              />
            </TeachCard>
          )}
        </div>
      </div>
    </div>
  )
}
