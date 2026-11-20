import config from '@payload-config'
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { Chip } from '@/components/blueprint/chip'
import { Sheet } from '@/components/blueprint/sheet'
import { RichText } from '@/components/content/rich-text'
import { PracticeForm } from '@/components/forms/practice-forms'
import { LearnerHeader } from '@/components/learner/learner-header'
import { PracticeStatus } from '@/components/site/practice-status'
import { ViewerTime } from '@/components/site/viewer-time'
import { createFormat } from '@/i18n/format'
import { requireUser } from '@/modules/accounts/current-user'
import { courseTone } from '@/modules/catalog/programmes'
import { listProgrammes, listSubjects } from '@/modules/catalog/queries'
import { getPracticeUnit, learnerStreak } from '@/modules/learning/practice'
import { practiceReference } from '@/modules/learning/rules'

type Props = PageProps<'/dashboard/[reference]/practice/[unit]'>

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('practice'), robots: { index: false } }
}

/** One class unit for its learner: notes, questions, the answer form, status and feedback. */
export default async function PracticeUnitPage({ params }: Props) {
  const { reference, unit: unitParam } = await params
  const path = `/dashboard/${reference}/practice/${unitParam}`
  const user = await requireUser(path)
  const payload = await getPayload({ config })
  const page = await getPracticeUnit(payload, user, reference, Number(unitParam))
  if (!page) notFound()
  const [t, locale, subjects, programmes, streak] = await Promise.all([
    getTranslations('practice'),
    getLocale(),
    listSubjects(),
    listProgrammes(),
    learnerStreak(payload, user, new Date(), page.batch.timezone),
  ])
  const format = createFormat(locale)
  const { view, batch, course } = page
  const { unit, submission } = view
  const zone = batch.timezone
  const readOnly = view.state === 'submitted' || view.state === 'accepted'
  const answers = Object.fromEntries(
    (submission?.answers ?? []).map((a) => [a.question, a.answer ?? '']),
  )
  const questions = (unit.questions ?? []).map((q, i) => ({ ...q, id: q.id!, n: i + 1 }))

  const tone = courseTone(
    {
      id: course.id,
      tone: course.tone,
      subject: course.subject
        ? typeof course.subject === 'object'
          ? course.subject.id
          : course.subject
        : null,
    },
    programmes,
    subjects,
  )

  return (
    <>
      <LearnerHeader
        crumbs={[
          { href: '/dashboard', label: t('myLearning') },
          { href: `/dashboard/${reference}`, label: course.shortName || course.title },
          { label: t('classPractice', { n: unit.classNumber }) },
        ]}
        bellHref={`/dashboard/${reference}#announcements`}
      />
      <div data-tone={tone} className="mx-auto w-full max-w-4xl">
        <header className="mb-10 space-y-4 rounded-xl bg-tone-wash p-6 sm:p-10">
          <div className="flex flex-wrap items-center gap-3">
            <p className="annot font-bold text-tone-deep">
              {t('classPractice', { n: unit.classNumber })}
            </p>
            <PracticeStatus state={view.state} />
            {submission?.late && <Chip tone="outline">{t('late')}</Chip>}
          </div>
          <h1>{unit.title}</h1>
          <dl className="grid gap-x-10 gap-y-3 sm:grid-cols-2">
            <div>
              <dt className="annot text-ink-soft">{t('opens')}</dt>
              <dd className="font-semibold">{format.instant(new Date(view.opensAt), zone)}</dd>
            </div>
            <div>
              <dt className="annot text-ink-soft">{t('due')}</dt>
              <dd className="font-semibold">
                {format.instant(new Date(view.dueAt), zone)}{' '}
                <ViewerTime instant={view.dueAt} batchTimeZone={zone} label="yourTime" />
              </dd>
            </div>
            <div>
              <dt className="annot text-ink-soft">{t('counts')}</dt>
              <dd className="font-semibold">
                {unit.required === false ? t('optional') : t('required')}
              </dd>
            </div>
            <div>
              <dt className="annot text-ink-soft">{t('completeWhen')}</dt>
              <dd className="font-semibold">{t(`completion.${unit.completion}`)}</dd>
            </div>
          </dl>
        </header>

        {view.state === 'locked' ? (
          <Sheet className="p-6 sm:p-10">
            <p className="text-lede">
              {t('opensLater', {
                n: unit.classNumber,
                when: format.instant(new Date(view.opensAt), zone),
              })}
            </p>
          </Sheet>
        ) : (
          <div className="space-y-10">
            {submission?.reviewedAt && (
              <section
                aria-labelledby="feedback"
                className={`space-y-2 rounded-lg p-6 ${submission.status === 'accepted' ? 'bg-success-wash' : 'bg-saffron-wash'}`}
              >
                <h2 id="feedback" className="text-2xl">
                  {submission.status === 'accepted' ? t('acceptedTitle') : t('feedbackTitle')}
                </h2>
                {submission.feedback && (
                  <p className="measure whitespace-pre-line">{submission.feedback}</p>
                )}
                <p className="annot text-ink-soft">
                  {format.instant(new Date(submission.reviewedAt), user.timezone || zone)}
                </p>
              </section>
            )}

            {submission?.submittedAt && (
              <div className="space-y-1">
                <p className="font-semibold" data-testid="practice-confirmation">
                  {t('submittedLine', {
                    reference: practiceReference(submission.id),
                    when: format.instant(new Date(submission.submittedAt), user.timezone || zone),
                  })}
                </p>
                {streak.today && (
                  <p data-testid="streak-message">
                    {streak.current === 1
                      ? t('streakStarted')
                      : t('streakDays', { count: streak.current })}
                  </p>
                )}
              </div>
            )}

            {unit.notes && (
              <section aria-labelledby="notes" className="space-y-4">
                <h2 id="notes" className="text-[2rem]">
                  {t('notes')}
                </h2>
                <RichText data={unit.notes as SerializedEditorState} />
              </section>
            )}

            {questions.length > 0 && (
              <section aria-labelledby="questions" className="space-y-4">
                <h2 id="questions" className="text-[2rem]">
                  {t('questions')}
                </h2>
                <ol className="space-y-6">
                  {questions.map((q) => (
                    <li key={q.id} className="space-y-2 border-t border-rule pt-4">
                      <p className="annot text-ink-soft">{t('questionNumber', { n: q.n })}</p>
                      <p className="measure font-semibold whitespace-pre-line">{q.prompt}</p>
                      {q.example && (
                        <div>
                          <p className="annot text-ink-soft">{t('example')}</p>
                          <pre className="mt-1 overflow-x-auto rounded-md bg-paper-sunken p-3 text-sm whitespace-pre-wrap">
                            {q.example}
                          </pre>
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <section aria-labelledby="your-work" className="space-y-4">
              <h2 id="your-work" className="text-[2rem]">
                {t('yourWork')}
              </h2>
              {readOnly ? (
                <Sheet className="space-y-5 p-6">
                  {questions.map((q) => (
                    <div key={q.id}>
                      <p className="annot text-ink-soft">{t('answerTo', { n: q.n })}</p>
                      <p className="whitespace-pre-line">{answers[q.id] || t('noAnswer')}</p>
                    </div>
                  ))}
                  {submission?.link && (
                    <p>
                      <span className="annot block text-ink-soft">{t('linkLabel')}</span>
                      <a
                        href={submission.link}
                        className="font-semibold break-all underline"
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        {submission.link}
                      </a>
                    </p>
                  )}
                  <p className="text-sm text-ink-soft">
                    {view.state === 'accepted' ? t('acceptedNote') : t('awaitingNote')}
                  </p>
                </Sheet>
              ) : (
                <Sheet className="p-6 sm:p-8">
                  <PracticeForm
                    reference={reference}
                    unitId={unit.id}
                    answerFormat={unit.answerFormat}
                    questions={questions.map((q) => ({
                      id: q.id,
                      label: t('answerTo', { n: q.n }),
                    }))}
                    answers={answers}
                    link={submission?.link ?? ''}
                  />
                </Sheet>
              )}
            </section>
          </div>
        )}
      </div>
    </>
  )
}
