'use server'

import config from '@payload-config'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { type File as PayloadFile, getPayload, type Payload } from 'payload'

import { hasRole } from '@/access/roles'
import { getCurrentUser } from '@/modules/accounts/current-user'
import { CareerPrepError, updateCareerPrep } from '@/modules/learning/career-prep'
import { careerPrepUpdate } from '@/modules/learning/rules'
import {
  addMaterial,
  cancelSession,
  postAnnouncement,
  rescheduleSession,
  setSessionTopic,
  TeachingError,
} from '@/modules/learning/teaching'

export type TeachFormState =
  | { status: 'idle' }
  | { status: 'done'; message: string }
  | { status: 'error'; message: string }

const MAX_FILE = 25 * 1024 * 1024

/**
 * Run an instructor action for the batch page at `/teach/<code>`: only
 * instructors and staff get this far; the service checks the batch is theirs.
 */
async function teach(
  form: FormData,
  doneKey: `done.${'announcement' | 'material' | 'moved' | 'cancelled' | 'topic'}`,
  work: (payload: Payload, actorId: number) => Promise<unknown>,
): Promise<TeachFormState> {
  const code = String(form.get('code') ?? '').toLowerCase()
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(`/teach/${code}`)}`)
  const t = await getTranslations('teach')
  if (!hasRole(user, 'admin', 'staff', 'instructor'))
    return { status: 'error', message: t('errors.not_allowed') }
  try {
    await work(await getPayload({ config }), user.id)
  } catch (error) {
    if (error instanceof TeachingError)
      return { status: 'error', message: t(`errors.${error.code}`) }
    // Payload checks uploaded files by their contents, not their names.
    if ((error as Error).name === 'ValidationError')
      return { status: 'error', message: t('errors.fileType') }
    throw error
  }
  revalidatePath(`/teach/${code}`)
  return { status: 'done', message: t(doneKey) }
}

const text = (form: FormData, key: string) => String(form.get(key) ?? '')
const num = (form: FormData, key: string) => Number(form.get(key))

/** Post an announcement (emailed to the batch). */
export async function postAnnouncementAction(
  _prev: TeachFormState,
  form: FormData,
): Promise<TeachFormState> {
  return teach(form, 'done.announcement', (payload, actorId) =>
    postAnnouncement(payload, actorId, {
      batchId: num(form, 'batchId'),
      title: text(form, 'title'),
      body: text(form, 'body'),
    }),
  )
}

/** Share a file or link with the batch. */
export async function addMaterialAction(
  _prev: TeachFormState,
  form: FormData,
): Promise<TeachFormState> {
  const upload = form.get('file')
  let file: PayloadFile | undefined
  if (upload instanceof File && upload.size > 0) {
    if (upload.size > MAX_FILE) {
      const t = await getTranslations('teach')
      return { status: 'error', message: t('errors.file') }
    }
    file = {
      data: Buffer.from(await upload.arrayBuffer()),
      mimetype: upload.type,
      name: upload.name.replace(/[^\w.-]+/g, '-').slice(-100),
      size: upload.size,
    }
  }
  return teach(form, 'done.material', (payload, actorId) =>
    addMaterial(payload, actorId, {
      batchId: num(form, 'batchId'),
      title: text(form, 'title'),
      module: text(form, 'module'),
      kind: text(form, 'kind') === 'link' ? 'link' : 'file',
      url: text(form, 'url'),
      file,
    }),
  )
}

/** Move a class (learners are emailed). */
export async function rescheduleSessionAction(
  _prev: TeachFormState,
  form: FormData,
): Promise<TeachFormState> {
  return teach(form, 'done.moved', (payload, actorId) =>
    rescheduleSession(payload, actorId, {
      sessionId: num(form, 'sessionId'),
      date: text(form, 'date'),
      time: text(form, 'time'),
      reason: text(form, 'reason'),
    }),
  )
}

/** Cancel a class (learners are emailed). */
export async function cancelSessionAction(
  _prev: TeachFormState,
  form: FormData,
): Promise<TeachFormState> {
  return teach(form, 'done.cancelled', (payload, actorId) =>
    cancelSession(payload, actorId, {
      sessionId: num(form, 'sessionId'),
      reason: text(form, 'reason'),
    }),
  )
}

/** Set what a class covers. */
export async function setTopicAction(
  _prev: TeachFormState,
  form: FormData,
): Promise<TeachFormState> {
  return teach(form, 'done.topic', (payload, actorId) =>
    setSessionTopic(payload, actorId, {
      sessionId: num(form, 'sessionId'),
      topic: text(form, 'topic'),
    }),
  )
}

type PrepField = 'status' | 'count' | 'goal' | 'note'
const PREP_FIELDS: readonly PrepField[] = ['status', 'count', 'goal', 'note']

export type CareerPrepFormState =
  | { status: 'idle' }
  | { status: 'done'; message: string }
  | {
      status: 'error'
      message: string
      fieldErrors: Partial<Record<PrepField, string>>
      values: Record<PrepField, string>
    }

/** A batch's mentor or staff update one item of a learner's career preparation (audited). */
export async function updateCareerPrepAction(
  _prev: CareerPrepFormState,
  form: FormData,
): Promise<CareerPrepFormState> {
  const code = text(form, 'code').toLowerCase()
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(`/teach/${code}/career`)}`)
  const t = await getTranslations('teach.career')
  const values: Record<PrepField, string> = {
    status: text(form, 'status'),
    count: text(form, 'count'),
    goal: text(form, 'goal'),
    note: text(form, 'note'),
  }
  const refused = (message: string): CareerPrepFormState => ({
    status: 'error',
    message,
    fieldErrors: {},
    values,
  })
  if (!hasRole(user, 'admin', 'staff', 'instructor')) return refused(t('errors.not_allowed'))

  const parsed = careerPrepUpdate.safeParse({ item: text(form, 'item'), ...values })
  if (!parsed.success) {
    const fieldErrors: Partial<Record<PrepField, string>> = {}
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as PrepField
      if (PREP_FIELDS.includes(field) && !fieldErrors[field])
        fieldErrors[field] = t(`errors.${issue.message as PrepField}`)
    }
    const any = Object.keys(fieldErrors).length > 0
    return {
      status: 'error',
      message: any ? t('errors.fixBelow') : t('errors.invalid_input'),
      fieldErrors,
      values,
    }
  }

  let changed: boolean
  try {
    // The raw values: the service parses them again with the same schema (one rule for every caller).
    ;({ changed } = await updateCareerPrep(await getPayload({ config }), user.id, {
      batchId: num(form, 'batchId'),
      learnerId: num(form, 'learnerId'),
      item: text(form, 'item'),
      ...values,
    }))
  } catch (error) {
    if (error instanceof CareerPrepError) return refused(t(`errors.${error.code}`))
    throw error
  }
  revalidatePath(`/teach/${code}/career`, 'layout')
  return { status: 'done', message: changed ? t('saved') : t('unchanged') }
}
