'use server'

import config from '@payload-config'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { hasRole } from '@/access/roles'
import { createFormat } from '@/i18n/format'
import { sendSoon } from '@/lib/jobs'
import { DEFAULT_TIMEZONE } from '@/lib/time'
import { getCurrentUser } from '@/modules/accounts/current-user'
import {
  correctCompletion,
  PracticeError,
  reviewPractice,
  savePractice,
} from '@/modules/learning/practice'
import { practiceReference } from '@/modules/learning/rules'

export type PracticeFormState =
  | { status: 'idle' }
  | { status: 'saved' | 'submitted'; message: string }
  | { status: 'error'; message: string }

const text = (form: FormData, key: string) => String(form.get(key) ?? '')

/**
 * Save a draft or submit practice for a unit (the button pressed decides).
 * On submit, the learner sees the reference and time straight away.
 */
export async function savePracticeAction(
  _prev: PracticeFormState,
  form: FormData,
): Promise<PracticeFormState> {
  const reference = text(form, 'reference')
  const unitId = Number(form.get('unitId'))
  const path = `/dashboard/${reference}/practice/${unitId}`
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`)
  const submit = form.get('intent') === 'submit'
  const answers: Record<string, string> = {}
  for (const [key, value] of form.entries())
    if (key.startsWith('answer:')) answers[key.slice('answer:'.length)] = String(value)
  const [t, locale] = await Promise.all([getTranslations('practice'), getLocale()])
  try {
    const { submission } = await savePractice(
      await getPayload({ config }),
      user.id,
      { reference, unitId, answers, link: text(form, 'link') },
      { submit },
    )
    revalidatePath(path)
    revalidatePath(`/dashboard/${reference}`)
    const format = createFormat(locale)
    const at = new Date(submission.submittedAt ?? submission.updatedAt)
    const zone = user.timezone || DEFAULT_TIMEZONE
    return submit
      ? {
          status: 'submitted',
          message: t('submittedNotice', {
            reference: practiceReference(submission.id),
            when: format.instant(at, zone),
          }),
        }
      : { status: 'saved', message: t('savedNotice', { when: format.instant(at, zone) }) }
  } catch (error) {
    if (error instanceof PracticeError)
      return { status: 'error', message: t(`errors.${error.code}`) }
    throw error
  }
}

export type ReviewFormState =
  | { status: 'idle' }
  | { status: 'done'; message: string }
  | { status: 'error'; message: string }

/** Teaching area: run a review or correction for a batch's instructors and staff. */
async function asTeacher(
  form: FormData,
  work: (actorId: number) => Promise<string>,
): Promise<ReviewFormState> {
  const code = text(form, 'code').toLowerCase()
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(`/teach/${code}/practice`)}`)
  const t = await getTranslations('teach.practice')
  if (!hasRole(user, 'admin', 'staff', 'instructor'))
    return { status: 'error', message: t('errors.not_allowed') }
  try {
    const message = await work(user.id)
    revalidatePath(`/teach/${code}/practice`, 'layout')
    return { status: 'done', message }
  } catch (error) {
    if (error instanceof PracticeError)
      return { status: 'error', message: t(`errors.${error.code}`) }
    throw error
  }
}

/** Accept a submission or ask for changes; the learner is emailed. */
export async function reviewPracticeAction(
  _prev: ReviewFormState,
  form: FormData,
): Promise<ReviewFormState> {
  const t = await getTranslations('teach.practice')
  return asTeacher(form, async (actorId) => {
    const payload = await getPayload({ config })
    const decision = form.get('decision') === 'accept' ? 'accept' : 'request_changes'
    const { jobIds } = await reviewPractice(payload, actorId, {
      submissionId: Number(form.get('submissionId')),
      decision,
      feedback: text(form, 'feedback'),
    })
    sendSoon(payload, jobIds)
    return decision === 'accept' ? t('acceptedNotice') : t('changesNotice')
  })
}

/** Staff: count a unit as complete or not for a learner, with the reason (audited). */
export async function correctCompletionAction(
  _prev: ReviewFormState,
  form: FormData,
): Promise<ReviewFormState> {
  const t = await getTranslations('teach.practice')
  return asTeacher(form, async (actorId) => {
    await correctCompletion(await getPayload({ config }), actorId, {
      batchId: Number(form.get('batchId')),
      unitId: Number(form.get('unitId')),
      learnerId: Number(form.get('learnerId')),
      complete: form.get('complete') === 'yes',
      note: text(form, 'note'),
    })
    return t('correctedNotice')
  })
}
