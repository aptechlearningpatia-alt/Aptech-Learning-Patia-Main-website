import { sql } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'

import { txDb, withTransaction } from '@/lib/db'
import { env } from '@/lib/env'
import { addDays } from '@/lib/time'
import type { Batch, Course, Enrollment, Instalment, Payment, User } from '@/payload-types'

import { audit } from '../audit/audit'
import {
  balanceAfter,
  type BalanceStatus,
  canApplyInstalmentEvent,
  INSTALMENT_REMINDER_DAYS,
  instituteToday,
  isPastGrace,
  nextInstalmentStatus,
  OVERDUE_GRACE_DAYS,
  OWED_INSTALMENT_STATUSES,
  reminderFor,
} from '../enrollment/rules'
import { ONLINE_ENROLMENT_OPEN } from '../enrollment/rules'
import { queueEmail } from '../notifications/queue'
import type { CheckoutStep } from './service'
import { paymentProvider, type PaymentProvider } from './provider'

/**
 * Instalment plans (M26, D91): an enrolment's fee in three parts, each paid
 * as its own Payment with its own receipt. The seat is confirmed by the first
 * part; later parts are paid from the learner's dashboard or recorded by staff.
 * Every status change goes through enrollment/rules.ts and is audited.
 */

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)

/** Where a learner sees an enrolment's instalments and pays the next one. */
export const instalmentsPath = (reference: string) => `/dashboard/${reference}#instalments`

/** Enrolments whose instalments are still collected (reminders, overdue). */
const COLLECTING: Enrollment['status'][] = ['confirmed', 'completed']

/** Lock an enrolment row; every instalment change locks its enrolment first, then the instalment. */
async function lockEnrollmentRow(req: PayloadRequest, id: number): Promise<void> {
  await (await txDb(req)).execute(sql`select id from enrollments where id = ${id} for update`)
}

/** Lock an instalment row for the rest of the transaction and read it fresh. */
export async function lockInstalment(req: PayloadRequest, id: number): Promise<Instalment> {
  await (await txDb(req)).execute(sql`select id from instalments where id = ${id} for update`)
  return (await req.payload.findByID({
    collection: 'instalments',
    id,
    depth: 0,
    overrideAccess: true,
    req,
  })) as Instalment
}

/** An enrolment's instalments, first to last (inside the caller's transaction). */
export async function scheduleOf(req: PayloadRequest, enrollmentId: number): Promise<Instalment[]> {
  const { docs } = await req.payload.find({
    collection: 'instalments',
    where: { enrollment: { equals: enrollmentId } },
    sort: 'number',
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return docs
}

/** The unpaid instalment that is next in line (lowest number), if any. */
export const nextOwed = (schedule: Instalment[]): Instalment | null =>
  schedule.find((part) => OWED_INSTALMENT_STATUSES.includes(part.status)) ?? null

/**
 * Bring the enrolment's balance status in line with its schedule (on track,
 * overdue, paid off) through the rules' transitions. Audited when it changes.
 */
export async function syncBalance(
  req: PayloadRequest,
  enrollmentId: number,
): Promise<BalanceStatus | null> {
  await lockEnrollmentRow(req, enrollmentId)
  const enrollment = (await req.payload.findByID({
    collection: 'enrollments',
    id: enrollmentId,
    depth: 0,
    overrideAccess: true,
    req,
  })) as Enrollment
  if (enrollment.paymentPlan !== 'instalments' && !enrollment.feeStatus) return null
  const current = (enrollment.balanceStatus ?? 'on_track') as BalanceStatus
  const next = balanceAfter(current, await scheduleOf(req, enrollmentId))
  if (next === current) return current
  await req.payload.update({
    collection: 'enrollments',
    id: enrollmentId,
    data: { balanceStatus: next },
    overrideAccess: true,
    req,
  })
  await audit({
    req,
    action: `enrollment.balance_${next}`,
    entity: { type: 'enrollments', id: enrollmentId },
    before: { balanceStatus: current },
    after: { balanceStatus: next },
  })
  return next
}

/**
 * Money for an instalment was verified (webhook or staff record): mark it paid
 * with the payment that settled it and update the enrolment's balance. Runs in
 * the caller's transaction with the instalment locked; the caller has checked
 * it is still owed.
 */
export async function markInstalmentPaid(
  req: PayloadRequest,
  instalment: Instalment,
  payment: Pick<Payment, 'id' | 'paidAt'>,
  now = new Date(),
): Promise<void> {
  const status = nextInstalmentStatus(instalment.status, 'paid')
  await req.payload.update({
    collection: 'instalments',
    id: instalment.id,
    data: { status, payment: payment.id, paidAt: payment.paidAt ?? now.toISOString() },
    overrideAccess: true,
    req,
  })
  await audit({
    req,
    action: 'instalment.paid',
    entity: { type: 'instalments', id: instalment.id },
    before: { status: instalment.status },
    after: {
      status,
      number: instalment.number,
      amountPaise: instalment.amountPaise,
      payment: payment.id,
    },
  })
  await syncBalance(req, idOf(instalment.enrollment))
}

/** Why a verified instalment payment can't be kept (the caller refunds it), or null when it applies. */
export type InstalmentPaymentProblem = 'paid_twice' | 'enrollment_closed'

/**
 * Apply a verified payment to a later instalment (#2, #3) of a confirmed
 * enrolment. Idempotent per instalment: one already paid is never credited
 * again — a second payment for it is reported as `paid_twice` for a refund.
 */
export async function applyLaterInstalmentPayment(
  req: PayloadRequest,
  instalmentId: number,
  payment: Pick<Payment, 'id' | 'paidAt'>,
  now = new Date(),
): Promise<InstalmentPaymentProblem | null> {
  // The caller holds the enrolment's lock (webhook); locked again here for direct callers.
  const found = (await req.payload.findByID({
    collection: 'instalments',
    id: instalmentId,
    depth: 0,
    overrideAccess: true,
    req,
  })) as Instalment
  await lockEnrollmentRow(req, idOf(found.enrollment))
  const instalment = await lockInstalment(req, instalmentId)
  if (!canApplyInstalmentEvent(instalment.status, 'paid'))
    return instalment.status === 'paid' ? 'paid_twice' : 'enrollment_closed'
  const enrollment = (await req.payload.findByID({
    collection: 'enrollments',
    id: idOf(instalment.enrollment),
    depth: 0,
    overrideAccess: true,
    req,
  })) as Enrollment
  if (!COLLECTING.includes(enrollment.status)) return 'enrollment_closed'
  await markInstalmentPaid(req, instalment, payment, now)
  return null
}

/** Cancel what is still owed when an enrolment ends (withdrawn): nothing more is collected. Audited. */
export async function cancelOwedInstalments(
  req: PayloadRequest,
  enrollmentId: number,
): Promise<void> {
  for (const part of await scheduleOf(req, enrollmentId)) {
    if (!canApplyInstalmentEvent(part.status, 'cancelled')) continue
    const status = nextInstalmentStatus(part.status, 'cancelled')
    await req.payload.update({
      collection: 'instalments',
      id: part.id,
      data: { status },
      overrideAccess: true,
      req,
    })
    await audit({
      req,
      action: 'instalment.cancelled',
      entity: { type: 'instalments', id: part.id },
      before: { status: part.status },
      after: { status, number: part.number },
    })
  }
}

/** Instalment payment the learner can't start. */
export class InstalmentPayError extends Error {
  constructor(readonly code: 'not_found' | 'not_payable') {
    super(`Instalment payment refused: ${code}`)
    this.name = 'InstalmentPayError'
  }
}

/**
 * The learner pays the next instalment of their confirmed enrolment online —
 * on its due date or early. Reuses an unpaid order for it; while a payment for
 * it is processing (or once it is paid) they go back to their instalments page.
 * Only the next unpaid instalment can be paid, so parts are paid in order.
 */
export async function payInstalment(
  payload: Payload,
  provider: PaymentProvider,
  input: { reference: string; number: number; userId: number },
): Promise<CheckoutStep> {
  return withTransaction(payload, async (req) => {
    const { docs } = await payload.find({
      collection: 'enrollments',
      where: { reference: { equals: input.reference } },
      depth: 0,
      limit: 1,
      overrideAccess: true,
      req,
    })
    const found = docs[0]
    if (!found || idOf(found.student) !== input.userId) throw new InstalmentPayError('not_found')
    await lockEnrollmentRow(req, found.id)
    const enrollment = (await payload.findByID({
      collection: 'enrollments',
      id: found.id,
      depth: 1,
      overrideAccess: true,
      req,
    })) as Enrollment
    const back = { next: 'status' as const, enrollment, jobIds: [] }
    // A fee set after a consultation is paid at the office only (D115).
    if (
      enrollment.paymentPlan !== 'instalments' ||
      enrollment.feeStatus ||
      !COLLECTING.includes(enrollment.status)
    )
      throw new InstalmentPayError('not_payable')
    const next = nextOwed(await scheduleOf(req, enrollment.id))
    if (!next || next.number !== input.number) return back
    const instalment = await lockInstalment(req, next.id)

    const { docs: attempts } = await payload.find({
      collection: 'payments',
      where: {
        instalment: { equals: instalment.id },
        status: { in: ['created', 'pending', 'succeeded'] },
      },
      sort: '-createdAt',
      depth: 0,
      overrideAccess: true,
      req,
    })
    if (attempts.some((p) => p.status !== 'created')) return back

    const batch = enrollment.batch as Batch
    const course = enrollment.course as Course
    const order = {
      amountPaise: instalment.amountPaise,
      currency: 'INR' as const,
      receipt: `${enrollment.reference}-${instalment.number}`,
      description: `${course.title} (${batch.code}), instalment ${instalment.number}`,
    }
    let orderId = attempts[0]?.providerOrderId
    if (!orderId) {
      orderId = (await provider.createOrder(order)).orderId
      await payload.create({
        collection: 'payments',
        data: {
          enrollment: enrollment.id,
          instalment: instalment.id,
          amountPaise: instalment.amountPaise,
          currency: 'INR',
          method: 'online',
          status: 'created',
          provider: provider.id,
          providerOrderId: orderId,
        },
        overrideAccess: true,
        req,
      })
    }
    return {
      next: 'pay',
      enrollment,
      url: provider.checkoutUrl(
        { ...order, orderId },
        `${env.NEXT_PUBLIC_SERVER_URL}${instalmentsPath(enrollment.reference!)}`,
      ),
    }
  })
}

/**
 * Background job (every 10 minutes): reminders before and on each due date,
 * and overdue handling once an instalment is still unpaid OVERDUE_GRACE_DAYS
 * after its due date — the instalment and the enrolment's balance turn overdue
 * (recordings and notes pause; live classes stay open), the learner is emailed
 * and staff are alerted. Idempotent: each instalment is locked and re-checked,
 * and each email is recorded on it in the same transaction that queues it.
 */
export async function sweepInstalments(
  payload: Payload,
  now = new Date(),
): Promise<{ reminded: number; overdue: number }> {
  const today = instituteToday(now)
  const { docs: candidates } = await payload.find({
    collection: 'instalments',
    where: {
      and: [
        { status: { equals: 'scheduled' } },
        { dueOn: { less_than_equal: addDays(today, INSTALMENT_REMINDER_DAYS) } },
        { 'enrollment.status': { in: COLLECTING } },
        {
          or: [
            { dueOn: { less_than_equal: addDays(today, -OVERDUE_GRACE_DAYS) } },
            {
              and: [
                { dueOn: { less_than_equal: today } },
                { dueReminderSentAt: { exists: false } },
              ],
            },
            {
              and: [{ dueOn: { greater_than: today } }, { reminderSentAt: { exists: false } }],
            },
          ],
        },
      ],
    },
    sort: 'dueOn',
    depth: 0,
    limit: 200,
    overrideAccess: true,
  })
  let reminded = 0
  let overdue = 0
  for (const candidate of candidates) {
    await withTransaction(payload, async (req) => {
      await lockEnrollmentRow(req, idOf(candidate.enrollment))
      const instalment = await lockInstalment(req, candidate.id)
      if (instalment.status !== 'scheduled') return
      const enrollment = (await payload.findByID({
        collection: 'enrollments',
        id: idOf(instalment.enrollment),
        depth: 0,
        overrideAccess: true,
        req,
      })) as Enrollment
      if (!COLLECTING.includes(enrollment.status)) return

      if (isPastGrace(instalment.dueOn, today)) {
        const status = nextInstalmentStatus(instalment.status, 'grace_ended')
        await payload.update({
          collection: 'instalments',
          id: instalment.id,
          data: { status, overdueAt: now.toISOString() },
          overrideAccess: true,
          req,
        })
        await audit({
          req,
          action: 'instalment.overdue',
          entity: { type: 'instalments', id: instalment.id },
          before: { status: instalment.status },
          after: { status, number: instalment.number, dueOn: instalment.dueOn },
        })
        await syncBalance(req, enrollment.id)
        await queueEmail(req, 'instalment.overdue', instalment.id)
        await queueEmail(req, 'instalment.staffAlert', instalment.id)
        overdue++
        return
      }

      const reminder = reminderFor(instalment.dueOn, today, {
        before: !!instalment.reminderSentAt,
        due: !!instalment.dueReminderSentAt,
      })
      if (!reminder) return
      await payload.update({
        collection: 'instalments',
        id: instalment.id,
        data:
          reminder === 'due'
            ? {
                dueReminderSentAt: now.toISOString(),
                reminderSentAt: instalment.reminderSentAt ?? now.toISOString(),
              }
            : { reminderSentAt: now.toISOString() },
        overrideAccess: true,
        req,
      })
      await queueEmail(
        req,
        reminder === 'due' ? 'instalment.due' : 'instalment.reminder',
        instalment.id,
      )
      reminded++
    })
  }
  return { reminded, overdue }
}

/** One instalment as its learner sees it. */
export type InstalmentView = {
  id: number
  number: number
  of: number
  amountPaise: number
  dueOn: string
  status: Instalment['status']
  paidAt: string | null
  receiptNumber: string | null
  /** A payment for it is being confirmed by the bank. */
  processing: boolean
}

/** An enrolment's instalment plan as its learner (or staff) sees it. */
export type InstalmentPlanView = {
  enrollmentId: number
  reference: string
  balanceStatus: BalanceStatus
  totalPaise: number
  paidPaise: number
  instalments: InstalmentView[]
  /** The next unpaid instalment, payable online while the enrolment is confirmed. */
  next: InstalmentView | null
  /** The learner may pay `next` now (confirmed or completed, nothing processing). */
  canPay: boolean
  /** Paid at the institute's office only: a fee set after a consultation (D115). */
  office: boolean
}

/**
 * The instalment plans of the given enrolments that the user may see (access
 * control on: learners only their own; staff any), keyed by enrolment id.
 * Enrolments paid in full are left out. Uncached: amounts and states change.
 */
export async function instalmentPlansFor(
  payload: Payload,
  user: User,
  enrollmentIds: number[],
): Promise<Map<number, InstalmentPlanView>> {
  const plans = new Map<number, InstalmentPlanView>()
  if (!enrollmentIds.length) return plans
  const [{ docs: enrollments }, { docs: parts }, { docs: payments }] = await Promise.all([
    payload.find({
      collection: 'enrollments',
      where: {
        id: { in: enrollmentIds },
        or: [
          { paymentPlan: { equals: 'instalments' } },
          { feeStatus: { in: ['awaiting_first', 'paying'] } },
        ],
      },
      depth: 0,
      pagination: false,
      user,
      overrideAccess: false,
    }),
    payload.find({
      collection: 'instalments',
      where: { enrollment: { in: enrollmentIds } },
      sort: 'number',
      depth: 0,
      pagination: false,
      user,
      overrideAccess: false,
    }),
    payload.find({
      collection: 'payments',
      where: { enrollment: { in: enrollmentIds }, instalment: { exists: true } },
      depth: 0,
      pagination: false,
      user,
      overrideAccess: false,
    }),
  ])
  for (const enrollment of enrollments) {
    const own = parts.filter((part) => idOf(part.enrollment) === enrollment.id)
    const views: InstalmentView[] = own.map((part) => {
      const paidBy = part.payment
        ? payments.find((payment) => payment.id === idOf(part.payment!))
        : undefined
      return {
        id: part.id,
        number: part.number,
        of: own.length,
        amountPaise: part.amountPaise,
        dueOn: part.dueOn,
        status: part.status,
        paidAt: part.paidAt ?? null,
        receiptNumber: paidBy?.receiptNumber ?? null,
        processing: payments.some(
          (payment) =>
            payment.instalment != null &&
            idOf(payment.instalment) === part.id &&
            payment.status === 'pending',
        ),
      }
    })
    const next = views.find((part) => OWED_INSTALMENT_STATUSES.includes(part.status)) ?? null
    plans.set(enrollment.id, {
      enrollmentId: enrollment.id,
      reference: enrollment.reference ?? '',
      balanceStatus: (enrollment.balanceStatus ?? 'on_track') as BalanceStatus,
      totalPaise: enrollment.agreedFeePaise ?? enrollment.totalPaise,
      paidPaise: views
        .filter((part) => part.status === 'paid')
        .reduce((sum, part) => sum + part.amountPaise, 0),
      instalments: views,
      next,
      // Online only while online payment is open and a gateway is set up (D135); else at the office.
      canPay:
        ONLINE_ENROLMENT_OPEN &&
        paymentProvider() !== null &&
        !enrollment.feeStatus &&
        !!next &&
        !next.processing &&
        COLLECTING.includes(enrollment.status),
      office: !!enrollment.feeStatus,
    })
  }
  return plans
}
