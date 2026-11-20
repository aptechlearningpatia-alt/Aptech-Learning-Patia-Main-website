'use server'

import config from '@payload-config'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { sendSoon } from '@/lib/jobs'
import { getCurrentUser } from '@/modules/accounts/current-user'
import {
  changeRequestStatus,
  learnerReply,
  openRequest,
  SupportError,
} from '@/modules/support/service'

export type SupportFormState =
  | { status: 'idle' }
  | { status: 'done'; message: string }
  | {
      status: 'error'
      formError: string
      fieldErrors: Partial<Record<string, string>>
      values: Record<string, string>
    }

const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim()

/** A learner opens a new support request. */
export async function openRequestAction(
  _prev: SupportFormState,
  form: FormData,
): Promise<SupportFormState> {
  const user = await getCurrentUser()
  if (!user) redirect('/login?next=/support/new')
  const t = await getTranslations('support')
  const values = {
    category: text(form, 'category'),
    subject: text(form, 'subject'),
    body: text(form, 'body'),
    enrollment: text(form, 'enrollment'),
  }
  const fieldErrors: Partial<Record<string, string>> = {}
  if (!values.category) fieldErrors.category = t('errors.category')
  if (!values.subject) fieldErrors.subject = t('errors.subject')
  else if (values.subject.length > 140) fieldErrors.subject = t('errors.tooLong', { max: 140 })
  if (!values.body) fieldErrors.body = t('errors.body')
  else if (values.body.length > 5000) fieldErrors.body = t('errors.tooLong', { max: 5000 })
  if (Object.keys(fieldErrors).length)
    return { status: 'error', formError: t('errors.fixBelow'), fieldErrors, values }

  const payload = await getPayload({ config })
  let reference: string
  try {
    const { request, jobIds } = await openRequest(payload, user.id, {
      category: values.category,
      subject: values.subject,
      body: values.body,
      enrollmentId: Number(values.enrollment) || undefined,
    })
    sendSoon(payload, jobIds)
    reference = request.reference!
  } catch (error) {
    if (!(error instanceof SupportError)) throw error
    return { status: 'error', formError: t(`errors.${error.code}`), fieldErrors: {}, values }
  }
  redirect(`/support/${reference}?sent=1`)
}

/** The learner replies in the thread. */
export async function replyAction(
  _prev: SupportFormState,
  form: FormData,
): Promise<SupportFormState> {
  const reference = text(form, 'reference')
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(`/support/${reference}`)}`)
  const t = await getTranslations('support')
  const body = text(form, 'body')
  if (!body || body.length > 5000)
    return {
      status: 'error',
      formError: t('errors.fixBelow'),
      fieldErrors: { body: body ? t('errors.tooLong', { max: 5000 }) : t('errors.body') },
      values: { body },
    }
  const payload = await getPayload({ config })
  try {
    const { jobIds } = await learnerReply(payload, user.id, {
      requestId: Number(form.get('requestId')),
      body,
    })
    sendSoon(payload, jobIds)
  } catch (error) {
    if (!(error instanceof SupportError)) throw error
    return {
      status: 'error',
      formError: t(`errors.${error.code}`),
      fieldErrors: {},
      values: { body },
    }
  }
  revalidatePath(`/support/${reference}`)
  return { status: 'done', message: t('replySent') }
}

/** The learner closes their request (nothing more needed). */
export async function closeRequestAction(form: FormData): Promise<void> {
  const reference = text(form, 'reference')
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(`/support/${reference}`)}`)
  const payload = await getPayload({ config })
  try {
    await changeRequestStatus(payload, user.id, {
      requestId: Number(form.get('requestId')),
      event: 'closed',
    })
  } catch (error) {
    if (!(error instanceof SupportError)) throw error
  }
  redirect(`/support/${reference}`)
}
