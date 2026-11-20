'use client'

import { useTranslations } from 'next-intl'
import { type ReactNode, useActionState } from 'react'

import {
  type HackathonFormState,
  joinHackathonAction,
  publishResultsAction,
  saveEntryAction,
  scoreEntryAction,
  setResultAction,
} from '@/app/(frontend)/actions/hackathons'
import { Button } from '@/components/ui/button'

import { CheckboxField, FormAlert, FormNotice, TextAreaField, TextField } from './fields'

type Action = (prev: HackathonFormState, form: FormData) => Promise<HackathonFormState>

const textareaClass =
  'w-full rounded-md border border-input bg-card px-3 py-2 text-body text-foreground transition-[border-color] duration-150 hover:border-foreground focus:border-foreground'

/** A hackathon form: the outcome shows inline above the fields, never as a toast. */
function EventForm({
  action,
  hidden,
  children,
  footer,
}: {
  action: Action
  hidden: Record<string, string | number>
  children?: ReactNode
  footer: (pending: boolean) => ReactNode
}) {
  const [state, formAction, pending] = useActionState(action, { status: 'idle' })
  return (
    <form action={formAction} className="space-y-5" noValidate>
      {state.status === 'done' && <FormNotice message={state.message} />}
      {state.status === 'error' && <FormAlert message={state.message} />}
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      {footer(pending)}
    </form>
  )
}

/** Join an event. */
export function JoinForm({ slug }: { slug: string }) {
  const t = useTranslations('hackathons')
  return (
    <EventForm
      action={joinHackathonAction}
      hidden={{ slug }}
      footer={(pending) => (
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? t('working') : t('join')}
        </Button>
      )}
    />
  )
}

/** Answers (and/or a link) for an event, saved as a draft or submitted. */
export function EntryForm({
  slug,
  questions,
  answerFormat,
  answers,
  link,
  showName,
  resubmit,
}: {
  slug: string
  questions: { id: string; label: string }[]
  answerFormat: 'text' | 'link' | 'text_and_link'
  answers: Record<string, string>
  link: string
  showName: boolean
  /** Already submitted, and the event allows replacing it. */
  resubmit: boolean
}) {
  const t = useTranslations('hackathons')
  return (
    <EventForm
      action={saveEntryAction}
      hidden={{ slug }}
      footer={(pending) => (
        <div className="flex flex-wrap gap-3">
          <Button type="submit" name="intent" value="submit" size="lg" disabled={pending}>
            {pending
              ? t('working')
              : resubmit
                ? t('replace')
                : answerFormat === 'link'
                  ? t('submitProject')
                  : t('submitAnswer')}
          </Button>
          {!resubmit && (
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
          )}
        </div>
      )}
    >
      {answerFormat !== 'link' &&
        questions.map((q) => (
          <div key={q.id}>
            <label htmlFor={`entry-${q.id}`} className="mb-1.5 block font-bold">
              {q.label}
            </label>
            <textarea
              id={`entry-${q.id}`}
              name={`answer:${q.id}`}
              rows={7}
              maxLength={20000}
              defaultValue={answers[q.id] ?? ''}
              className={textareaClass}
            />
          </div>
        ))}
      {answerFormat !== 'text' && (
        <TextField
          name="link"
          label={t('linkLabel')}
          hint={t('linkHint')}
          defaultValue={link}
          maxLength={2000}
          idPrefix="entry"
        />
      )}
      <CheckboxField
        name="showName"
        value="yes"
        label={t('showNameLabel')}
        defaultChecked={showName}
      />
    </EventForm>
  )
}

/** A reviewer's scores (0–10 per criterion) and feedback. */
export function ScoreForm({
  entryId,
  slug,
  criteria,
  scores,
  feedback,
}: {
  entryId: number
  slug: string
  criteria: { name: string; weight: number; description: string | null }[]
  scores: Record<string, number>
  feedback: string
}) {
  const t = useTranslations('teach.hackathons')
  return (
    <EventForm
      action={scoreEntryAction}
      hidden={{ entryId, slug }}
      footer={(pending) => (
        <Button type="submit" disabled={pending}>
          {pending ? t('working') : t('saveScores')}
        </Button>
      )}
    >
      {criteria.map((c, i) => (
        <div key={c.name}>
          <label htmlFor={`score-${i}`} className="mb-1 block font-bold">
            {t('criterionLabel', { name: c.name, weight: c.weight })}
          </label>
          {c.description && <p className="mb-1.5 text-sm text-muted-foreground">{c.description}</p>}
          <select
            id={`score-${i}`}
            name={`score:${c.name}`}
            defaultValue={scores[c.name] ?? ''}
            className="h-12 w-40 rounded-md border border-input bg-card px-3 font-semibold"
          >
            <option value="">{t('choose')}</option>
            {Array.from({ length: 11 }, (_, n) => (
              <option key={n} value={n}>
                {t('outOfTen', { n })}
              </option>
            ))}
          </select>
        </div>
      ))}
      <TextAreaField
        name="feedback"
        label={t('feedback')}
        maxLength={5000}
        defaultValue={feedback}
        idPrefix="score"
      />
    </EventForm>
  )
}

/** Staff: rank, award and the summary published with the result. */
export function ResultForm({
  entryId,
  slug,
  rank,
  award,
  summary,
  correction,
}: {
  entryId: number
  slug: string
  rank: number | null
  award: string
  summary: string
  /** Results are already published: a note is needed and the learner is emailed. */
  correction: boolean
}) {
  const t = useTranslations('teach.hackathons')
  return (
    <EventForm
      action={setResultAction}
      hidden={{ entryId, slug }}
      footer={(pending) => (
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? t('working') : correction ? t('saveCorrection') : t('saveResult')}
        </Button>
      )}
    >
      <TextField
        name="rank"
        label={t('rank')}
        hint={t('rankHint')}
        defaultValue={rank ? String(rank) : ''}
        idPrefix="result"
      />
      <TextField
        name="award"
        label={t('award')}
        hint={t('awardHint')}
        defaultValue={award}
        maxLength={60}
        idPrefix="result"
      />
      <TextAreaField
        name="summary"
        label={t('summary')}
        defaultValue={summary}
        maxLength={600}
        idPrefix="result"
      />
      {correction && (
        <TextAreaField name="note" label={t('correctionNote')} maxLength={1000} idPrefix="result" />
      )}
    </EventForm>
  )
}

/** Staff: publish the results. */
export function PublishForm({ hackathonId, slug }: { hackathonId: number; slug: string }) {
  const t = useTranslations('teach.hackathons')
  return (
    <EventForm
      action={publishResultsAction}
      hidden={{ hackathonId, slug }}
      footer={(pending) => (
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? t('working') : t('publish')}
        </Button>
      )}
    />
  )
}
