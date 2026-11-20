'use client'

import { useTranslations } from 'next-intl'
import { useActionState, useRef } from 'react'

import { answerDoubtAction, type AnswerFormState } from '@/app/(frontend)/actions/doubts'
import { Button } from '@/components/ui/button'

import { FormAlert, FormNotice, TextAreaField, useFocusOnError } from './fields'

const idle: AnswerFormState = { status: 'idle' }

/**
 * A mentor's answer to one doubt in the teaching area (D96): the answer and
 * whether every learner of the programme may see it (off unless ticked). Also
 * edits a sent answer; only the first answer emails the learner.
 */
export function DoubtAnswerForm({
  doubtId,
  code,
  programme,
  answer,
  shared,
}: {
  doubtId: number
  code: string
  programme: string
  /** The answer already sent (editing), if any. */
  answer?: string | null
  shared?: boolean
}) {
  const t = useTranslations('teach.doubts')
  const [state, action, pending] = useActionState(answerDoubtAction, idle)
  const form = useRef<HTMLFormElement>(null)
  useFocusOnError(form, state)
  const values = state.status === 'error' ? state.values : null
  const prefix = `doubt-${doubtId}`
  return (
    <form ref={form} action={action} noValidate className="flex flex-col gap-3">
      <input type="hidden" name="doubt" value={doubtId} />
      <input type="hidden" name="code" value={code} />
      <TextAreaField
        name="answer"
        label={t('answerLabel')}
        idPrefix={prefix}
        defaultValue={values?.answer ?? answer ?? undefined}
        error={state.status === 'error' && state.field ? state.message : undefined}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={`${prefix}-public`} className="flex cursor-pointer items-start gap-3">
          <input
            id={`${prefix}-public`}
            name="public"
            type="checkbox"
            defaultChecked={values?.public ?? shared ?? false}
            aria-describedby={`${prefix}-public-hint`}
            className="mt-0.5 size-5 shrink-0 accent-ink"
          />
          <span className="font-semibold">{t('public', { programme })}</span>
        </label>
        <p id={`${prefix}-public-hint`} className="pl-8 text-sm text-ink-soft">
          {t('publicHint')}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? t('working') : answer ? t('save') : t('send')}
        </Button>
      </div>
      {state.status === 'done' && <FormNotice message={state.message} />}
      {state.status === 'error' && !state.field && <FormAlert message={state.message} />}
    </form>
  )
}
