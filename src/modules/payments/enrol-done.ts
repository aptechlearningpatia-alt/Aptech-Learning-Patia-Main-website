import type { Payload } from 'payload'

import { createFormat, type Format } from '@/i18n/format'
import { todayIn } from '@/lib/time'
import type { Course, Enrollment, SiteSetting, User } from '@/payload-types'

import { courseBatchesHref, courseHref, isProgramme } from '../catalog/programmes'
import { type EnrolBatchFacts, toEnrolBatchFacts } from '../catalog/views'
import { type EnrolStep, enrolStepOf } from '../enrollment/flow'
import { type InstalmentState, instalmentState, instituteToday } from '../enrollment/rules'
import { instalmentPlansFor } from './instalments'
import { RECEIPT_STATUSES } from './receipt'
import { type CheckoutState, getCheckoutStatus } from './service'

/** Everything the done step (step 4) shows for one enrolment, already formatted. Never the class link. */
export type EnrolDoneView = {
  state: CheckoutState
  /** The step list's current step; null when the flow is over (no step list). */
  step: EnrolStep | null
  reference: string
  course: {
    slug: string
    title: string
    kind: 'programme' | 'course'
    level: Course['level']
    /** courseHref(course): the programme page, or /courses/<slug> for an older course. */
    href: string
    /** courseBatchesHref(course): "Build your plan" (#plan), or the older course page's #batches. */
    batchesHref: string
  }
  batch: EnrolBatchFacts
  /** The viewer's own student ID — only on a confirmed enrolment they hold (D75); else null. */
  studentId: string | null
  /** What was paid ("₹34,999"; "₹0" for a 100 % code) once money arrived or the seat was confirmed; else null. */
  paid: string | null
  /** True when the money arrived today in the viewer's timezone (the board's "You paid … today"). */
  paidToday: boolean
  /** "9 Nov 2026": the day the money arrived, viewer's timezone; null without a receipt. */
  paidOn: string | null
  receiptNumber: string | null
  /** "/receipts/RC-2026-000045" */
  receiptHref: string | null
  firstClassAt: string
  batchTimeZone: string
  /** Site settings' WhatsApp community link — only on a confirmed enrolment, only when set. */
  communityUrl: string | null
  /** The enrolment's own amounts (fixed when it started), formatted. */
  amounts: { base: string; discount: string | null; discountCode: string | null; total: string }
  /** What confirms the seat: the whole fee, or instalment 1 on an instalment plan ("₹11,667"). */
  dueNow: string
  /** The instalment schedule (M26, D91); null when paid in full. */
  instalments: DoneInstalment[] | null
  /** "11:15 am IST": when the seat hold ends (viewer's timezone, else the batch's); '' without a hold. */
  holdUntil: string
  failureReason: string | null
  closeReason: Enrollment['closeReason']
  /** Money already refunded ("₹12,000"), else null. */
  refunded: string | null
  offlineInstructions: string | null
  instituteName: string
}

/** One instalment on the done step. */
export type DoneInstalment = {
  number: number
  of: number
  /** "₹11,667" */
  amount: string
  /** "Wed 30 Dec 2026" (India time) */
  due: string
  /** "9 Nov 2026" (viewer's timezone) once paid, else null. */
  paidOn: string | null
  state: InstalmentState
  receiptHref: string | null
}

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)

/**
 * The done step for a learner's own enrolment (staff: any), or null when it
 * doesn't exist or isn't theirs. Reads only (D39: confirmation comes from the
 * webhook, never from showing this page). Only the batch facts leave this
 * function, never the batch document (it holds the class link).
 */
export async function enrolDoneView(
  payload: Payload,
  user: User,
  reference: string,
  {
    now = new Date(),
    format = createFormat(),
    settings,
  }: {
    now?: Date
    format?: Format
    settings?: Pick<
      SiteSetting,
      'whatsappCommunityUrl' | 'offlinePaymentInstructions' | 'instituteName'
    >
  } = {},
): Promise<EnrolDoneView | null> {
  const status = await getCheckoutStatus(payload, user, reference, now)
  if (!status) return null
  const { state, enrollment, course, payments } = status
  const [site, plans] = await Promise.all([
    settings ?? payload.findGlobal({ slug: 'site-settings', overrideAccess: true }),
    enrollment.paymentPlan === 'instalments'
      ? instalmentPlansFor(payload, user, [enrollment.id])
      : null,
  ])
  const plan = plans?.get(enrollment.id) ?? null
  const first = plan?.instalments[0] ?? null
  // On an instalment plan the done step is about instalment 1 (what confirmed the seat).
  const receipt =
    payments.find(
      (p) =>
        RECEIPT_STATUSES.includes(p.status) &&
        p.receiptNumber &&
        p.paidAt &&
        (!first?.receiptNumber || p.receiptNumber === first.receiptNumber),
    ) ?? null
  const today = instituteToday(now)
  const zone = user.timezone || status.batch.timezone
  const own = idOf(enrollment.student) === user.id
  const confirmed = state === 'confirmed'
  const batch = toEnrolBatchFacts(status.batch, course, format)
  const paidDay = receipt?.paidAt ? todayIn(zone, new Date(receipt.paidAt)) : null
  const refunded = payments.reduce((sum, p) => sum + (p.refundedPaise ?? 0), 0)

  return {
    state,
    step: enrolStepOf(state),
    reference,
    course: {
      slug: course.slug ?? '',
      title: course.title,
      kind: isProgramme(course) ? 'programme' : 'course',
      level: course.level,
      href: courseHref(course),
      batchesHref: courseBatchesHref(course),
    },
    batch,
    studentId: confirmed && own ? (user.studentId ?? null) : null,
    paid: receipt
      ? format.money(receipt.amountPaise)
      : confirmed && enrollment.totalPaise === 0
        ? format.money(0)
        : null,
    paidToday: paidDay !== null && paidDay === todayIn(zone, now),
    paidOn: paidDay ? format.date(paidDay) : null,
    receiptNumber: receipt?.receiptNumber ?? null,
    receiptHref: receipt?.receiptNumber ? `/receipts/${receipt.receiptNumber}` : null,
    firstClassAt: batch.firstClassAt,
    batchTimeZone: batch.timezone,
    communityUrl: confirmed ? site.whatsappCommunityUrl?.trim() || null : null,
    amounts: {
      base: format.money(enrollment.basePaise),
      discount: enrollment.discountPaise ? format.money(enrollment.discountPaise) : null,
      discountCode: enrollment.discountCode ?? null,
      total: format.money(enrollment.totalPaise),
    },
    dueNow: format.money(first ? first.amountPaise : enrollment.totalPaise),
    instalments:
      plan?.instalments.map((part) => ({
        number: part.number,
        of: part.of,
        amount: format.money(part.amountPaise),
        due: format.startDay(part.dueOn),
        paidOn: part.paidAt ? format.date(todayIn(zone, new Date(part.paidAt))) : null,
        state: instalmentState(part, today),
        receiptHref: part.receiptNumber ? `/receipts/${part.receiptNumber}` : null,
      })) ?? null,
    holdUntil: enrollment.holdExpiresAt
      ? format.clock(new Date(enrollment.holdExpiresAt), zone)
      : '',
    failureReason: payments[0]?.failureReason ?? null,
    closeReason: enrollment.closeReason,
    refunded: refunded ? format.money(refunded) : null,
    offlineInstructions: site.offlinePaymentInstructions?.trim() || null,
    instituteName: site.instituteName,
  }
}
