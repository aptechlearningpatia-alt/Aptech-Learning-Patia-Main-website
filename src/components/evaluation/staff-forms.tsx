'use client'

import { useTranslations } from 'next-intl'
import { type ReactNode, useActionState } from 'react'

import {
  decideAttemptAction,
  type EvaluationFormState,
  markAttemptAction,
} from '@/app/(frontend)/actions/evaluations'
import {
  CheckboxField,
  FormAlert,
  FormNotice,
  SelectField,
  TextAreaField,
} from '@/components/forms/fields'
import { Button } from '@/components/ui/button'
import { type Level, LEVELS } from '@/modules/catalog/programmes'

type Action = (prev: EvaluationFormState, form: FormData) => Promise<EvaluationFormState>

/** A teaching-area form: the outcome shows inline above the fields, never as a toast. */
function StaffForm({
  action,
  hidden,
  children,
  submit,
}: {
  action: Action
  hidden: Record<string, string>
  children: ReactNode
  submit: string
}) {
  const t = useTranslations('teach.evaluations')
  const [state, formAction, pending] = useActionState(action, { status: 'idle' })
  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      {state.status === 'done' && <FormNotice message={state.message} />}
      {state.status === 'error' && <FormAlert message={state.message} />}
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      <Button type="submit" className="self-start" disabled={pending}>
        {pending ? t('working') : submit}
      </Button>
    </form>
  )
}

/** Marks for each written answer, 0 to the question's points. */
export function MarkForm({
  slug,
  reference,
  questions,
  marks,
}: {
  slug: string
  reference: string
  questions: { id: string; n: number; points: number }[]
  marks: Record<string, number>
}) {
  const t = useTranslations('teach.evaluations')
  return (
    <StaffForm action={markAttemptAction} hidden={{ slug, reference }} submit={t('saveMarks')}>
      {questions.map((q) => (
        <SelectField
          key={q.id}
          name={`mark:${q.id}`}
          idPrefix="mark"
          label={t('markLabel', { n: q.n, points: q.points })}
          emptyLabel={t('choose')}
          defaultValue={marks[q.id] === undefined ? undefined : String(marks[q.id])}
          options={Array.from({ length: q.points + 1 }, (_, n) => ({
            value: String(n),
            label: t('outOf', { n, points: q.points }),
          }))}
        />
      ))}
    </StaffForm>
  )
}

/** Ready or not yet, a note for the candidate, the level and (with a linked opening) the shortlist. */
export function DecisionForm({
  slug,
  reference,
  role,
  readiness,
  note,
  level,
  levelSetBy,
  autoLevel,
  opening,
  shortlisted,
  staffNote,
}: {
  slug: string
  reference: string
  role: string
  readiness: string | null
  note: string
  level: string | null
  levelSetBy: string | null
  autoLevel: Level | null
  /** "Data intern at Acme" when the test is linked to a real opening. */
  opening: string | null
  shortlisted: boolean
  staffNote: string
}) {
  const t = useTranslations('teach.evaluations')
  const tl = useTranslations('evaluation')
  return (
    <StaffForm action={decideAttemptAction} hidden={{ slug, reference }} submit={t('saveDecision')}>
      <SelectField
        name="readiness"
        idPrefix="decision"
        label={t('readinessLabel', { role })}
        emptyLabel={t('undecided')}
        defaultValue={readiness ?? ''}
        options={[
          { value: 'ready', label: t('ready') },
          { value: 'not_yet', label: t('notYet') },
        ]}
      />
      <TextAreaField
        name="note"
        idPrefix="decision"
        label={t('noteLabel')}
        maxLength={600}
        defaultValue={note}
      />
      <SelectField
        name="level"
        idPrefix="decision"
        label={t('levelLabel')}
        defaultValue={levelSetBy === 'staff' && level ? level : 'auto'}
        options={[
          {
            value: 'auto',
            label: autoLevel
              ? t('levelAuto', { level: tl(`level.${autoLevel}`) })
              : t('levelAutoNone'),
          },
          ...LEVELS.map((value) => ({
            value,
            label: tl(`level.${value}`),
          })),
        ]}
      />
      {opening ? (
        <CheckboxField
          name="shortlisted"
          value="yes"
          defaultChecked={shortlisted}
          label={t('shortlistLabel', { opening })}
        />
      ) : (
        <p className="text-sm text-ink-soft">{t('noOpening')}</p>
      )}
      <TextAreaField
        name="staffNote"
        idPrefix="decision"
        label={t('staffNoteLabel')}
        maxLength={2000}
        defaultValue={staffNote}
      />
    </StaffForm>
  )
}
