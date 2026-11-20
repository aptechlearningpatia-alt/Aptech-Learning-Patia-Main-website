'use client'

import { useTranslations } from 'next-intl'
import { useActionState } from 'react'

import {
  correctCompletionAction,
  type PracticeFormState,
  type ReviewFormState,
  reviewPracticeAction,
  savePracticeAction,
} from '@/app/(frontend)/actions/practice'
import { Button } from '@/components/ui/button'

import { FormAlert, FormNotice, SelectField, TextAreaField, TextField } from './fields'

const textareaClass =
  'w-full rounded-md border border-input bg-card px-3 py-2 text-body text-foreground transition-[border-color] duration-150 hover:border-foreground focus:border-foreground aria-invalid:border-destructive'

/**
 * A learner's practice for one unit: an answer per question and/or a link,
 * saved as a draft or submitted. The outcome shows inline, never as a toast.
 */
export function PracticeForm({
  reference,
  unitId,
  questions,
  answerFormat,
  answers,
  link,
}: {
  reference: string
  unitId: number
  questions: { id: string; label: string }[]
  answerFormat: 'text' | 'link' | 'text_and_link'
  answers: Record<string, string>
  link: string
}) {
  const t = useTranslations('practice')
  const [state, action, pending] = useActionState<PracticeFormState, FormData>(savePracticeAction, {
    status: 'idle',
  })
  const error = state.status === 'error' ? state.message : undefined
  return (
    <form action={action} className="space-y-6" noValidate>
      {(state.status === 'saved' || state.status === 'submitted') && (
        <FormNotice message={state.message} />
      )}
      {error && <FormAlert message={error} />}
      <input type="hidden" name="reference" value={reference} />
      <input type="hidden" name="unitId" value={unitId} />
      {answerFormat !== 'link' &&
        questions.map((q) => {
          const id = `answer-${q.id}`
          return (
            <div key={q.id}>
              <label htmlFor={id} className="mb-1.5 block font-bold">
                {q.label}
              </label>
              <textarea
                id={id}
                name={`answer:${q.id}`}
                rows={6}
                maxLength={10000}
                defaultValue={answers[q.id] ?? ''}
                className={textareaClass}
              />
            </div>
          )
        })}
      {answerFormat !== 'text' && (
        <TextField
          name="link"
          label={t('linkLabel')}
          hint={t('linkHint')}
          defaultValue={link}
          maxLength={2000}
          idPrefix="practice"
        />
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" name="intent" value="submit" size="lg" disabled={pending}>
          {pending
            ? t('working')
            : answerFormat === 'link'
              ? t('submitProject')
              : t('submitAnswer')}
        </Button>
        <Button
          type="submit"
          name="intent"
          value="draft"
          size="lg"
          variant="outline"
          disabled={pending}
        >
          {t('saveDraft')}
        </Button>
      </div>
    </form>
  )
}

/** Accept a submission or ask for changes, with feedback. */
export function ReviewForm({ submissionId, code }: { submissionId: number; code: string }) {
  const t = useTranslations('teach.practice')
  const [state, action, pending] = useActionState<ReviewFormState, FormData>(reviewPracticeAction, {
    status: 'idle',
  })
  return (
    <form action={action} className="space-y-5" noValidate>
      {state.status === 'done' && <FormNotice message={state.message} />}
      {state.status === 'error' && <FormAlert message={state.message} />}
      <input type="hidden" name="submissionId" value={submissionId} />
      <input type="hidden" name="code" value={code} />
      <fieldset className="space-y-2">
        <legend className="mb-1.5 font-bold">{t('decision')}</legend>
        {(['accept', 'request_changes'] as const).map((value) => (
          <label key={value} className="flex items-center gap-3">
            <input
              type="radio"
              name="decision"
              value={value}
              defaultChecked={value === 'accept'}
              className="size-5 accent-ink"
            />
            {t(`decisions.${value}`)}
          </label>
        ))}
      </fieldset>
      <TextAreaField name="feedback" label={t('feedback')} maxLength={5000} idPrefix="review" />
      <Button type="submit" disabled={pending}>
        {pending ? t('working') : t('saveReview')}
      </Button>
    </form>
  )
}

/** Staff: correct whether a unit counts as complete for a learner, with the reason. */
export function CorrectionForm({
  batchId,
  code,
  learners,
  units,
}: {
  batchId: number
  code: string
  learners: { value: string; label: string }[]
  units: { value: string; label: string }[]
}) {
  const t = useTranslations('teach.practice')
  const [state, action, pending] = useActionState<ReviewFormState, FormData>(
    correctCompletionAction,
    { status: 'idle' },
  )
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.status === 'done' && <FormNotice message={state.message} />}
      {state.status === 'error' && <FormAlert message={state.message} />}
      <input type="hidden" name="batchId" value={batchId} />
      <input type="hidden" name="code" value={code} />
      <SelectField
        name="learnerId"
        label={t('learner')}
        emptyLabel={t('choose')}
        options={learners}
      />
      <SelectField name="unitId" label={t('unit')} emptyLabel={t('choose')} options={units} />
      <SelectField
        name="complete"
        label={t('countAs')}
        emptyLabel={t('choose')}
        options={[
          { value: 'yes', label: t('countComplete') },
          { value: 'no', label: t('countIncomplete') },
        ]}
      />
      <TextAreaField name="note" label={t('reason')} maxLength={1000} idPrefix="correction" />
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? t('working') : t('saveCorrection')}
      </Button>
    </form>
  )
}
