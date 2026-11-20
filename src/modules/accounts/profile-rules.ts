/**
 * Profile rules (M27 started the file with the address; M28 adds the profile's
 * sections, fields and their checks). Pure: no server imports, so client
 * components and Playwright helpers can use it.
 */
import { z } from 'zod'

import { isValidTimeZone } from '@/lib/time'
import { PHONE_PATTERN } from '@/modules/crm/form-schemas'

/** Where the profile lives (M28 keeps /account). The one place this path comes from. */
export const PROFILE_PATH = '/account'

/** The sections that open an edit form (Personal details, Education & experience, Contact). */
export const PROFILE_SECTIONS = ['personal', 'education', 'contact'] as const
/** One of the editable profile sections. */
export type ProfileSection = (typeof PROFILE_SECTIONS)[number]

/** The form fields of each section, in display order (Contact's email is shown, never posted). */
export const SECTION_FIELDS = {
  personal: ['name', 'preferredName', 'languages', 'country', 'timezone'],
  education: ['qualification', 'passingYear', 'currentWork', 'skills'],
  contact: ['phone', 'linkedinUrl', 'bestTime'],
} as const satisfies Record<ProfileSection, readonly string[]>

/** What a learner is aiming for (career goal). */
export const CAREER_AIMS = ['switch_careers', 'grow_in_role', 'first_role'] as const
/** One career aim. */
export type CareerAim = (typeof CAREER_AIMS)[number]
/** Admin labels (the profile page uses the message catalog). */
export const CAREER_AIM_LABELS: Record<CareerAim, string> = {
  switch_careers: 'Switch careers',
  grow_in_role: 'Grow in their role',
  first_role: 'Get their first role',
}
/** At most this many roles in a career goal. */
export const MAX_ROLES = 12

/** The email switches on the profile, in display order. */
export const NOTIFICATION_PREFS = [
  'classReminders',
  'mentorFeedback',
  'announcements',
  'marketing',
] as const
/** One email switch. */
export type NotificationPref = (typeof NOTIFICATION_PREFS)[number]
/** What each switch is when it was never set. */
export const NOTIFICATION_DEFAULTS: Record<NotificationPref, boolean> = {
  classReminders: true,
  mentorFeedback: true,
  announcements: true,
  marketing: false,
}

/** Longest value each profile field takes (the collection's maxLength uses the same numbers). */
export const FIELD_LIMITS = {
  name: 120,
  preferredName: 60,
  languages: 120,
  country: 80,
  qualification: 120,
  currentWork: 120,
  skills: 1000,
  phone: 32,
  linkedinUrl: 200,
  bestTime: 120,
  notes: 1000,
  role: 80,
} as const

/** The earliest "year of passing" accepted. */
export const EARLIEST_PASSING_YEAR = 1950

/** The latest "year of passing" accepted: this year plus six (students give their expected year). */
export function latestPassingYear(now = new Date()): number {
  return now.getUTCFullYear() + 6
}

/**
 * A LinkedIn link as stored: '' stays ''; "linkedin.com/in/x" gains https://; anything that isn't an
 * https link on linkedin.com (or a subdomain of it) is null.
 */
export function normaliseLinkedIn(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return ''
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    return null
  }
  const host = url.hostname.toLowerCase()
  if (url.protocol !== 'https:' || url.username || url.password) return null
  if (host !== 'linkedin.com' && !host.endsWith('.linkedin.com')) return null
  return url.toString()
}

/** How to greet someone: their preferred name, else their name as given. */
export function greetingName(user: { name: string; preferredName?: string | null }): string {
  return user.preferredName?.trim() || user.name
}

/**
 * The roles a learner can pick: the career paths of the programmes they are enrolled in (in programme order),
 * else of every programme; plus any role they saved earlier that is no longer offered. No duplicates (case-insensitive).
 */
export function careerRoleOptions(
  programmes: readonly { id: number; careerPaths: readonly string[] }[],
  enrolledCourseIds: readonly number[],
  saved: readonly string[],
): string[] {
  const enrolled = programmes.filter((p) => enrolledCourseIds.includes(p.id))
  const source = enrolled.length > 0 ? enrolled : programmes
  const seen = new Set<string>()
  const roles: string[] = []
  for (const role of [...source.flatMap((p) => p.careerPaths), ...saved]) {
    const name = role.trim()
    const key = name.toLowerCase()
    if (!name || seen.has(key)) continue
    seen.add(key)
    roles.push(name)
  }
  return roles
}

/** Why a value was refused: a key under `profile.errors`. */
export type ProfileErrorKey =
  | 'required'
  | 'tooLong'
  | 'phone'
  | 'timezone'
  | 'year'
  | 'linkedin'
  | 'choose'
  | 'role'
  | 'tooManyRoles'
/** A refused value: its key, plus the limit when the message names one. */
export type FieldError = { key: ProfileErrorKey; max?: number }
/** Refused values by field name. */
export type FieldErrors = Partial<Record<string, FieldError>>

/** Section values ready to store (empty strings become null). */
export type ProfileSectionData = {
  personal: {
    name: string
    preferredName: string | null
    languages: string | null
    country: string | null
    timezone: string | null
  }
  education: {
    qualification: string | null
    passingYear: number | null
    currentWork: string | null
    skills: string | null
  }
  contact: { phone: string | null; linkedinUrl: string | null; bestTime: string | null }
}

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: 'tooLong' })
    .transform((v) => v || null)

const sectionSchemas = (now: Date) => {
  const latest = latestPassingYear(now)
  return {
    personal: z.object({
      name: z.string().trim().min(1, { error: 'required' }).max(FIELD_LIMITS.name, {
        error: 'tooLong',
      }),
      preferredName: text(FIELD_LIMITS.preferredName),
      languages: text(FIELD_LIMITS.languages),
      country: text(FIELD_LIMITS.country),
      timezone: z
        .string()
        .trim()
        .refine((v) => !v || isValidTimeZone(v), { error: 'timezone' })
        .transform((v) => v || null),
    }),
    education: z.object({
      qualification: text(FIELD_LIMITS.qualification),
      passingYear: z
        .string()
        .trim()
        .refine(
          (v) =>
            !v || (/^\d{4}$/.test(v) && Number(v) >= EARLIEST_PASSING_YEAR && Number(v) <= latest),
          { error: 'year' },
        )
        .transform((v) => (v ? Number(v) : null)),
      currentWork: text(FIELD_LIMITS.currentWork),
      skills: text(FIELD_LIMITS.skills),
    }),
    contact: z.object({
      phone: z
        .string()
        .trim()
        .max(FIELD_LIMITS.phone, { error: 'tooLong' })
        .refine((v) => !v || PHONE_PATTERN.test(v), { error: 'phone' })
        .transform((v) => v || null),
      linkedinUrl: z
        .string()
        .trim()
        .max(FIELD_LIMITS.linkedinUrl, { error: 'tooLong' })
        .refine((v) => normaliseLinkedIn(v) !== null, { error: 'linkedin' })
        .transform((v) => normaliseLinkedIn(v) || null),
      bestTime: text(FIELD_LIMITS.bestTime),
    }),
  }
}

/** Zod issues → field errors (custom refinements carry their key as the message). */
function fieldErrors(error: z.ZodError, now: Date): FieldErrors {
  const out: FieldErrors = {}
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? '')
    if (out[field]) continue
    if (issue.code === 'too_big') {
      out[field] = { key: 'tooLong', max: Number(issue.maximum) }
    } else {
      const key = issue.message as ProfileErrorKey
      out[field] = key === 'year' ? { key, max: latestPassingYear(now) } : { key }
    }
  }
  return out
}

const rawText = (raw: Record<string, unknown>, key: string) => {
  const value = raw[key]
  return typeof value === 'string' ? value : value == null ? '' : String(value)
}

/** Validates one section's raw form values (unknown keys are ignored). */
export function parseProfileSection<S extends ProfileSection>(
  section: S,
  raw: Record<string, unknown>,
  now = new Date(),
): { ok: true; data: ProfileSectionData[S] } | { ok: false; fieldErrors: FieldErrors } {
  const input = Object.fromEntries(SECTION_FIELDS[section].map((k) => [k, rawText(raw, k)]))
  const result = sectionSchemas(now)[section].safeParse(input)
  if (!result.success) return { ok: false, fieldErrors: fieldErrors(result.error, now) }
  return { ok: true, data: result.data as ProfileSectionData[S] }
}

/**
 * Validates a career goal; `allowedRoles` = roles the learner may pick (`careerRoleOptions` + what they saved),
 * `programmeIds` = the published programmes (for "the programme you're most interested in").
 */
export function parseCareerGoal(
  raw: { aim?: unknown; roles?: unknown; programmeInterest?: unknown; notes?: unknown },
  allowedRoles: readonly string[],
  programmeIds: readonly number[],
):
  | {
      ok: true
      data: {
        aim: CareerAim | null
        roles: string[]
        programmeInterest: number | null
        notes: string | null
      }
    }
  | { ok: false; fieldErrors: FieldErrors } {
  const allowed = new Set(allowedRoles.map((r) => r.trim().toLowerCase()))
  const rolesIn = Array.isArray(raw.roles) ? raw.roles : raw.roles == null ? [] : [raw.roles]
  const seen = new Set<string>()
  const roles: string[] = []
  for (const value of rolesIn) {
    const role = String(value ?? '').trim()
    if (!role || seen.has(role.toLowerCase())) continue
    seen.add(role.toLowerCase())
    roles.push(role)
  }
  const schema = z.object({
    aim: z.union([z.literal('').transform(() => null), z.enum(CAREER_AIMS, { error: 'choose' })]),
    roles: z
      .array(z.string().refine((r) => allowed.has(r.toLowerCase()), { error: 'role' }))
      .max(MAX_ROLES, { error: 'tooManyRoles' }),
    programmeInterest: z
      .string()
      .trim()
      .refine((v) => !v || (/^\d+$/.test(v) && programmeIds.includes(Number(v))), {
        error: 'choose',
      })
      .transform((v) => (v ? Number(v) : null)),
    notes: text(FIELD_LIMITS.notes),
  })
  const result = schema.safeParse({
    aim: String(raw.aim ?? '').trim(),
    roles,
    programmeInterest: String(raw.programmeInterest ?? ''),
    notes: String(raw.notes ?? ''),
  })
  if (!result.success) {
    const errors: FieldErrors = {}
    for (const issue of result.error.issues) {
      const field = String(issue.path[0] ?? '')
      if (errors[field]) continue
      if (field === 'aim') errors.aim = { key: 'choose' }
      else if (field === 'roles')
        errors.roles =
          issue.code === 'too_big' ? { key: 'tooManyRoles', max: MAX_ROLES } : { key: 'role' }
      else if (issue.code === 'too_big')
        errors[field] = { key: 'tooLong', max: Number(issue.maximum) }
      else errors[field] = { key: issue.message as ProfileErrorKey }
    }
    return { ok: false, fieldErrors: errors }
  }
  return { ok: true, data: result.data }
}
