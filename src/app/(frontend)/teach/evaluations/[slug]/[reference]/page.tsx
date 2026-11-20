import config from '@payload-config'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { hasRole } from '@/access/roles'
import { Chip } from '@/components/blueprint/chip'
import { DecisionForm, MarkForm } from '@/components/evaluation/staff-forms'
import { Crumbs } from '@/components/site/page-hero'
import { ROW, TEACH_PAGE, TeachBand, TeachCard } from '@/components/teach/parts'
import { createFormat } from '@/i18n/format'
import { DEFAULT_TIMEZONE } from '@/lib/time'
import { cn } from '@/lib/utils'
import { homeFor, requireUser } from '@/modules/accounts/current-user'
import { bandLevel } from '@/modules/evaluations/rules'
import { attemptForStaff } from '@/modules/evaluations/service'
import type { Opportunity } from '@/payload-types'

type Props = PageProps<'/teach/evaluations/[slug]/[reference]'>

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('teachEvaluations'), robots: { index: false } }
}

/** Staff: one candidate's answers (with the correct options and marking guides), marks and decision. */
export default async function TeachAttemptPage({ params }: Props) {
  const { slug, reference } = await params
  const user = await requireUser(`/teach/evaluations/${slug}/${reference}`)
  if (!hasRole(user, 'admin', 'staff')) redirect(homeFor(user.role))
  const found = await attemptForStaff(await getPayload({ config }), slug, reference)
  if (!found) notFound()
  const [t, te, locale] = await Promise.all([
    getTranslations('teach.evaluations'),
    getTranslations('evaluation'),
    getLocale(),
  ])
  const format = createFormat(locale)
  const { test, attempt, candidate, toMark } = found
  const answers = new Map((attempt.answers ?? []).map((a) => [a.question, a]))
  const marks = Object.fromEntries((attempt.writtenMarks ?? []).map((m) => [m.question, m.marks]))
  const numbered = (test.questions ?? []).map((q, i) => ({ ...q, id: q.id!, n: i + 1 }))
  const opening =
    typeof test.opportunity === 'object' ? (test.opportunity as Opportunity | null) : null
  const autoLevel = bandLevel(
    (test.bands ?? []).map((b) => ({ fromPercent: b.fromPercent, level: b.level })),
    attempt.percent ?? 0,
  )

  return (
    <div className={TEACH_PAGE}>
      <Crumbs
        label={t('breadcrumb')}
        items={[
          { label: t('teaching'), href: '/teach' },
          { label: t('title'), href: '/teach/evaluations' },
          { label: test.title, href: `/teach/evaluations/${slug}` },
          { label: attempt.reference },
        ]}
      />
      <TeachBand
        id="attempt-title"
        label={`${attempt.reference}, ${te(`state.${attempt.status}`)}`}
        title={candidate?.name ?? t('notSignedIn')}
        facts={
          <>
            {candidate && <p>{candidate.email}</p>}
            {candidate?.background?.qualification && (
              <p>
                {[
                  candidate.background.qualification,
                  candidate.background.passingYear,
                  candidate.background.currentWork,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
            {attempt.submittedAt && (
              <p>
                {t('submittedAt', {
                  when: format.instant(
                    new Date(attempt.submittedAt),
                    user.timezone || DEFAULT_TIMEZONE,
                  ),
                })}
              </p>
            )}
            <p>
              {attempt.status === 'scored'
                ? t('scoreCell', {
                    score: attempt.totalScore ?? 0,
                    max: attempt.maxScore,
                    percent: attempt.percent ?? 0,
                  })
                : t('mcqCell', { score: attempt.mcqScore ?? 0 })}
            </p>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-start">
        <TeachCard id="answers" title={t('answersTitle')}>
          <ol className="flex flex-col gap-3">
            {numbered.map((q) => {
              const answer = answers.get(q.id)
              const chosen = (q.options ?? []).find((o) => o.id === answer?.choice)
              return (
                <li key={q.id} className={cn(ROW, 'flex flex-col gap-2')}>
                  <p className="annot text-xs text-ink-soft">
                    {te('questionMeta', { n: q.n, points: q.points, kind: q.kind })}
                  </p>
                  <p className="font-semibold whitespace-pre-line">{q.prompt}</p>
                  {q.kind === 'mcq' ? (
                    <ul className="flex flex-col gap-1 text-sm">
                      {(q.options ?? []).map((o) => (
                        <li key={o.id} className="flex flex-wrap items-center gap-2">
                          <span className={o.id === chosen?.id ? 'font-bold' : ''}>{o.text}</span>
                          {o.correct && <Chip tone="success">{t('correctOption')}</Chip>}
                          {o.id === chosen?.id && (
                            <Chip tone={o.correct ? 'solid' : 'danger'}>{t('theirChoice')}</Chip>
                          )}
                        </li>
                      ))}
                      {!chosen && <li className="text-ink-soft">{t('noAnswer')}</li>}
                    </ul>
                  ) : (
                    <>
                      <p className="leading-[1.6] whitespace-pre-line">
                        {answer?.text || t('noAnswer')}
                      </p>
                      {q.guidance && (
                        <p className="rounded-md bg-paper-raised p-3 text-sm">
                          <span className="font-bold">{t('guidance')} </span>
                          {q.guidance}
                        </p>
                      )}
                    </>
                  )}
                </li>
              )
            })}
          </ol>
        </TeachCard>

        <div className="flex min-w-0 flex-col gap-5">
          {toMark.length > 0 && (
            <TeachCard id="marks" title={t('marksTitle')}>
              <MarkForm
                slug={slug}
                reference={attempt.reference}
                questions={numbered
                  .filter((q) => toMark.includes(q.id))
                  .map((q) => ({ id: q.id, n: q.n, points: q.points }))}
                marks={marks}
              />
            </TeachCard>
          )}
          <TeachCard id="decision" title={t('decisionTitle')}>
            {attempt.status === 'scored' ? (
              <DecisionForm
                slug={slug}
                reference={attempt.reference}
                role={test.role}
                readiness={attempt.readiness ?? null}
                note={attempt.readinessNote ?? ''}
                level={attempt.recommendedLevel ?? null}
                levelSetBy={attempt.levelSetBy ?? null}
                autoLevel={autoLevel}
                opening={
                  opening
                    ? t('openingName', { title: opening.title, organisation: opening.organisation })
                    : null
                }
                shortlisted={!!attempt.shortlisted}
                staffNote={attempt.staffNote ?? ''}
              />
            ) : (
              <p className="text-ink-soft">{t('decideAfterMarks')}</p>
            )}
          </TeachCard>
        </div>
      </div>
    </div>
  )
}
