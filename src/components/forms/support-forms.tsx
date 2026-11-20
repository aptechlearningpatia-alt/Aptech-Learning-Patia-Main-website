'use client'

import { useTranslations } from 'next-intl'
import { useActionState, useRef } from 'react'

import {
  openRequestAction,
  replyAction,
  type SupportFormState,
} from '@/app/(frontend)/actions/support'
import { Button } from '@/components/ui/button'

import {
  FormAlert,
  FormNotice,
  SelectField,
  TextAreaField,
  TextField,
  useFocusOnError,
} from './fields'

const idle: SupportFormState = { status: 'idle' }

/**
 * The profile board's field look (the help pages sit in the learner frame):
 * paper wells, 13px semibold labels, 16px between fields, and error lines that
 * take room only once they have something to say.
 */
const FIELDS =
  'flex flex-col gap-4 [&_[id$=-error]:empty]:hidden [&_input]:bg-paper [&_label]:text-[0.8125rem] [&_label]:font-semibold [&_select]:bg-paper [&_textarea]:bg-paper'

/** Ask for help: topic, subject, related enrollment and the message. */
export function NewRequestForm({
  categories,
  enrollments,
  initial,
}: {
  categories: { value: string; label: string }[]
  enrollments: { value: string; label: string }[]
  /** Filled in from a link (e.g. "Book a mock interview"); after an error the typed values win. */
  initial?: { category?: string; subject?: string; enrollment?: string }
}) {
  const t = useTranslations('support')
  const [state, action, pending] = useActionState(openRequestAction, idle)
  const form = useRef<HTMLFormElement>(null)
  useFocusOnError(form, state)
  const errors = state.status === 'error' ? state.fieldErrors : {}
  const values = state.status === 'error' ? state.values : {}
  return (
    <form ref={form} action={action} className={FIELDS} noValidate>
      <FormAlert message={state.status === 'error' ? state.formError : undefined} />
      <SelectField
        name="category"
        label={t('category')}
        emptyLabel={t('chooseCategory')}
        options={categories}
        defaultValue={values.category ?? initial?.category}
        error={errors.category}
      />
      <TextField
        name="subject"
        label={t('subject')}
        maxLength={140}
        defaultValue={values.subject ?? initial?.subject}
        error={errors.subject}
      />
      {enrollments.length > 0 && (
        <SelectField
          name="enrollment"
          label={t('enrollment')}
          emptyLabel={t('noEnrollment')}
          options={enrollments}
          defaultValue={values.enrollment ?? initial?.enrollment}
        />
      )}
      <TextAreaField
        name="body"
        label={t('message')}
        maxLength={5000}
        defaultValue={values.body}
        error={errors.body}
      />
      <Button type="submit" size="lg" className="mt-1 self-start" disabled={pending}>
        {pending ? t('sending') : t('send')}
      </Button>
    </form>
  )
}

/** Write back in a support thread. */
export function ReplyForm({ requestId, reference }: { requestId: number; reference: string }) {
  const t = useTranslations('support')
  const [state, action, pending] = useActionState(replyAction, idle)
  const form = useRef<HTMLFormElement>(null)
  useFocusOnError(form, state)
  return (
    <form ref={form} action={action} className={FIELDS} noValidate>
      {state.status === 'done' && <FormNotice message={state.message} />}
      <FormAlert message={state.status === 'error' ? state.formError : undefined} />
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="reference" value={reference} />
      <TextAreaField
        name="body"
        label={t('yourReply')}
        maxLength={5000}
        defaultValue={state.status === 'error' ? state.values.body : undefined}
        error={state.status === 'error' ? state.fieldErrors.body : undefined}
      />
      <Button type="submit" className="mt-1 self-start" disabled={pending}>
        {pending ? t('sending') : t('sendReply')}
      </Button>
    </form>
  )
}
