import type { Payload } from 'payload'

import { withTransaction } from '@/lib/db'
import { listProgrammes } from '@/modules/catalog/queries'
import type { User } from '@/payload-types'

import { audit } from '../audit/audit'
import { queueEmail } from '../notifications/queue'
import { googleEnabled } from './google'
import {
  type CareerAim,
  careerRoleOptions,
  type FieldErrors,
  NOTIFICATION_DEFAULTS,
  NOTIFICATION_PREFS,
  type NotificationPref,
  parseCareerGoal,
  parseProfileSection,
  type ProfileSection,
  type ProfileSectionData,
} from './profile-rules'
import { passwordProblem, RESEND_COOLDOWN_MS } from './register'
import { type LiveSession, liveSessions } from './session'
import { issueAccountToken } from './tokens'

/** What the profile page shows about the signed-in person: plain data, never secrets (no googleSub, hash, ipHash, tokens). */
export type ProfileView = {
  student: boolean
  name: string
  preferredName: string
  languages: string
  country: string
  timezone: string
  email: string
  emailVerified: boolean
  phone: string
  linkedinUrl: string
  bestTime: string
  background: { qualification: string; passingYear: string; currentWork: string; skills: string }
  careerGoal: {
    aim: CareerAim | null
    roles: string[]
    programmeInterest: number | null
    notes: string
  }
  notifications: Record<NotificationPref, boolean>
  security: {
    /** When the owner last chose their password (ISO), else null. */
    passwordSetAt: string | null
    googleLinked: boolean
    /** Google sign-in is configured on this site. */
    googleAvailable: boolean
    sessions: LiveSession[]
  }
}

const idOf = (value: number | { id: number } | null | undefined) =>
  value == null ? null : typeof value === 'object' ? value.id : value

/** Maps the signed-in user document to the profile's view (field by field; `''` for anything unset). */
export function toProfileView(user: User & { _sid?: string }, now = new Date()): ProfileView {
  const bg = user.background ?? {}
  return {
    student: user.role === 'student',
    name: user.name,
    preferredName: user.preferredName ?? '',
    languages: user.languages ?? '',
    country: user.country ?? '',
    timezone: user.timezone ?? '',
    email: user.email,
    emailVerified: !!user.emailVerifiedAt,
    phone: user.phone ?? '',
    linkedinUrl: user.linkedinUrl ?? '',
    bestTime: user.bestTime ?? '',
    background: {
      qualification: bg.qualification ?? '',
      passingYear: bg.passingYear != null ? String(bg.passingYear) : '',
      currentWork: bg.currentWork ?? '',
      skills: bg.skills ?? '',
    },
    careerGoal: {
      aim: user.careerGoal?.aim ?? null,
      roles: user.careerGoal?.roles ?? [],
      programmeInterest: idOf(user.programmeInterest),
      notes: bg.goals ?? '',
    },
    notifications: Object.fromEntries(
      NOTIFICATION_PREFS.map((k) => [k, user.notifications?.[k] ?? NOTIFICATION_DEFAULTS[k]]),
    ) as Record<NotificationPref, boolean>,
    security: {
      passwordSetAt: user.passwordSetAt ?? null,
      googleLinked: !!user.googleSub,
      googleAvailable: googleEnabled(),
      sessions: liveSessions(user, now),
    },
  }
}

/** The person as stored now, read as themself (access control on). */
const freshUser = (payload: Payload, user: User) =>
  payload.findByID({ collection: 'users', id: user.id, depth: 0, user, overrideAccess: false })

/**
 * Saves one section of the signed-in person's own profile. Only that section's fields are written (anything
 * else in `input` — role, email, studentId, sessions… — is ignored), as the user themself (access control on).
 */
export async function updateProfileSection(
  payload: Payload,
  user: User,
  section: ProfileSection,
  input: Record<string, unknown>,
): Promise<{ ok: true } | { ok: false; fieldErrors: FieldErrors }> {
  const parsed = parseProfileSection(section, input)
  if (!parsed.ok) return parsed
  const fresh = await freshUser(payload, user)
  let data: Partial<User>
  if (section === 'personal') {
    const d = parsed.data as ProfileSectionData['personal']
    data = {
      name: d.name,
      preferredName: d.preferredName,
      languages: d.languages,
      country: d.country,
      // A stored timezone is never cleared (the collection requires a real one once set).
      ...(d.timezone ? { timezone: d.timezone } : {}),
    }
  } else if (section === 'education') {
    const d = parsed.data as ProfileSectionData['education']
    // The whole group, so `goals` and the earlier answers are written back unchanged.
    data = {
      background: {
        ...fresh.background,
        qualification: d.qualification,
        passingYear: d.passingYear,
        currentWork: d.currentWork,
        skills: d.skills,
      },
    }
  } else {
    const d = parsed.data as ProfileSectionData['contact']
    data = { phone: d.phone, linkedinUrl: d.linkedinUrl, bestTime: d.bestTime }
  }
  await payload.update({
    collection: 'users',
    id: user.id,
    data,
    depth: 0,
    user,
    overrideAccess: false,
  })
  return { ok: true }
}

/**
 * Saves the signed-in learner's career goal (aim, roles from the programmes' career paths, the programme they're
 * most interested in, their own words).
 */
export async function saveCareerGoal(
  payload: Payload,
  user: User,
  input: { aim?: unknown; roles?: unknown; programmeInterest?: unknown; notes?: unknown },
): Promise<{ ok: true } | { ok: false; fieldErrors: FieldErrors }> {
  const programmes = await listProgrammes()
  const allowed = careerRoleOptions(programmes, [], user.careerGoal?.roles ?? [])
  const parsed = parseCareerGoal(
    input,
    allowed,
    programmes.map((p) => p.id),
  )
  if (!parsed.ok) return parsed
  const fresh = await freshUser(payload, user)
  const { aim, roles, programmeInterest, notes } = parsed.data
  await payload.update({
    collection: 'users',
    id: user.id,
    data: {
      careerGoal: { aim, roles },
      programmeInterest,
      background: { ...fresh.background, goals: notes },
    },
    depth: 0,
    user,
    overrideAccess: false,
  })
  return { ok: true }
}

/** Turns one email switch on or off for the signed-in person (the other switches keep their values). */
export async function setNotificationPreference(
  payload: Payload,
  user: User,
  key: NotificationPref,
  on: boolean,
): Promise<void> {
  const fresh = await freshUser(payload, user)
  const notifications = Object.fromEntries(
    NOTIFICATION_PREFS.map((k) => [k, fresh.notifications?.[k] ?? NOTIFICATION_DEFAULTS[k]]),
  ) as Record<NotificationPref, boolean>
  notifications[key] = on
  await payload.update({
    collection: 'users',
    id: user.id,
    data: { notifications },
    depth: 0,
    user,
    overrideAccess: false,
  })
}

/** The outcome of a password change (`token` = the new session for this browser). */
export type PasswordChangeResult =
  | { ok: true; token: string }
  | {
      ok: false
      fieldErrors?: {
        currentPassword?: { key: 'required' | 'wrongPassword' }
        newPassword?: { key: 'tooShort' | 'sameAsEmail' | 'samePassword' }
      }
      formError?: 'locked'
    }

/**
 * Changes the signed-in person's password: the current one must be right (wrong tries count towards the
 * sign-in lock), every session ends, and a new one starts for this browser (the returned token). Audited.
 */
export async function changePassword(
  payload: Payload,
  user: User,
  input: { current: string; next: string },
): Promise<PasswordChangeResult> {
  const fieldErrors: NonNullable<Extract<PasswordChangeResult, { ok: false }>['fieldErrors']> = {}
  if (!input.current) fieldErrors.currentPassword = { key: 'required' }
  const problem = passwordProblem(input.next, user.email)
  if (problem) fieldErrors.newPassword = { key: problem }
  else if (input.current && input.next === input.current)
    fieldErrors.newPassword = { key: 'samePassword' }
  if (fieldErrors.currentPassword || fieldErrors.newPassword) return { ok: false, fieldErrors }

  try {
    await payload.login({
      collection: 'users',
      data: { email: user.email, password: input.current },
    })
  } catch (error) {
    if ((error as { name?: string })?.name === 'LockedAuth')
      return { ok: false, formError: 'locked' }
    return { ok: false, fieldErrors: { currentPassword: { key: 'wrongPassword' } } }
  }

  await withTransaction(payload, async (req) => {
    req.user = { ...user, collection: 'users' }
    // Local API (the REST guard doesn't apply); the Users hook records passwordSetAt.
    await payload.update({
      collection: 'users',
      id: user.id,
      data: { password: input.next, sessions: [] },
      depth: 0,
      overrideAccess: true,
      req,
    })
    await audit({ req, action: 'user.password_changed', entity: { type: 'users', id: user.id } })
  })

  const { token } = await payload.login({
    collection: 'users',
    data: { email: user.email, password: input.next },
  })
  return { ok: true, token: token! }
}

/**
 * Emails the signed-in person a link to choose a password (the reset email), at most once every two minutes.
 * Returns the queued job ids to send right away (empty when one went out a moment ago).
 */
export async function sendSetPasswordLink(
  payload: Payload,
  user: User,
): Promise<{ sent: boolean; jobIds: (number | string)[] }> {
  const fresh = await payload.findByID({
    collection: 'users',
    id: user.id,
    depth: 0,
    overrideAccess: true,
  })
  const recent =
    fresh.resetIssuedAt && Date.now() - new Date(fresh.resetIssuedAt).getTime() < RESEND_COOLDOWN_MS
  if (recent) return { sent: false, jobIds: [] }
  const jobIds = await withTransaction(payload, async (req) => {
    await issueAccountToken(req, 'reset', user.id)
    return [await queueEmail(req, 'account.resetPassword', user.id)]
  })
  return { sent: true, jobIds }
}
