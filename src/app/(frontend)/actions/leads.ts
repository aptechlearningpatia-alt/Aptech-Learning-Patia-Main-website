'use server'

import config from '@payload-config'
import { headers } from 'next/headers'
import { after } from 'next/server'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'
import type { z } from 'zod'

import { createFormat } from '@/i18n/format'
import { clientIp, hashIp } from '@/lib/client-ip'
import { env } from '@/lib/env'
import { sendSoon } from '@/lib/jobs'
import { maskedNumber } from '@/lib/contact'
import { signId } from '@/lib/signed-token'
import { FINDER_PATH, recommend } from '@/modules/catalog/finder'
import { bookDemo, DemoSlotUnavailableError } from '@/modules/crm/demo'
import {
  careerRequestSchema,
  classVisitSchema,
  seatRequestSchema,
  demoBookingSchema,
  FIELD_MAX,
  finderPlanSchema,
  inquirySchema,
  inquiryTypeIssues,
  roadmapRequestSchema,
} from '@/modules/crm/form-schemas'
import {
  planChangeToken,
  planForCorrection,
  readPlanChangeToken,
  saveFinderPlan,
} from '@/modules/crm/finder-plan'
import { createInquiry } from '@/modules/crm/inquiries'
import { isRateLimited } from '@/modules/crm/rate-limit'
import { roadmapLink } from '@/modules/crm/roadmap'
import { CLASS_VISIT_TYPE, ROADMAP_INQUIRY_TYPE, SEAT_REQUEST_TYPE } from '@/modules/crm/rules'
import {
  getFinderCatalog,
  getSiteSettings,
  listBatchTimings,
  listProgrammes,
} from '@/modules/catalog/queries'
import { track } from '@/modules/analytics/track'
import {
  isOfferedSlot,
  SERVICE_REQUEST_TYPE,
  SLOT_TIMES,
  visitDays,
  visitPart,
} from '@/modules/content/services'
import { DEFAULT_TIMEZONE } from '@/lib/time'

export type FieldErrors = Partial<Record<string, string>>

export type InquiryState =
  | { status: 'idle' }
  | {
      status: 'error'
      formError?: string
      fieldErrors: FieldErrors
      values: Record<string, string>
    }
  | { status: 'success'; name: string; email: string; type: string }

export type RoadmapState =
  | { status: 'idle' }
  | {
      status: 'error'
      formError?: string
      fieldErrors: FieldErrors
      values: Record<string, string>
    }
  /** `pdfHref` is a short-lived download link, given only once the inquiry is stored. */
  | { status: 'success'; email: string; pdfHref: string | null }

export type DemoState =
  | { status: 'idle' }
  | {
      status: 'error'
      formError?: string
      fieldErrors: FieldErrors
      values: Record<string, string>
    }
  | {
      status: 'success'
      email: string
      title: string
      when: string
      yourTime: string | null
      length: string
      calendarHref: string
    }

export type FinderPlanState =
  | { status: 'idle' }
  /** "Wrong number? Change it": the form again, filled with what was sent. */
  | { status: 'editing'; values: Record<string, string>; changeToken: string }
  | {
      status: 'error'
      formError?: string
      fieldErrors: FieldErrors
      values: Record<string, string>
    }
  | {
      status: 'success'
      firstName: string
      /** The number with all but its last four digits hidden ("+91 ••••• •3210"). */
      masked: string
      last4: string
      email: string | null
      corrected: boolean
      /** Lets the sender correct the number once, for 30 minutes; null after a correction. */
      changeToken: string | null
    }

/** Plain string values of a submitted form (files and the honeypot excluded). */
function formValues(form: FormData): Record<string, string> {
  const values: Record<string, string> = {}
  form.forEach((value, key) => {
    if (typeof value === 'string' && key !== 'website' && !key.startsWith('$')) values[key] = value
  })
  return values
}

/** Translate Zod issues (whose messages are catalog keys) into one message per field. */
async function fieldErrorsFrom(error: z.ZodError): Promise<FieldErrors> {
  const t = await getTranslations('forms.errors')
  const errors: FieldErrors = {}
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? '')
    if (errors[field]) continue
    const key = issue.message as
      | 'required'
      | 'email'
      | 'phone'
      | 'phoneRequired'
      | 'tooLong'
      | 'consent'
      | 'slot'
      | 'choose'
      | 'url'
      | 'mobile'
      | 'consentPdf'
      | 'nameRequired'
      | 'whatsapp'
    errors[field] = key === 'tooLong' ? t('tooLong', { max: FIELD_MAX[field] ?? 0 }) : t(key)
  }
  return errors
}

async function requestIpHash() {
  return hashIp(clientIp(await headers()), env.PAYLOAD_SECRET)
}

/** Contact / waitlist / callback form. */
export async function submitInquiry(_prev: InquiryState, form: FormData): Promise<InquiryState> {
  const values = formValues(form)
  const t = await getTranslations('forms')

  // Bots fill the hidden "website" field; pretend all is well and save nothing.
  if (form.get('website')) {
    return {
      status: 'success',
      name: values.name ?? '',
      email: values.email ?? '',
      type: values.type ?? 'question',
    }
  }

  const parsed = inquirySchema.safeParse(values)
  if (!parsed.success) {
    const fieldErrors = await fieldErrorsFrom(parsed.error)
    for (const issue of inquiryTypeIssues(values))
      fieldErrors[issue.field] ??= t(`errors.${issue.key}`)
    return { status: 'error', formError: t('errors.fixBelow'), fieldErrors, values }
  }

  const payload = await getPayload({ config })
  const ipHash = await requestIpHash()
  if (await isRateLimited(payload, 'inquiries', ipHash)) {
    return { status: 'error', formError: t('errors.rateLimited'), fieldErrors: {}, values }
  }

  // Only link to courses and batches a visitor could actually see.
  const data = parsed.data
  const course = data.course
    ? (
        await payload.find({
          collection: 'courses',
          where: { id: { equals: data.course } },
          limit: 1,
          depth: 0,
          overrideAccess: false,
        })
      ).docs[0]
    : undefined
  const batch =
    course && data.batch
      ? (
          await payload.find({
            collection: 'batches',
            where: { course: { equals: course.id }, code: { equals: data.batch } },
            limit: 1,
            depth: 0,
            overrideAccess: false,
          })
        ).docs[0]
      : undefined

  try {
    const { jobIds } = await createInquiry(payload, {
      type: data.type,
      name: data.name,
      email: data.email,
      phone: data.phone,
      message: data.message,
      courseId: course?.id,
      batchId: batch?.id,
      timezone: data.timezone,
      sourcePage: values.sourcePage?.slice(0, 200),
      currentStatus: data.currentStatus,
      preferredTime: data.preferredTime,
      consentText: t('consentRecord'),
      ipHash,
    })
    sendSoon(payload, jobIds)
    after(() =>
      track(payload, 'inquiry_submitted', { path: values.sourcePage, courseId: course?.id }),
    )
    return { status: 'success', name: data.name, email: data.email ?? '', type: data.type }
  } catch (error) {
    payload.logger.error({ err: error }, 'Saving inquiry failed')
    return { status: 'error', formError: t('errors.generic'), fieldErrors: {}, values }
  }
}

/**
 * The Resources page's "Get the free PDF" form (M32): saves a roadmap
 * inquiry with consent (the confirmation email carries a link that issues a
 * fresh download link) and only then returns a short-lived download link.
 */
export async function submitRoadmapRequest(
  _prev: RoadmapState,
  form: FormData,
): Promise<RoadmapState> {
  const values = formValues(form)
  const t = await getTranslations('forms')

  // Bots fill the hidden "website" field; pretend all is well, save nothing, give no link.
  if (form.get('website')) return { status: 'success', email: values.email ?? '', pdfHref: null }

  const parsed = roadmapRequestSchema.safeParse(values)
  if (!parsed.success) {
    const fieldErrors = await fieldErrorsFrom(parsed.error)
    return { status: 'error', formError: t('errors.fixBelow'), fieldErrors, values }
  }

  // Only a published programme (access control on) has a roadmap.
  const data = parsed.data
  const [programmes, settings] = await Promise.all([listProgrammes(), getSiteSettings()])
  const programme = programmes.find((p) => p.slug === data.programme)
  if (!programme) {
    const tr = await getTranslations('resources.roadmaps.form')
    return { status: 'error', formError: tr('gone'), fieldErrors: {}, values }
  }

  const payload = await getPayload({ config })
  const ipHash = await requestIpHash()
  if (await isRateLimited(payload, 'inquiries', ipHash)) {
    return { status: 'error', formError: t('errors.rateLimited'), fieldErrors: {}, values }
  }

  try {
    const tr = await getTranslations('resources.roadmaps.form')
    const { inquiry, jobIds } = await createInquiry(payload, {
      type: ROADMAP_INQUIRY_TYPE,
      name: data.name,
      email: data.email,
      phone: data.phone,
      courseId: programme.id,
      timezone: data.timezone,
      sourcePage: '/resources',
      consentText: tr('consentRecord', { name: settings.instituteName }),
      ipHash,
    })
    sendSoon(payload, jobIds)
    after(() => track(payload, 'inquiry_submitted', { path: '/resources', courseId: programme.id }))
    return { status: 'success', email: data.email, pdfHref: roadmapLink('download', inquiry.id) }
  } catch (error) {
    payload.logger.error({ err: error }, 'Saving roadmap request failed')
    return { status: 'error', formError: t('errors.generic'), fieldErrors: {}, values }
  }
}

const ANSWER_FIELDS = new Set(['who', 'goal', 'experience', 'schedule'])
const firstWord = (name: string | undefined) => (name ?? '').trim().split(/\s+/)[0] ?? ''

/**
 * "Send this plan to my WhatsApp" on the programme finder (M23), and "Wrong
 * number? Change it". Saves a finder-plan inquiry with the answers, the plan
 * worked out again here and consent; staff send the plan by hand (R3).
 */
export async function submitFinderPlan(
  _prev: FinderPlanState,
  form: FormData,
): Promise<FinderPlanState> {
  const values = formValues(form)
  const [t, tp] = await Promise.all([getTranslations('forms'), getTranslations('finder.plan')])
  const payload = await getPayload({ config })

  // "Wrong number? Change it": show the form again while the plan can still be corrected.
  if (values.intent === 'edit') {
    const draft = await planForCorrection(payload, values.changeToken)
    return draft && values.changeToken
      ? { status: 'editing', values: draft, changeToken: values.changeToken }
      : { status: 'idle' }
  }

  // Bots fill the hidden "website" field; pretend all is well and save nothing.
  if (form.get('website')) {
    const phone = values.phone ?? ''
    return {
      status: 'success',
      firstName: firstWord(values.name),
      masked: maskedNumber(phone),
      last4: phone.replace(/\D/g, '').slice(-4),
      email: null,
      corrected: false,
      changeToken: null,
    }
  }

  const parsed = finderPlanSchema.safeParse(values)
  if (!parsed.success) {
    if (parsed.error.issues.some((issue) => ANSWER_FIELDS.has(String(issue.path[0]))))
      return { status: 'error', formError: tp('errors.answers'), fieldErrors: {}, values }
    return {
      status: 'error',
      formError: t('errors.fixBelow'),
      fieldErrors: await fieldErrorsFrom(parsed.error),
      values,
    }
  }
  const data = parsed.data
  // Only a correction that is still allowed updates a plan; a used or late token saves a new one.
  const tokenId = readPlanChangeToken(data.changeToken)
  const correctable =
    tokenId !== null && (await planForCorrection(payload, data.changeToken)) !== null
  const correctionOf = correctable ? tokenId : undefined
  const ipHash = await requestIpHash()
  // A correction updates a plan (never creates one), so it skips the limit.
  if (correctionOf === undefined && (await isRateLimited(payload, 'inquiries', ipHash)))
    return { status: 'error', formError: t('errors.rateLimited'), fieldErrors: {}, values }

  // The plan is worked out again here; the page's copy is never trusted.
  const answers = {
    who: data.who,
    goal: data.goal,
    experience: data.experience,
    schedule: data.schedule,
  }
  const { programmes } = await getFinderCatalog()
  const plan = programmes.some((p) => p.goal === answers.goal)
    ? recommend(answers, programmes)
    : null
  if (!plan) return { status: 'error', formError: t('errors.generic'), fieldErrors: {}, values }

  try {
    const { inquiry, jobIds, corrected } = await saveFinderPlan(payload, {
      answers,
      plan: {
        courseId: plan.programme.id,
        level: plan.level,
        type: plan.type,
        batchId: plan.batch?.id ?? null,
      },
      name: data.name,
      phone: data.phone,
      email: data.email,
      timezone: data.timezone,
      consentText: tp('consentRecord'),
      ipHash,
      correctionOf,
    })
    sendSoon(payload, jobIds)
    if (!corrected)
      after(() =>
        track(payload, 'inquiry_submitted', { path: FINDER_PATH, courseId: plan.programme.id }),
      )
    return {
      status: 'success',
      firstName: firstWord(data.name),
      masked: maskedNumber(data.phone),
      last4: data.phone.slice(-4),
      email: data.email ?? null,
      corrected,
      changeToken: corrected ? null : planChangeToken(inquiry.id),
    }
  } catch (error) {
    payload.logger.error({ err: error }, 'Saving a finder plan failed')
    return { status: 'error', formError: t('errors.generic'), fieldErrors: {}, values }
  }
}

/** Demo-slot booking form. */
export async function submitDemoBooking(_prev: DemoState, form: FormData): Promise<DemoState> {
  const values = formValues(form)
  const t = await getTranslations('forms')

  // Bots fill the hidden "website" field; refuse without saying why.
  if (form.get('website')) {
    return { status: 'error', formError: t('errors.generic'), fieldErrors: {}, values }
  }
  const parsed = demoBookingSchema.safeParse(values)
  if (!parsed.success) {
    return {
      status: 'error',
      formError: t('errors.fixBelow'),
      fieldErrors: await fieldErrorsFrom(parsed.error),
      values,
    }
  }

  const payload = await getPayload({ config })
  const ipHash = await requestIpHash()
  if (await isRateLimited(payload, 'demo-bookings', ipHash)) {
    return { status: 'error', formError: t('errors.rateLimited'), fieldErrors: {}, values }
  }

  const data = parsed.data
  try {
    const { booking, jobIds } = await bookDemo(payload, {
      slotId: data.slot,
      name: data.name,
      email: data.email,
      phone: data.phone,
      message: data.message,
      interestCourseId: data.interest,
      timezone: data.timezone,
      consentText: t('consentRecord'),
      ipHash,
    })
    sendSoon(payload, jobIds)
    after(() => track(payload, 'demo_booked', { path: '/book-a-demo', courseId: data.interest }))

    const slot = await payload.findByID({
      collection: 'demo-slots',
      id: data.slot,
      depth: 0,
      overrideAccess: true,
    })
    const format = createFormat(await getLocale())
    const start = new Date(slot.startsAt)
    const otherZone = data.timezone && data.timezone !== slot.timezone ? data.timezone : null
    return {
      status: 'success',
      email: data.email,
      title: slot.title,
      when: format.instant(start, slot.timezone),
      yourTime: otherZone ? format.instant(start, otherZone) : null,
      length: format.duration(slot.durationMinutes),
      calendarHref: `/book-a-demo/calendar/${signId(booking.id, 'demo-ics', env.PAYLOAD_SECRET)}`,
    }
  } catch (error) {
    if (error instanceof DemoSlotUnavailableError) {
      return {
        status: 'error',
        formError: t('errors.slotUnavailable'),
        fieldErrors: { slot: t('errors.slotUnavailable') },
        values,
      }
    }
    payload.logger.error({ err: error }, 'Demo booking failed')
    return { status: 'error', formError: t('errors.generic'), fieldErrors: {}, values }
  }
}

export type SlotBookingState =
  | { status: 'idle' }
  | {
      status: 'error'
      formError?: string
      fieldErrors: FieldErrors
      values: Record<string, string>
    }
  | { status: 'success'; email: string; slot: string }

/**
 * A service page's "Book a slot" (M36, D110): a mock interview or resume
 * building at a chosen day and time, saved as the existing career request
 * (inquiry, D70) with the slot in its message and its part of the day, so
 * staff confirm it. Same validation, honeypot and rate limit as every form.
 */
export async function bookCareerSlot(
  _prev: SlotBookingState,
  form: FormData,
): Promise<SlotBookingState> {
  const values = formValues(form)
  const [t, tb, locale] = await Promise.all([
    getTranslations('forms'),
    getTranslations('serviceBooking'),
    getLocale(),
  ])
  const service = values.service === 'resume' ? 'resume' : 'mock'
  const day = values.slotDay ?? ''
  const time = values.slotTime ?? ''
  const slot = isOfferedSlot(day, time)
    ? tb('slotLabel', {
        day: createFormat(locale).date(day, 'weekdayDayMonth'),
        time: createFormat(locale).zonedTime(time, DEFAULT_TIMEZONE, day),
      })
    : null

  if (form.get('website')) return { status: 'success', email: values.email ?? '', slot: slot ?? '' }

  const parsed = careerRequestSchema.safeParse({
    ...values,
    type: SERVICE_REQUEST_TYPE[service],
    message: slot ? tb('message', { slot }) : '',
  })
  const fieldErrors = parsed.success ? {} : await fieldErrorsFrom(parsed.error)
  if (!slot) fieldErrors.slot = tb('slotError')
  if (!parsed.success || !slot) {
    return { status: 'error', formError: t('errors.fixBelow'), fieldErrors, values }
  }

  const payload = await getPayload({ config })
  const ipHash = await requestIpHash()
  if (await isRateLimited(payload, 'inquiries', ipHash)) {
    return { status: 'error', formError: t('errors.rateLimited'), fieldErrors: {}, values }
  }
  const data = parsed.data
  // Booked from the career services cards on the home page (no service pages, M37).
  const sourcePage = '/#services'
  try {
    const { jobIds } = await createInquiry(payload, {
      type: data.type,
      name: data.name,
      email: data.email,
      phone: data.phone,
      message: data.message,
      timezone: data.timezone,
      sourcePage,
      targetRole: data.targetRole,
      interviewRound: data.interviewRound,
      resumeUrl: data.resumeUrl,
      preferredTime: SLOT_TIMES.find((s) => s.value === time)?.part,
      consentText: t('consentRecord'),
      ipHash,
    })
    sendSoon(payload, jobIds)
    after(() => track(payload, 'inquiry_submitted', { path: sourcePage }))
    return { status: 'success', email: data.email ?? '', slot }
  } catch (error) {
    payload.logger.error({ err: error }, 'Saving a slot booking failed')
    return { status: 'error', formError: t('errors.generic'), fieldErrors: {}, values }
  }
}

export type VisitState =
  | { status: 'idle' }
  | {
      status: 'error'
      formError?: string
      fieldErrors: FieldErrors
      values: Record<string, string>
    }
  | { status: 'success'; email: string; visit: string }

/**
 * "Visit a live class" (D116): someone picks a class (batch type) and one of
 * its next days, and leaves a name and phone (email optional). Saved as an
 * inquiry for staff to confirm by phone. The class and day are checked
 * against the current timetable. Honeypot and rate limit as every form.
 */
export async function bookClassVisit(_prev: VisitState, form: FormData): Promise<VisitState> {
  const values = formValues(form)
  const [t, tv, tl, locale, timings] = await Promise.all([
    getTranslations('forms'),
    getTranslations('demoPage.visitForm'),
    getTranslations('labels'),
    getLocale(),
    listBatchTimings(),
  ])
  const format = createFormat(locale)
  const [type = '', day = ''] = (values.visit ?? '').split('|')
  const row = timings.find((r) => r.batchType === type)
  const visit =
    row && visitDays(row.weekdays).includes(day)
      ? tv('slot', {
          type: tl(`batchType.${row.batchType}`),
          day: format.date(day, 'weekdayDayMonth'),
          time: format.zonedTimeRange(row.startTime, row.durationMinutes, row.timezone, day),
        })
      : null

  if (form.get('website'))
    return { status: 'success', email: values.email ?? '', visit: visit ?? '' }

  const parsed = classVisitSchema.safeParse(values)
  const fieldErrors = parsed.success ? {} : await fieldErrorsFrom(parsed.error)
  if (!visit) fieldErrors.visit = tv('visitError')
  if (!parsed.success || !visit || !row) {
    return { status: 'error', formError: t('errors.fixBelow'), fieldErrors, values }
  }

  const payload = await getPayload({ config })
  const ipHash = await requestIpHash()
  if (await isRateLimited(payload, 'inquiries', ipHash)) {
    return { status: 'error', formError: t('errors.rateLimited'), fieldErrors: {}, values }
  }
  const data = parsed.data
  try {
    const { jobIds } = await createInquiry(payload, {
      type: CLASS_VISIT_TYPE,
      name: data.name,
      email: data.email,
      phone: data.phone,
      message: tv('message', { visit }),
      timezone: data.timezone,
      sourcePage: '/book-a-demo#visit',
      preferredTime: visitPart(row.startTime),
      consentText: t('consentRecord'),
      ipHash,
    })
    sendSoon(payload, jobIds)
    after(() => track(payload, 'inquiry_submitted', { path: '/book-a-demo' }))
    return { status: 'success', email: data.email ?? '', visit }
  } catch (error) {
    payload.logger.error({ err: error }, 'Saving a class visit failed')
    return { status: 'error', formError: t('errors.generic'), fieldErrors: {}, values }
  }
}

export type SeatState =
  | { status: 'idle' }
  | {
      status: 'error'
      formError?: string
      fieldErrors: FieldErrors
      values: Record<string, string>
    }
  | { status: 'success'; phone: string; course: string }

/**
 * "Claim your free seat" (D118): a visitor picks a course and a batch type and
 * leaves a name and phone (email optional) with consent. Saved at once as a
 * seat request for staff, who call to pick the batch, confirm the seat and set
 * up the account; the visitor gets a confirmation if they gave an email. Only
 * published courses count. Honeypot and rate limit as every form.
 */
export async function requestSeat(_prev: SeatState, form: FormData): Promise<SeatState> {
  const values = formValues(form)
  const [t, ts, tl, programmes] = await Promise.all([
    getTranslations('forms'),
    getTranslations('seatClaim'),
    getTranslations('labels'),
    listProgrammes(),
  ])
  const programme = programmes.find((p) => String(p.id) === values.course)

  if (form.get('website'))
    return { status: 'success', phone: values.phone ?? '', course: programme?.title ?? '' }

  const parsed = seatRequestSchema.safeParse(values)
  const fieldErrors = parsed.success ? {} : await fieldErrorsFrom(parsed.error)
  if (!programme) fieldErrors.course = ts('courseError')
  if (!parsed.success || !programme) {
    return { status: 'error', formError: t('errors.fixBelow'), fieldErrors, values }
  }

  const payload = await getPayload({ config })
  const ipHash = await requestIpHash()
  if (await isRateLimited(payload, 'inquiries', ipHash)) {
    return { status: 'error', formError: t('errors.rateLimited'), fieldErrors: {}, values }
  }
  const data = parsed.data
  const sourcePage = values.sourcePage?.startsWith('/') ? values.sourcePage.slice(0, 200) : '/'
  try {
    const { jobIds } = await createInquiry(payload, {
      type: SEAT_REQUEST_TYPE,
      name: data.name,
      email: data.email,
      phone: data.phone,
      courseId: programme.id,
      message: ts('message', {
        course: programme.title,
        type: tl(`batchType.${data.batchType}`),
      }),
      timezone: data.timezone,
      sourcePage,
      consentText: t('consentRecord'),
      ipHash,
    })
    sendSoon(payload, jobIds)
    after(() => track(payload, 'inquiry_submitted', { path: sourcePage, courseId: programme.id }))
    return { status: 'success', phone: data.phone ?? '', course: programme.title }
  } catch (error) {
    payload.logger.error({ err: error }, 'Saving a seat request failed')
    return { status: 'error', formError: t('errors.generic'), fieldErrors: {}, values }
  }
}
