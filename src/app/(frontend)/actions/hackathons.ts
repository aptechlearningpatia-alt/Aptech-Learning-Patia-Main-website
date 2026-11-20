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
import { entryReference } from '@/modules/hackathons/rules'
import {
  HackathonError,
  joinHackathon,
  publishResults,
  saveEntry,
  scoreEntry,
  setResult,
} from '@/modules/hackathons/service'

export type HackathonFormState =
  | { status: 'idle' }
  | { status: 'done'; message: string }
  | { status: 'error'; message: string }

const text = (form: FormData, key: string) => String(form.get(key) ?? '')

/** Run a learner action on the event page; errors become inline messages. */
async function asLearner(
  form: FormData,
  work: (userId: number, timezone: string) => Promise<string>,
): Promise<HackathonFormState> {
  const slug = text(form, 'slug')
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(`/hackathons/${slug}`)}`)
  const t = await getTranslations('hackathons')
  try {
    const message = await work(user.id, user.timezone || DEFAULT_TIMEZONE)
    revalidatePath(`/hackathons/${slug}`)
    return { status: 'done', message }
  } catch (error) {
    if (error instanceof HackathonError)
      return { status: 'error', message: t(`errors.${error.code}`) }
    throw error
  }
}

/** Join an event (eligible students only). */
export async function joinHackathonAction(
  _prev: HackathonFormState,
  form: FormData,
): Promise<HackathonFormState> {
  const t = await getTranslations('hackathons')
  return asLearner(form, async (userId) => {
    await joinHackathon(await getPayload({ config }), userId, text(form, 'slug'))
    return t('joinedNotice')
  })
}

/** Save a draft or submit an entry (the button pressed decides). */
export async function saveEntryAction(
  _prev: HackathonFormState,
  form: FormData,
): Promise<HackathonFormState> {
  const [t, locale] = await Promise.all([getTranslations('hackathons'), getLocale()])
  const submit = form.get('intent') === 'submit'
  const answers: Record<string, string> = {}
  for (const [key, value] of form.entries())
    if (key.startsWith('answer:')) answers[key.slice('answer:'.length)] = String(value)
  return asLearner(form, async (userId, timezone) => {
    const { entry } = await saveEntry(
      await getPayload({ config }),
      userId,
      {
        slug: text(form, 'slug'),
        answers,
        link: text(form, 'link'),
        showName: form.get('showName') === 'yes',
      },
      { submit },
    )
    const when = createFormat(locale).instant(
      new Date(entry.submittedAt ?? entry.updatedAt),
      timezone,
    )
    return submit
      ? t('submittedNotice', { reference: entryReference(entry.id), when })
      : t('savedNotice', { when })
  })
}

/** Teaching area: run a judging action for reviewers and staff. */
async function asJudge(
  form: FormData,
  work: (actorId: number) => Promise<string>,
): Promise<HackathonFormState> {
  const slug = text(form, 'slug')
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(`/teach/hackathons/${slug}`)}`)
  const t = await getTranslations('teach.hackathons')
  if (!hasRole(user, 'admin', 'staff', 'instructor'))
    return { status: 'error', message: t('errors.not_allowed') }
  try {
    const message = await work(user.id)
    revalidatePath(`/teach/hackathons/${slug}`, 'layout')
    revalidatePath(`/hackathons/${slug}`)
    revalidatePath('/hackathons/results')
    return { status: 'done', message }
  } catch (error) {
    if (error instanceof HackathonError)
      return { status: 'error', message: t(`errors.${error.code}`) }
    throw error
  }
}

/** Score an entry on every criterion, with feedback. */
export async function scoreEntryAction(
  _prev: HackathonFormState,
  form: FormData,
): Promise<HackathonFormState> {
  const t = await getTranslations('teach.hackathons')
  const scores: Record<string, number> = {}
  for (const [key, value] of form.entries())
    if (key.startsWith('score:')) scores[key.slice('score:'.length)] = Number(value)
  return asJudge(form, async (actorId) => {
    await scoreEntry(await getPayload({ config }), actorId, {
      entryId: Number(form.get('entryId')),
      scores,
      feedback: text(form, 'feedback'),
    })
    return t('scoredNotice')
  })
}

/** Staff: set an entry's rank, award and published summary (a correction after publishing). */
export async function setResultAction(
  _prev: HackathonFormState,
  form: FormData,
): Promise<HackathonFormState> {
  const t = await getTranslations('teach.hackathons')
  const rank = text(form, 'rank').trim()
  return asJudge(form, async (actorId) => {
    const payload = await getPayload({ config })
    const { jobIds } = await setResult(payload, actorId, {
      entryId: Number(form.get('entryId')),
      rank: rank ? Number(rank) : null,
      award: text(form, 'award'),
      summary: text(form, 'summary'),
      note: text(form, 'note'),
    })
    sendSoon(payload, jobIds)
    return jobIds.length ? t('correctedNotice') : t('resultNotice')
  })
}

/** Staff: publish the results; everyone who submitted is emailed. */
export async function publishResultsAction(
  _prev: HackathonFormState,
  form: FormData,
): Promise<HackathonFormState> {
  const t = await getTranslations('teach.hackathons')
  return asJudge(form, async (actorId) => {
    const payload = await getPayload({ config })
    const { jobIds } = await publishResults(payload, actorId, Number(form.get('hackathonId')))
    sendSoon(payload, jobIds)
    return t('publishedNotice')
  })
}
