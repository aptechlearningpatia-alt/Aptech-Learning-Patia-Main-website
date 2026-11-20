'use server'

import config from '@payload-config'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { hasRole } from '@/access/roles'
import { sendSoon } from '@/lib/jobs'
import { getCurrentUser } from '@/modules/accounts/current-user'
import { answerDoubt, askDoubt, DoubtError } from '@/modules/learning/doubts'
import { doubtAnswer, doubtQuestion, lessonPath, teachDoubtsPath } from '@/modules/learning/rules'

/** The lesson page's doubt form: inline messages only (never a toast). */
export type DoubtFormState =
  | { status: 'idle' }
  | { status: 'done'; message: string }
  | {
      status: 'error'
      message: string
      /** The message belongs to the question field (else the form). */
      field: boolean
      values: { question: string }
    }

/**
 * A learner posts a doubt on a lesson (D96). Zod checks the form here for
 * inline errors; the service checks it again, then the learner's access to
 * the lesson and the rate limit, and files it in their batch.
 */
export async function askDoubtAction(
  _prev: DoubtFormState,
  form: FormData,
): Promise<DoubtFormState> {
  const raw = {
    lesson: String(form.get('lesson') ?? ''),
    question: String(form.get('question') ?? ''),
    at: String(form.get('at') ?? ''),
  }
  const lessonId = Number(raw.lesson)
  const user = await getCurrentUser()
  if (!user)
    redirect(
      `/login?next=${encodeURIComponent(Number.isInteger(lessonId) ? lessonPath(lessonId) : '/dashboard')}`,
    )
  const [t, te] = await Promise.all([
    getTranslations('lesson.doubts'),
    getTranslations('lesson.doubts.errors'),
  ])
  const refused = (message: string, field = false): DoubtFormState => ({
    status: 'error',
    message,
    field,
    values: { question: raw.question },
  })
  const parsed = doubtQuestion.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues.find((i) => i.path[0] === 'question')
    return issue
      ? refused(te(issue.message as 'tooShort' | 'tooLong'), true)
      : refused(te('invalid_input'))
  }
  try {
    await askDoubt(await getPayload({ config }), user, raw)
  } catch (error) {
    if (error instanceof DoubtError) return refused(te(error.code))
    throw error
  }
  revalidatePath(lessonPath(parsed.data.lesson))
  return { status: 'done', message: t('posted') }
}

/** The mentor's answer form in the teaching area. */
export type AnswerFormState =
  | { status: 'idle' }
  | { status: 'done'; message: string }
  | {
      status: 'error'
      message: string
      field: boolean
      values: { answer: string; public: boolean }
    }

/**
 * A batch's mentor (or staff) answers a doubt or edits the answer, and
 * chooses whether the programme's learners may see it. The first answer
 * emails the learner.
 */
export async function answerDoubtAction(
  _prev: AnswerFormState,
  form: FormData,
): Promise<AnswerFormState> {
  const code = String(form.get('code') ?? '')
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(teachDoubtsPath(code))}`)
  const t = await getTranslations('teach.doubts')
  const raw = {
    doubt: String(form.get('doubt') ?? ''),
    answer: String(form.get('answer') ?? ''),
    public: form.get('public') === 'on',
  }
  const refused = (message: string, field = false): AnswerFormState => ({
    status: 'error',
    message,
    field,
    values: { answer: raw.answer, public: raw.public },
  })
  if (!hasRole(user, 'admin', 'staff', 'instructor')) return refused(t('errors.not_allowed'))
  const parsed = doubtAnswer.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues.find((i) => i.path[0] === 'answer')
    return issue
      ? refused(t(`errors.${issue.message as 'answerRequired' | 'answerTooLong'}`), true)
      : refused(t('errors.invalid_input'))
  }
  const payload = await getPayload({ config })
  let first: boolean
  try {
    const result = await answerDoubt(payload, user.id, raw)
    first = result.first
    sendSoon(payload, result.jobIds)
  } catch (error) {
    if (error instanceof DoubtError)
      return refused(t(`errors.${error.code === 'rate_limited' ? 'invalid_input' : error.code}`))
    throw error
  }
  revalidatePath(teachDoubtsPath(code))
  // A first answer moves the doubt to "Answered": say so there (its form here is gone).
  if (first)
    redirect(`${teachDoubtsPath(code)}?sent=${parsed.data.doubt}#doubt-${parsed.data.doubt}`)
  return { status: 'done', message: t('saved') }
}
