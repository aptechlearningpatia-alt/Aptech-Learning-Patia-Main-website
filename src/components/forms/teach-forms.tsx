'use client'

import { useTranslations } from 'next-intl'
import { type ReactNode, useActionState, useRef, useState } from 'react'

import {
  addMaterialAction,
  cancelSessionAction,
  postAnnouncementAction,
  rescheduleSessionAction,
  setTopicAction,
  type TeachFormState,
  updateCareerPrepAction,
} from '@/app/(frontend)/actions/teach'
import { Button } from '@/components/ui/button'
import {
  CAREER_PREP_MAX_NOTE,
  CAREER_PREP_STATUSES,
  type PrepItem,
  type PrepStatus,
} from '@/modules/learning/rules'

import {
  FormAlert,
  FormNotice,
  SelectField,
  TextAreaField,
  TextField,
  useFocusOnError,
} from './fields'

type Action = (prev: TeachFormState, form: FormData) => Promise<TeachFormState>

/** A teaching form: outcome shown inline above the fields, never as a toast. */
function TeachForm({
  action,
  hidden,
  submit,
  children,
  variant = 'default',
}: {
  action: Action
  hidden: Record<string, string | number>
  submit: string
  children: ReactNode
  variant?: 'default' | 'outline' | 'destructive'
}) {
  const t = useTranslations('teach')
  const [state, formAction, pending] = useActionState(action, { status: 'idle' })
  return (
    <form action={formAction} className="relative space-y-4" noValidate>
      {state.status === 'done' && <FormNotice message={state.message} />}
      {state.status === 'error' && <FormAlert message={state.message} />}
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      <Button type="submit" variant={variant} disabled={pending}>
        {pending ? t('working') : submit}
      </Button>
    </form>
  )
}

/** Post an announcement to the batch. */
export function AnnouncementForm({ batchId, code }: { batchId: number; code: string }) {
  const t = useTranslations('teach')
  return (
    <TeachForm action={postAnnouncementAction} hidden={{ batchId, code }} submit={t('post')}>
      <TextField
        name="title"
        label={t('announcementTitle')}
        maxLength={140}
        idPrefix="announcement"
      />
      <TextAreaField
        name="body"
        label={t('announcementBody')}
        maxLength={5000}
        idPrefix="announcement"
      />
    </TeachForm>
  )
}

/** Share a file or a link with the batch. */
export function MaterialForm({
  batchId,
  code,
  modules,
}: {
  batchId: number
  code: string
  modules: string[]
}) {
  const t = useTranslations('teach')
  const [kind, setKind] = useState<'file' | 'link'>('file')
  return (
    <TeachForm action={addMaterialAction} hidden={{ batchId, code }} submit={t('share')}>
      <TextField name="title" label={t('materialTitle')} maxLength={140} idPrefix="material" />
      <SelectField
        name="module"
        label={t('module')}
        emptyLabel={t('general')}
        options={modules.map((m) => ({ value: m, label: m }))}
      />
      <fieldset className="space-y-2">
        <legend className="mb-1.5 font-bold">{t('kind')}</legend>
        {(['file', 'link'] as const).map((k) => (
          <label key={k} className="mr-6 inline-flex items-center gap-2">
            <input
              type="radio"
              name="kind"
              value={k}
              checked={kind === k}
              onChange={() => setKind(k)}
              className="size-4 accent-ink"
            />
            {t(`kinds.${k}`)}
          </label>
        ))}
      </fieldset>
      {kind === 'file' ? (
        <div>
          <label htmlFor="field-file" className="mb-1.5 block font-bold">
            {t('file')}
          </label>
          <p className="mb-1.5 text-sm text-muted-foreground">{t('fileHint')}</p>
          <input id="field-file" name="file" type="file" className="block w-full text-sm" />
        </div>
      ) : (
        <TextField name="url" label={t('url')} hint={t('urlHint')} idPrefix="material" />
      )}
    </TeachForm>
  )
}

/** Set a class's topic, move it, or cancel it. */
export function SessionForms({
  scope,
  sessionId,
  code,
  topic,
  date,
  time,
  timezone,
}: {
  /** Which list this copy of the forms is in, so ids stay unique when a class appears twice. */
  scope: string
  sessionId: number
  code: string
  topic: string
  date: string
  time: string
  timezone: string
}) {
  const t = useTranslations('teach')
  const hidden = { sessionId, code }
  return (
    <div className="grid gap-6 pt-3 md:grid-cols-3">
      <TeachForm action={setTopicAction} hidden={hidden} submit={t('saveTopic')} variant="outline">
        <TextField
          name="topic"
          label={t('topic')}
          defaultValue={topic}
          maxLength={200}
          idPrefix={`${scope}-s${sessionId}`}
        />
      </TeachForm>
      <TeachForm
        action={rescheduleSessionAction}
        hidden={hidden}
        submit={t('move')}
        variant="outline"
      >
        <div>
          <label htmlFor={`${scope}-date-${sessionId}`} className="mb-1.5 block font-bold">
            {t('newDate')}
          </label>
          <input
            id={`${scope}-date-${sessionId}`}
            name="date"
            type="date"
            defaultValue={date}
            className="h-12 w-full rounded-md border border-input bg-card px-3"
          />
        </div>
        <div>
          <label htmlFor={`${scope}-time-${sessionId}`} className="mb-1.5 block font-bold">
            {t('newTime', { zone: timezone })}
          </label>
          <input
            id={`${scope}-time-${sessionId}`}
            name="time"
            type="time"
            defaultValue={time}
            className="h-12 w-full rounded-md border border-input bg-card px-3"
          />
        </div>
        <TextField
          name="reason"
          label={t('reasonOptional')}
          maxLength={300}
          idPrefix={`${scope}-s${sessionId}-move`}
        />
      </TeachForm>
      <TeachForm
        action={cancelSessionAction}
        hidden={hidden}
        submit={t('cancelClass')}
        variant="destructive"
      >
        <TextField
          name="reason"
          label={t('reason')}
          maxLength={300}
          idPrefix={`${scope}-s${sessionId}-cancel`}
        />
      </TeachForm>
    </div>
  )
}

/**
 * One item of a learner's career preparation: a status (resume, LinkedIn) or a
 * count towards a goal (portfolio, mock interviews), and a note the learner
 * sees. The outcome shows inline, never as a toast.
 */
export function CareerPrepForm({
  batchId,
  code,
  learnerId,
  item,
  status,
  count,
  goal,
  note,
}: {
  batchId: number
  code: string
  learnerId: number
  item: PrepItem
  status: PrepStatus
  count: number | null
  goal: number | null
  note: string | null
}) {
  const t = useTranslations('teach.career')
  const tp = useTranslations('careerPrep')
  const [state, action, pending] = useActionState(updateCareerPrepAction, { status: 'idle' })
  const form = useRef<HTMLFormElement>(null)
  useFocusOnError(form, state)
  const values = state.status === 'error' ? state.values : undefined
  const fieldErrors = state.status === 'error' ? state.fieldErrors : {}
  const counted = item === 'portfolio' || item === 'mock_interviews'
  return (
    <form ref={form} action={action} className="space-y-4" noValidate>
      {state.status === 'done' && <FormNotice message={state.message} />}
      {state.status === 'error' && <FormAlert message={state.message} />}
      <input type="hidden" name="batchId" value={batchId} />
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="learnerId" value={learnerId} />
      <input type="hidden" name="item" value={item} />
      {counted ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="count"
            label={t(`countLabel.${item}`)}
            inputMode="numeric"
            autoComplete="off"
            maxLength={2}
            idPrefix={item}
            defaultValue={values?.count ?? (count === null ? '' : String(count))}
            error={fieldErrors.count}
          />
          <TextField
            name="goal"
            label={t(`goalLabel.${item}`)}
            inputMode="numeric"
            autoComplete="off"
            maxLength={2}
            idPrefix={item}
            defaultValue={values?.goal ?? (goal === null ? '' : String(goal))}
            error={fieldErrors.goal}
          />
        </div>
      ) : (
        <SelectField
          name="status"
          label={t('statusLabel')}
          idPrefix={item}
          options={CAREER_PREP_STATUSES.map((s) => ({ value: s, label: tp(`status.${s}`) }))}
          defaultValue={values?.status ?? status}
          error={fieldErrors.status}
        />
      )}
      <TextAreaField
        name="note"
        label={t('noteLabel')}
        maxLength={CAREER_PREP_MAX_NOTE}
        idPrefix={item}
        defaultValue={values?.note ?? note ?? ''}
        error={fieldErrors.note}
      />
      <Button type="submit" disabled={pending}>
        {pending ? t('working') : t(`save.${item}`)}
      </Button>
    </form>
  )
}
