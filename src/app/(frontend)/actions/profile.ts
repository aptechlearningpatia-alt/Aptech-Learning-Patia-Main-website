'use server'

import config from '@payload-config'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'
import { z } from 'zod'

import { sendSoon } from '@/lib/jobs'
import { getCurrentUser } from '@/modules/accounts/current-user'
import {
  changePassword,
  saveCareerGoal,
  sendSetPasswordLink,
  setNotificationPreference,
  updateProfileSection,
} from '@/modules/accounts/profile'
import {
  type FieldErrors,
  NOTIFICATION_PREFS,
  PROFILE_PATH,
  PROFILE_SECTIONS,
  SECTION_FIELDS,
} from '@/modules/accounts/profile-rules'
import { revokeOtherSessions, revokeSession, setSessionCookie } from '@/modules/accounts/session'
import type { User } from '@/payload-types'

/** What a profile form shows after a submit. */
export type ProfileFormState =
  | { status: 'idle' }
  | {
      status: 'error'
      formError?: string
      fieldErrors: Partial<Record<string, string>>
      values: Record<string, string>
    }
  | { status: 'done'; message: string }

type Translate = Awaited<ReturnType<typeof getTranslations<'profile'>>>

/** The signed-in person, or off to log in (never an id from the form). */
async function signedIn(): Promise<User & { _sid?: string }> {
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(PROFILE_PATH)}`)
  return user
}

const translateErrors = (t: Translate, errors: FieldErrors) =>
  Object.fromEntries(
    Object.entries(errors).flatMap(([field, e]) =>
      e ? [[field, t(`errors.${e.key}`, { max: e.max ?? 0 })]] : [],
    ),
  ) as Partial<Record<string, string>>

const text = (form: FormData, key: string) => {
  const value = form.get(key)
  return typeof value === 'string' ? value : ''
}

const generic = (t: Translate, values: Record<string, string> = {}): ProfileFormState => ({
  status: 'error',
  formError: t('errors.generic'),
  fieldErrors: {},
  values,
})

const sectionSchema = z.enum(PROFILE_SECTIONS)

/** Saves one profile section (Personal details, Education & experience or Contact). */
export async function saveProfileSectionAction(
  _prev: ProfileFormState,
  form: FormData,
): Promise<ProfileFormState> {
  const user = await signedIn()
  const t = await getTranslations('profile')
  const section = sectionSchema.safeParse(text(form, 'section'))
  if (!section.success) return generic(t)
  const values = Object.fromEntries(SECTION_FIELDS[section.data].map((k) => [k, text(form, k)]))
  const payload = await getPayload({ config })
  try {
    const result = await updateProfileSection(payload, user, section.data, values)
    if (!result.ok)
      return {
        status: 'error',
        formError: t('errors.fixBelow'),
        fieldErrors: translateErrors(t, result.fieldErrors),
        values,
      }
  } catch (err) {
    payload.logger.error({ err }, 'Profile update failed')
    return generic(t, values)
  }
  revalidatePath(PROFILE_PATH)
  return { status: 'done', message: t('saved') }
}

/** Saves the learner's career goal. The section picks its own success wording. */
export async function saveCareerGoalAction(
  _prev: ProfileFormState,
  form: FormData,
): Promise<ProfileFormState> {
  const user = await signedIn()
  const t = await getTranslations('profile')
  const roles = form.getAll('roles').filter((r): r is string => typeof r === 'string')
  const input = {
    aim: text(form, 'aim'),
    roles,
    programmeInterest: text(form, 'programmeInterest'),
    notes: text(form, 'notes'),
  }
  const values = {
    aim: input.aim,
    programmeInterest: input.programmeInterest,
    notes: input.notes,
    roles: roles.join('\n'),
  }
  const payload = await getPayload({ config })
  try {
    const result = await saveCareerGoal(payload, user, input)
    if (!result.ok)
      return {
        status: 'error',
        formError: t('errors.fixBelow'),
        fieldErrors: translateErrors(t, result.fieldErrors),
        values,
      }
  } catch (err) {
    payload.logger.error({ err }, 'Profile update failed')
    return generic(t, values)
  }
  revalidatePath(PROFILE_PATH)
  return { status: 'done', message: '' }
}

const notificationSchema = z.object({
  pref: z.enum(NOTIFICATION_PREFS),
  on: z.enum(['true', 'false']),
})

/** Turns one email switch on or off. */
export async function setNotificationAction(
  _prev: ProfileFormState,
  form: FormData,
): Promise<ProfileFormState> {
  const user = await signedIn()
  const t = await getTranslations('profile')
  const parsed = notificationSchema.safeParse({ pref: text(form, 'pref'), on: text(form, 'on') })
  if (!parsed.success) return generic(t)
  const { pref } = parsed.data
  const on = parsed.data.on === 'true'
  const payload = await getPayload({ config })
  try {
    await setNotificationPreference(payload, user, pref, on)
  } catch (err) {
    payload.logger.error({ err }, 'Profile update failed')
    return generic(t)
  }
  revalidatePath(PROFILE_PATH)
  return {
    status: 'done',
    message: t(on ? 'notifications.turnedOn' : 'notifications.turnedOff', {
      title: t(`notifications.prefs.${pref}.title`),
    }),
  }
}

/** Changes the password (current one required), then signs this browser in afresh. */
export async function changePasswordAction(
  _prev: ProfileFormState,
  form: FormData,
): Promise<ProfileFormState> {
  const user = await signedIn()
  const t = await getTranslations('profile')
  const payload = await getPayload({ config })
  let result: Awaited<ReturnType<typeof changePassword>>
  try {
    result = await changePassword(payload, user, {
      current: text(form, 'currentPassword'),
      next: text(form, 'newPassword'),
    })
  } catch (err) {
    payload.logger.error({ err }, 'Profile update failed')
    return generic(t)
  }
  if (!result.ok) {
    return {
      status: 'error',
      formError: result.formError === 'locked' ? t('errors.locked') : t('errors.fixBelow'),
      fieldErrors: Object.fromEntries(
        Object.entries(result.fieldErrors ?? {}).flatMap(([field, e]) =>
          e ? [[field, t(`errors.${e.key}`)]] : [],
        ),
      ),
      values: {},
    }
  }
  await setSessionCookie(payload, result.token)
  // A redirect, so the page is rendered with the new session cookie.
  redirect(`${PROFILE_PATH}?password=changed#security`)
}

const securitySchema = z.discriminatedUnion('intent', [
  z.object({ intent: z.literal('sign_out_session'), sid: z.uuid() }),
  z.object({ intent: z.literal('sign_out_others') }),
  z.object({ intent: z.literal('send_password_link') }),
])

/** Signs out one other device or all of them, or emails a link to set a password. */
export async function securityAction(
  _prev: ProfileFormState,
  form: FormData,
): Promise<ProfileFormState> {
  const user = await signedIn()
  const t = await getTranslations('profile')
  const parsed = securitySchema.safeParse({ intent: text(form, 'intent'), sid: text(form, 'sid') })
  if (!parsed.success) return generic(t)
  const payload = await getPayload({ config })
  let message: string
  try {
    if (parsed.data.intent === 'sign_out_session') {
      await revokeSession(payload, user, parsed.data.sid)
      message = t('security.signedOutOne')
    } else if (parsed.data.intent === 'sign_out_others') {
      await revokeOtherSessions(payload, user)
      message = t('security.signedOutOthers')
    } else {
      const { sent, jobIds } = await sendSetPasswordLink(payload, user)
      sendSoon(payload, jobIds)
      message = t(sent ? 'security.linkSent' : 'security.linkRecent', { email: user.email })
    }
  } catch (err) {
    payload.logger.error({ err }, 'Profile update failed')
    return generic(t)
  }
  revalidatePath(PROFILE_PATH)
  return { status: 'done', message }
}
