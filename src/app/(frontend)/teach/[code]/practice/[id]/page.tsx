import config from '@payload-config'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { Chip } from '@/components/blueprint/chip'
import { ReviewForm } from '@/components/forms/practice-forms'
import { Crumbs } from '@/components/site/page-hero'
import { PracticeStatus } from '@/components/site/practice-status'
import { ROW, TEACH_PAGE, TeachBand, TeachCard } from '@/components/teach/parts'
import { createFormat } from '@/i18n/format'
import { cn } from '@/lib/utils'
import { requireUser } from '@/modules/accounts/current-user'
import { submissionForReview } from '@/modules/learning/practice'
import { practiceReference } from '@/modules/learning/rules'

type Props = PageProps<'/teach/[code]/practice/[id]'>

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('teachPractice'), robots: { index: false } }
}

/** One learner's submitted practice, with the review form while it waits for review. */
export default async function ReviewPracticePage({ params }: Props) {
  const { code, id } = await params
  const user = await requireUser(`/teach/${code}/practice/${id}`)
  const payload = await getPayload({ config })
  const found = await submissionForReview(payload, user, Number(id))
  if (!found || found.batch.code.toLowerCase() !== code.toLowerCase()) notFound()
  const [t, tp, locale] = await Promise.all([
    getTranslations('teach.practice'),
    getTranslations('practice'),
    getLocale(),
  ])
  const format = createFormat(locale)
  const { submission, unit, learner, batch } = found
  const zone = batch.timezone
  const answers = new Map((submission.answers ?? []).map((a) => [a.question, a.answer ?? '']))
  const state = submission.status as 'draft' | 'submitted' | 'accepted' | 'changes_requested'

  return (
    <div className={TEACH_PAGE}>
      <Crumbs
        label={t('breadcrumb')}
        items={[
          { label: t('teaching'), href: '/teach' },
          { label: batch.code, href: `/teach/${code}` },
          { label: t('title'), href: `/teach/${code}/practice` },
          { label: practiceReference(submission.id) },
        ]}
      />
      <TeachBand
        id="submission-title"
        label={
          <>
            <span className="annot text-xs text-yellow">{practiceReference(submission.id)}</span>
            <PracticeStatus state={state} />
            {submission.late && <Chip tone="outline">{t('late')}</Chip>}
          </>
        }
        title={learner.name}
        facts={
          <>
            <p className="font-semibold text-ink">
              {t('unitName', { n: unit.classNumber, title: unit.title })}
            </p>
            {submission.submittedAt && (
              <p>
                {t('submittedAt', {
                  when: format.instant(new Date(submission.submittedAt), zone),
                })}
              </p>
            )}
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-start">
        <TeachCard id="answers" title={t('answersTitle')}>
          <ol className="flex flex-col gap-3">
            {(unit.questions ?? []).map((q, i) => (
              <li key={q.id} className={cn(ROW, 'flex flex-col gap-1')}>
                <p className="annot text-xs text-ink-soft">{tp('questionNumber', { n: i + 1 })}</p>
                <p className="font-semibold whitespace-pre-line">{q.prompt}</p>
                <p className="pt-2 leading-[1.6] whitespace-pre-line">
                  {answers.get(q.id!) || tp('noAnswer')}
                </p>
              </li>
            ))}
          </ol>
          {submission.link && (
            <p>
              <span className="annot block text-xs text-ink-soft">{tp('linkLabel')}</span>
              <a
                href={submission.link}
                className="font-semibold break-all underline underline-offset-4"
                rel="noopener noreferrer"
                target="_blank"
              >
                {submission.link}
              </a>
            </p>
          )}
        </TeachCard>

        <div className="flex min-w-0 flex-col gap-5">
          {submission.feedback && submission.reviewedAt && (
            <TeachCard id="given" title={t('feedbackGiven')}>
              <p className="leading-[1.6] whitespace-pre-line">{submission.feedback}</p>
              <p className="annot text-xs text-ink-soft">
                {format.instant(new Date(submission.reviewedAt), zone)}
              </p>
            </TeachCard>
          )}

          {state === 'submitted' ? (
            <TeachCard id="review-heading" title={t('reviewTitle')}>
              <ReviewForm submissionId={submission.id} code={batch.code} />
            </TeachCard>
          ) : (
            <p role="status" className="rounded-xl bg-success-wash p-5 font-semibold">
              {t(`after.${state}`)}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
