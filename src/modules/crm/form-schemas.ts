import { z } from 'zod'

import { isValidTimeZone } from '@/lib/time'
import { FINDER_EXPERIENCE, FINDER_WHO } from '@/modules/catalog/finder'
import { BATCH_TYPES } from '@/modules/catalog/programmes'

import {
  CAREER_REQUEST_TYPES,
  CURRENT_STATUSES,
  INQUIRY_TYPES,
  INTERVIEW_ROUNDS,
  PREFERRED_TIMES,
} from './rules'

/**
 * Validation for the public lead forms. Error messages are message-catalog
 * keys (forms.errors.*), translated by the action before returning.
 */
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: 'tooLong' })
    .optional()
    .transform((v) => v || undefined)

const required = (max: number) =>
  z
    .string({ error: 'required' })
    .trim()
    .min(1, { error: 'required' })
    .max(max, { error: 'tooLong' })

/** A phone number as people type it: optional +, digits, spaces or dashes. */
export const PHONE_PATTERN = /^\+?[0-9][0-9\s-]{6,18}[0-9]$/

const phone = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || undefined)
  .refine((v) => !v || PHONE_PATTERN.test(v), { error: 'phone' })

const optionalId = z
  .string()
  .optional()
  .transform((v) => (v && /^\d+$/.test(v) ? Number(v) : undefined))

const timezone = z
  .string()
  .optional()
  .transform((v) => (v && isValidTimeZone(v) ? v : undefined))

const consent = z.literal('on', { error: 'consent' })

/** An email people may leave out (call, visit and slot forms: the phone is enough, D116). */
const optionalEmail = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.email({ error: 'email' }).max(254, { error: 'tooLong' }).optional(),
)

/** An optional choice from a fixed list: empty means "not given", anything else unknown is a mistake. */
const choice = <const T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess((v) => (v === '' ? undefined : v), z.enum(values, { error: 'choose' }).optional())

export const inquirySchema = z
  .object({
    type: z.enum(INQUIRY_TYPES).catch('question'),
    name: required(120),
    // Optional on a callback (we phone them, D116); every other request is answered by email.
    email: optionalEmail,
    phone,
    message: text(2000),
    course: optionalId,
    batch: z
      .string()
      .optional()
      .transform((v) => (v && /^[A-Za-z0-9-]{1,40}$/.test(v) ? v.toUpperCase() : undefined)),
    timezone,
    consent,
    // The home page's career-call form only.
    currentStatus: choice(CURRENT_STATUSES),
    preferredTime: choice(PREFERRED_TIMES),
  })
  .refine((v) => v.type !== 'callback' || !!v.phone, { path: ['phone'], error: 'phoneRequired' })
  .refine((v) => v.type === 'callback' || !!v.email, { path: ['email'], error: 'email' })
  .refine((v) => v.type !== 'question' || !!v.message, { path: ['message'], error: 'required' })

/**
 * Requirements that depend on the request type. Zod skips object refinements
 * while any field is invalid, so these are also checked on the raw values to
 * report every problem in one go.
 */
export function inquiryTypeIssues(
  values: Record<string, string | undefined>,
): { field: string; key: 'required' | 'phoneRequired' | 'email' }[] {
  const issues: { field: string; key: 'required' | 'phoneRequired' | 'email' }[] = []
  const type = values.type ?? 'question'
  if (type === 'callback' && !values.phone?.trim())
    issues.push({ field: 'phone', key: 'phoneRequired' })
  if (type !== 'callback' && !values.email?.trim()) issues.push({ field: 'email', key: 'email' })
  if (type === 'question' && !values.message?.trim())
    issues.push({ field: 'message', key: 'required' })
  return issues
}

/** A link someone shares to their resume: http(s) only. Empty means "not given". */
const resumeLink = z
  .string()
  .trim()
  .max(500, { error: 'tooLong' })
  .optional()
  .transform((v) => v || undefined)
  .refine((v) => !v || /^https?:\/\/[^\s]+$/i.test(v), { error: 'url' })

/**
 * The Career services page's request form: a mock interview (with the round)
 * or a resume review (with an optional link to the resume). The answer that
 * belongs to the other kind of request (a field the form only hides) is
 * dropped before validation, so it can neither fail nor be saved.
 */
export const careerRequestSchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== 'object') return raw
    const values: Record<string, unknown> = { ...raw }
    if (values.type !== 'mock_interview') delete values.interviewRound
    if (values.type !== 'resume_review') delete values.resumeUrl
    return values
  },
  z.object({
    type: z.enum(CAREER_REQUEST_TYPES, { error: 'choose' }),
    name: required(120),
    // Email optional, phone required: we confirm by phone (D116).
    email: optionalEmail,
    phone: phone.refine((v) => !!v, { error: 'phoneRequired' }),
    targetRole: required(120),
    course: optionalId,
    interviewRound: choice(INTERVIEW_ROUNDS),
    resumeUrl: resumeLink,
    message: text(2000),
    timezone,
    consent,
  }),
)

/**
 * An Indian mobile number as people type it next to the "+91" prefix: spaces,
 * dashes and a leading +91, 91 or 0 are allowed; ten digits must remain.
 * Saved in international form ("+919876543210").
 */
export function indianMobile(raw: string): string | null {
  let digits = raw.replace(/[\s()-]/g, '')
  if (!/^\+?\d+$/.test(digits)) return null
  digits = digits.replace(/^\+/, '')
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2)
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  return /^\d{10}$/.test(digits) ? `+91${digits}` : null
}

/**
 * A WhatsApp number as people type it (M23 finder plans). An Indian mobile
 * without a country code — 10 digits starting 6–9, with spaces, dashes or a
 * leading 0, 91 or +91 — or any number written with + and its country code
 * (E.164: + and 8–15 digits). Saved as E.164 ("+919876543210"), or null when
 * it is neither.
 */
export function whatsappNumber(raw: string): string | null {
  const compact = raw.replace(/[\s().-]/g, '')
  if (!/^\+?\d+$/.test(compact)) return null
  if (compact.startsWith('+') && !compact.startsWith('+91'))
    return /^\+[1-9]\d{7,14}$/.test(compact) ? compact : null
  let digits = compact.replace(/^\+/, '')
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2)
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null
}

const finderAnswer = <const T extends readonly [string, ...string[]]>(values: T) =>
  z.enum(values, { error: 'answers' })

/**
 * "Send this plan to my WhatsApp" (M23). The answers come back as hidden
 * fields and the plan is worked out again on the server; the email is
 * optional here only.
 */
export const finderPlanSchema = z.object({
  who: finderAnswer(FINDER_WHO),
  // A programme's slug (D142); checked against the published programmes when the plan is worked out.
  goal: z.string({ error: 'answers' }).regex(/^[a-z0-9-]{1,80}$/, { error: 'answers' }),
  experience: finderAnswer(FINDER_EXPERIENCE),
  schedule: finderAnswer(BATCH_TYPES),
  name: z
    .string({ error: 'nameRequired' })
    .trim()
    .min(1, { error: 'nameRequired' })
    .max(120, { error: 'tooLong' }),
  phone: z.string({ error: 'whatsapp' }).transform((value, ctx) => {
    const phone = whatsappNumber(value)
    if (!phone) {
      ctx.addIssue({ code: 'custom', message: 'whatsapp' })
      return z.NEVER
    }
    return phone
  }),
  email: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.email({ error: 'email' }).max(254, { error: 'tooLong' }).optional(),
  ),
  timezone,
  consent,
  changeToken: z
    .string()
    .max(500)
    .optional()
    .transform((v) => v || undefined),
})

/**
 * The Resources page's "Get the free PDF" form (M32): which programme's
 * roadmap, a name, a mobile number, an email and consent (all required).
 */
export const roadmapRequestSchema = z.object({
  programme: z.string({ error: 'choose' }).regex(/^[a-z0-9-]{1,80}$/, { error: 'choose' }),
  name: required(120),
  phone: z
    .string({ error: 'mobile' })
    .trim()
    .transform((v, ctx) => {
      const mobile = indianMobile(v)
      if (!mobile) {
        ctx.addIssue({ code: 'custom', message: 'mobile' })
        return z.NEVER
      }
      return mobile
    }),
  email: z.email({ error: 'email' }).max(254, { error: 'tooLong' }),
  timezone,
  consent: z.literal('on', { error: 'consentPdf' }),
})

/** "Visit a live class" (D116): who is coming; the class and day are checked against the timetable. */
export const classVisitSchema = z.object({
  visit: z
    .string({ error: 'visit' })
    .regex(/^[a-z_]{1,20}\|\d{4}-\d{2}-\d{2}$/, { error: 'visit' }),
  name: required(120),
  phone: phone.refine((v) => !!v, { error: 'phoneRequired' }),
  email: optionalEmail,
  timezone,
  consent,
})

/** "Claim your free seat" (D118): the course and batch type picked, then who to call (email optional). */
export const seatRequestSchema = z.object({
  course: optionalId.refine((v) => v !== undefined, { error: 'course' }),
  batchType: z.enum(BATCH_TYPES, { error: 'choose' }),
  name: required(120),
  phone: phone.refine((v) => !!v, { error: 'phoneRequired' }),
  email: optionalEmail,
  timezone,
  consent,
})

export const demoBookingSchema = z.object({
  slot: z.string({ error: 'slot' }).regex(/^\d+$/, { error: 'slot' }).transform(Number),
  name: required(120),
  email: z.email({ error: 'email' }).max(254, { error: 'tooLong' }),
  phone,
  message: text(2000),
  interest: optionalId,
  timezone,
  consent,
})

/** Limits used in "tooLong" messages, by field. */
export const FIELD_MAX: Record<string, number> = {
  name: 120,
  email: 254,
  message: 2000,
  targetRole: 120,
  resumeUrl: 500,
}
