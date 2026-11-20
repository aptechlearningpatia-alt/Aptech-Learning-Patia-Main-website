'use server'

import config from '@payload-config'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { hasRole } from '@/access/roles'
import { createFormat } from '@/i18n/format'
import { clientIp, hashIp } from '@/lib/client-ip'
import { env } from '@/lib/env'
import { sendSoon } from '@/lib/jobs'
import { DEFAULT_TIMEZONE } from '@/lib/time'
import { getCurrentUser } from '@/modules/accounts/current-user'
import { track } from '@/modules/analytics/track'
import { LEVELS, type Level } from '@/modules/catalog/programmes'
import { attemptPath, READINESS, type Readiness } from '@/modules/evaluations/rules'
import {
  type AnswerInput,
  decideAttempt,
  EvaluationError,
  markAttempt,
  saveAnswers,
  startAttempt,
} from '@/modules/evaluations/service'
import { rememberClaim, viewerFor } from '@/modules/evaluations/viewer'

export type EvaluationFormState =
  | { status: 'idle' }
  | { status: 'done'; message: string }
  | { status: 'error'; message: string }

const text = (form: FormData, key: string) => String(form.get(key) ?? '')

async function errorMessage(error: unknown): Promise<EvaluationFormState> {
  if (!(error instanceof EvaluationError)) throw error
  const t = await getTranslations('evaluation')
  return { status: 'error', message: t(`errors.${error.code}`) }
}

/** Start a test (with or without an account) and open it. */
export async function startEvaluationAction(
  _prev: EvaluationFormState,
  form: FormData,
): Promise<EvaluationFormState> {
  const slug = text(form, 'slug')
  const payload = await getPayload({ config })
  let path: string
  try {
    const started = await startAttempt(payload, {
      slug,
      user: await getCurrentUser(),
      ipHash: hashIp(clientIp(await headers()), env.PAYLOAD_SECRET),
    })
    if (started.claimToken) await rememberClaim(started.attempt.reference, started.claimToken)
    path = attemptPath(slug, started.attempt.reference)
    if (!started.existing)
      after(() => track(payload, 'evaluation_started', { path: `/career-evaluation/${slug}` }))
  } catch (error) {
    return errorMessage(error)
  }
  redirect(path)
}

/** Answers from the test form: `choice:<question>` and `text:<question>` fields. */
function answersFrom(form: FormData): AnswerInput {
  const answers: AnswerInput = {}
  for (const [key, value] of form.entries()) {
    const [kind, question] = key.split(':')
    if (!question || (kind !== 'choice' && kind !== 'text')) continue
    answers[question] = { ...answers[question], [kind]: String(value) }
  }
  return answers
}

/** Save answers ("Save my answers", also without JavaScript) or submit the test. */
export async function saveEvaluationAction(
  _prev: EvaluationFormState,
  form: FormData,
): Promise<EvaluationFormState> {
  const slug = text(form, 'slug')
  const reference = text(form, 'reference')
  const submit = form.get('intent') === 'submit'
  const payload = await getPayload({ config })
  const viewer = await viewerFor(reference)
  try {
    const attempt = await saveAnswers(payload, {
      reference,
      viewer,
      answers: answersFrom(form),
      submit,
    })
    if (attempt.status === 'in_progress') {
      const [t, locale] = await Promise.all([getTranslations('evaluation'), getLocale()])
      const when = createFormat(locale).clock(
        new Date(attempt.updatedAt),
        viewer.user?.timezone || DEFAULT_TIMEZONE,
      )
      return { status: 'done', message: t('savedAt', { when }) }
    }
    after(() => track(payload, 'evaluation_submitted', { path: `/career-evaluation/${slug}` }))
  } catch (error) {
    return errorMessage(error)
  }
  redirect(attemptPath(slug, reference))
}

export type AutosaveResult = { ok: true } | { ok: false; message: string }

/**
 * Save one answer as soon as it changes (the test page calls this directly).
 * A refusal — usually the time running out — comes back as a message.
 */
export async function autosaveAnswer(
  reference: string,
  answers: AnswerInput,
): Promise<AutosaveResult> {
  try {
    await saveAnswers(await getPayload({ config }), {
      reference,
      viewer: await viewerFor(reference),
      answers,
      submit: false,
    })
    return { ok: true }
  } catch (error) {
    const state = await errorMessage(error)
    return { ok: false, message: state.status === 'error' ? state.message : '' }
  }
}

/** Teaching area: run a staff action on an attempt. */
async function asStaff(
  form: FormData,
  work: (actorId: number) => Promise<{ jobIds: (number | string)[]; message: string }>,
): Promise<EvaluationFormState> {
  const slug = text(form, 'slug')
  const reference = text(form, 'reference')
  const user = await getCurrentUser()
  if (!user)
    redirect(`/login?next=${encodeURIComponent(`/teach/evaluations/${slug}/${reference}`)}`)
  if (!hasRole(user, 'admin', 'staff')) return errorMessage(new EvaluationError('not_allowed'))
  try {
    const { jobIds, message } = await work(user.id)
    sendSoon(await getPayload({ config }), jobIds)
    return { status: 'done', message }
  } catch (error) {
    return errorMessage(error)
  }
}

/** Staff: marks for the written answers (`mark:<question>` fields). */
export async function markAttemptAction(
  _prev: EvaluationFormState,
  form: FormData,
): Promise<EvaluationFormState> {
  const t = await getTranslations('teach.evaluations')
  const marks: Record<string, number> = {}
  for (const [key, value] of form.entries())
    if (key.startsWith('mark:') && String(value) !== '')
      marks[key.slice('mark:'.length)] = Number(value)
  return asStaff(form, async (actorId) => {
    const { jobIds } = await markAttempt(await getPayload({ config }), actorId, {
      reference: text(form, 'reference'),
      marks,
    })
    return { jobIds, message: t('markedNotice') }
  })
}

/** Staff: ready or not yet, the note, the level and the shortlist. */
export async function decideAttemptAction(
  _prev: EvaluationFormState,
  form: FormData,
): Promise<EvaluationFormState> {
  const t = await getTranslations('teach.evaluations')
  const readiness = text(form, 'readiness')
  const level = text(form, 'level')
  return asStaff(form, async (actorId) => {
    const { jobIds } = await decideAttempt(await getPayload({ config }), actorId, {
      reference: text(form, 'reference'),
      readiness: READINESS.includes(readiness as Readiness) ? (readiness as Readiness) : null,
      note: text(form, 'note'),
      level: LEVELS.includes(level as Level) ? (level as Level) : 'auto',
      shortlisted: form.get('shortlisted') === 'yes',
      staffNote: text(form, 'staffNote'),
    })
    return { jobIds, message: t('decidedNotice') }
  })
}
