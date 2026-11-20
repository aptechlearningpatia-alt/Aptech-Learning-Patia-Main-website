import { sql } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'

import { txDb, withTransaction } from '@/lib/db'
import { env } from '@/lib/env'
import type { Batch, Course, Enrollment, Payment, Refund, User } from '@/payload-types'

import { audit } from '../audit/audit'
import { enrolDonePath } from '../catalog/programmes'
import {
  canApplyPaymentEvent,
  type PaymentEvent,
  nextPaymentStatus,
  receiptNumber,
  SEAT_HOLD_MINUTES,
} from '../enrollment/rules'
import {
  closePendingEnrollment,
  confirmEnrollmentPayment,
  lockEnrollment,
  SeatLostError,
  startEnrollment,
  type StartEnrollmentInput,
} from '../enrollment/service'
import { queueEmail } from '../notifications/queue'
import {
  applyLaterInstalmentPayment,
  type InstalmentPaymentProblem,
  lockInstalment,
  markInstalmentPaid,
  scheduleOf,
} from './instalments'
import { startFeeLater } from './fee-later'
import { INTRO_OFFER_CODE } from './intro-offer'
import { type PaymentProvider, paymentProvider, type ProviderEvent } from './provider'

/** Online payment isn't available (no gateway configured). */
export class PaymentsUnavailableError extends Error {
  constructor() {
    super('Online payment is not available')
    this.name = 'PaymentsUnavailableError'
  }
}

/** Where to send the learner next: the gateway, or the enrollment's status page. */
export type CheckoutStep =
  | { next: 'pay'; url: string; enrollment: Enrollment }
  | { next: 'status'; enrollment: Enrollment; jobIds: (number | string)[] }

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)

/** The page a learner returns to from the gateway: the enrol flow's done step (M25). */
export const checkoutStatusPath = enrolDonePath

/**
 * Start checkout for a batch (or resume an open one) and decide where the
 * learner goes next. Safe to call repeatedly: double clicks reuse the same
 * enrollment, seat hold and unpaid order.
 */
export async function beginCheckout(
  payload: Payload,
  input: StartEnrollmentInput,
): Promise<CheckoutStep & { resumed: boolean }> {
  const provider = paymentProvider()
  if (!provider) throw new PaymentsUnavailableError()
  const { enrollment, resumed } = await startEnrollment(payload, input)
  return { ...(await payForEnrollment(payload, provider, enrollment.id, input.userId)), resumed }
}

/**
 * Send the learner to pay for their pending enrollment. Reuses an unpaid
 * order, or opens a new one after a failed attempt. A free enrollment (100%
 * discount) is confirmed straight away, since there is nothing to pay.
 */
export async function payForEnrollment(
  payload: Payload,
  provider: PaymentProvider,
  enrollmentId: number,
  userId: number,
  now = new Date(),
): Promise<CheckoutStep> {
  return withTransaction(payload, async (req) => {
    // One checkout attempt at a time per enrollment.
    await (
      await txDb(req)
    ).execute(sql`select id from enrollments where id = ${enrollmentId} for update`)
    const enrollment = (await payload.findByID({
      collection: 'enrollments',
      id: enrollmentId,
      depth: 2,
      overrideAccess: true,
      req,
    })) as Enrollment
    if (idOf(enrollment.student) !== userId) throw new Error('Enrollment belongs to someone else')
    const live =
      enrollment.status === 'pending_payment' &&
      !!enrollment.holdExpiresAt &&
      new Date(enrollment.holdExpiresAt) > now
    if (!live) return { next: 'status', enrollment, jobIds: [] }

    if (enrollment.totalPaise === 0) {
      const confirmed = await confirmEnrollmentPayment(req, enrollment.id, now)
      // A seat taken free under the introductory offer: the fee is set after a consultation (D115).
      if (enrollment.discountCode === INTRO_OFFER_CODE) await startFeeLater(req, confirmed, now)
      const jobId = await queueEmail(req, 'enrollment.confirmed', enrollment.id)
      return { next: 'status', enrollment: confirmed, jobIds: [jobId] }
    }

    const { docs: attempts } = await payload.find({
      collection: 'payments',
      where: {
        enrollment: { equals: enrollment.id },
        status: { in: ['created', 'pending', 'succeeded'] },
      },
      sort: '-createdAt',
      depth: 0,
      overrideAccess: true,
      req,
    })
    if (attempts.some((p) => p.status !== 'created'))
      return { next: 'status', enrollment, jobIds: [] }

    const batch = enrollment.batch as Batch
    const course = enrollment.course as Course
    // Paying in instalments: this checkout pays the first one (D91).
    const first =
      enrollment.paymentPlan === 'instalments'
        ? ((await scheduleOf(req, enrollment.id))[0] ?? null)
        : null
    if (enrollment.paymentPlan === 'instalments' && !first)
      throw new Error(`Enrollment ${enrollment.id} has no instalment schedule`)
    const order = {
      amountPaise: first?.amountPaise ?? enrollment.totalPaise,
      currency: 'INR' as const,
      receipt: first ? `${enrollment.reference}-1` : enrollment.reference!,
      description: first
        ? `${course.title} (${batch.code}), instalment 1`
        : `${course.title} (${batch.code})`,
    }
    let orderId = attempts[0]?.providerOrderId
    if (!orderId) {
      orderId = (await provider.createOrder(order)).orderId
      await payload.create({
        collection: 'payments',
        data: {
          enrollment: enrollment.id,
          instalment: first?.id,
          amountPaise: order.amountPaise,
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
        `${env.NEXT_PUBLIC_SERVER_URL}${checkoutStatusPath(enrollment.reference!)}`,
      ),
    }
  })
}

const EVENT_TRANSITION: Record<ProviderEvent['type'], PaymentEvent> = {
  'payment.succeeded': 'provider_succeeded',
  'payment.failed': 'provider_failed',
  'payment.pending': 'provider_pending',
}

export type WebhookOutcome =
  | 'applied'
  | 'duplicate'
  | 'ignored'
  | 'unknown_order'
  | 'amount_mismatch'
  | 'seat_lost'

export type WebhookResult = {
  outcome: WebhookOutcome
  status?: Payment['status']
  courseId?: number
  jobIds: (number | string)[]
}

/**
 * Apply a verified gateway event. Idempotent: the payment row is locked and
 * each event id is processed once, so repeated or concurrent deliveries change
 * nothing. Events that would move a payment backwards (e.g. "failed" after
 * "succeeded") are recorded and ignored. A success confirms the enrollment; if
 * the seat has gone meanwhile, a full refund is requested instead.
 */
export async function handlePaymentEvent(
  payload: Payload,
  providerId: PaymentProvider['id'],
  event: ProviderEvent,
  now = new Date(),
): Promise<WebhookResult> {
  return withTransaction(payload, async (req) => {
    const locked = await (
      await txDb(req)
    ).execute<{ id: number }>(sql`
      select id from payments
       where provider = ${providerId} and provider_order_id = ${event.orderId}
       for update
    `)
    const seen = await payload.count({
      collection: 'payment-events',
      where: { eventId: { equals: event.id } },
      overrideAccess: true,
      req,
    })
    if (seen.totalDocs) return { outcome: 'duplicate', jobIds: [] }

    const record = (outcome: Exclude<WebhookOutcome, 'duplicate'>, paymentId?: number) =>
      payload.create({
        collection: 'payment-events',
        data: {
          provider: providerId,
          eventId: event.id,
          type: event.type,
          orderId: event.orderId,
          payment: paymentId,
          outcome,
          body: event,
        },
        overrideAccess: true,
        req,
      })

    const paymentId = locked.rows[0]?.id
    if (!paymentId) {
      await record('unknown_order')
      return { outcome: 'unknown_order', jobIds: [] }
    }
    const payment = (await payload.findByID({
      collection: 'payments',
      id: paymentId,
      depth: 0,
      overrideAccess: true,
      req,
    })) as Payment
    const enrollmentId = idOf(payment.enrollment)

    if (event.amountPaise !== payment.amountPaise || event.currency !== payment.currency) {
      await record('amount_mismatch', payment.id)
      await audit({
        req,
        action: 'payment.amount_mismatch',
        entity: { type: 'payments', id: payment.id },
        after: { expected: payment.amountPaise, received: event.amountPaise, event: event.id },
      })
      return { outcome: 'amount_mismatch', jobIds: [] }
    }

    const transition = EVENT_TRANSITION[event.type]
    if (!canApplyPaymentEvent(payment.status, transition)) {
      await record('ignored', payment.id)
      return { outcome: 'ignored', status: payment.status, jobIds: [] }
    }
    const status = nextPaymentStatus(payment.status, transition)
    const paidAt = status === 'succeeded' ? new Date(event.occurredAt) : null
    await payload.update({
      collection: 'payments',
      id: payment.id,
      data: {
        status,
        providerPaymentId: event.paymentId ?? payment.providerPaymentId,
        failureReason: status === 'failed' ? (event.failureReason ?? null) : null,
        ...(paidAt && {
          paidAt: paidAt.toISOString(),
          receiptNumber: receiptNumber(payment.id, paidAt),
        }),
      },
      overrideAccess: true,
      req,
    })
    await audit({
      req,
      action: `payment.${status}`,
      entity: { type: 'payments', id: payment.id },
      before: { status: payment.status },
      after: { status, amountPaise: payment.amountPaise, event: event.id },
    })

    const enrollment = (await payload.findByID({
      collection: 'enrollments',
      id: enrollmentId,
      depth: 0,
      overrideAccess: true,
      req,
    })) as Enrollment
    const result: WebhookResult = {
      outcome: 'applied',
      status,
      courseId: idOf(enrollment.course),
      jobIds: [],
    }

    const instalmentId = payment.instalment == null ? null : idOf(payment.instalment)
    // Locks in the same order as every other instalment change: enrolment, then instalment.
    if (instalmentId) await lockEnrollment(req, enrollmentId)
    const instalment = instalmentId ? await lockInstalment(req, instalmentId) : null
    const paidRecord = { id: payment.id, paidAt: paidAt?.toISOString() ?? null }

    if (status === 'succeeded' && instalment && instalment.number > 1) {
      // A later instalment (D91): credited once; a second payment for it is refunded.
      const problem = await applyLaterInstalmentPayment(req, instalment.id, paidRecord, now)
      if (problem) {
        result.outcome = 'seat_lost'
        const refund = await requestUnusablePaymentRefund(req, payment, problem)
        result.status = 'refund_pending'
        result.jobIds.push(
          await queueEmail(req, 'payment.seatLost', payment.id),
          await queueEmail(req, 'refund.staffAlert', refund.id),
        )
      } else {
        result.jobIds.push(await queueEmail(req, 'instalment.paid', payment.id))
      }
    } else if (status === 'succeeded') {
      // A second successful payment for a seat that's already paid (e.g. an old order paid
      // late) — for an instalment plan, a second payment of its first instalment.
      const alreadyPaid = await payload.count({
        collection: 'payments',
        where: {
          enrollment: { equals: enrollmentId },
          id: { not_equals: payment.id },
          status: { in: ['succeeded', 'refund_pending', 'partially_refunded'] },
          ...(instalment && { instalment: { equals: instalment.id } }),
        },
        overrideAccess: true,
        req,
      })
      // An order opened under the other payment plan (voided when the learner switched) and paid late.
      const planChanged = !!instalment !== (enrollment.paymentPlan === 'instalments')
      let refundReason: RefundReason | null = alreadyPaid.totalDocs
        ? 'paid_twice'
        : planChanged
          ? 'enrollment_closed'
          : null
      if (!refundReason) {
        try {
          await confirmEnrollmentPayment(req, enrollmentId, now)
          if (instalment) await markInstalmentPaid(req, instalment, paidRecord, now)
          result.jobIds.push(await queueEmail(req, 'enrollment.confirmed', enrollmentId))
        } catch (error) {
          if (!(error instanceof SeatLostError)) throw error
          refundReason = error.reason
          // An unpaid checkout that lapsed is closed now rather than by the next sweep.
          const current = (await payload.findByID({
            collection: 'enrollments',
            id: enrollmentId,
            depth: 0,
            overrideAccess: true,
            req,
          })) as Enrollment
          if (current.status === 'pending_payment')
            await closePendingEnrollment(req, current, 'hold_expired', now)
        }
      }
      if (refundReason) {
        result.outcome = 'seat_lost'
        const refund = await requestUnusablePaymentRefund(req, payment, refundReason)
        result.status = 'refund_pending'
        result.jobIds.push(
          await queueEmail(req, 'payment.seatLost', payment.id),
          await queueEmail(req, 'refund.staffAlert', refund.id),
        )
      }
    } else if (status === 'pending' && enrollment.status === 'pending_payment') {
      // The bank is confirming: keep the seat from now, without waiting for the sweep.
      const expiresAt = new Date(now.getTime() + SEAT_HOLD_MINUTES * 60_000).toISOString()
      if (enrollment.holdExpiresAt && new Date(enrollment.holdExpiresAt) > now) {
        await payload.update({
          collection: 'seat-holds',
          where: { enrollment: { equals: enrollmentId }, status: { equals: 'active' } },
          data: { expiresAt },
          overrideAccess: true,
          req,
        })
        await payload.update({
          collection: 'enrollments',
          id: enrollmentId,
          data: { holdExpiresAt: expiresAt },
          overrideAccess: true,
          req,
        })
      }
    } else if (status === 'failed' && enrollment.status === 'pending_payment') {
      result.jobIds.push(await queueEmail(req, 'payment.failed', payment.id))
    }

    await record(result.outcome as Exclude<WebhookOutcome, 'duplicate'>, payment.id)
    return result
  })
}

type RefundReason = 'seat_taken' | InstalmentPaymentProblem

const REFUND_REASONS: Record<RefundReason, string> = {
  seat_taken: 'Paid after the seat hold ended and the batch had filled. Full refund due.',
  enrollment_closed:
    'Paid for an enrollment that had already been cancelled or replaced. Full refund due.',
  paid_twice:
    'A second payment for an enrollment (or one of its instalments) that was already paid. Full refund due.',
}

/** Money arrived that can't buy a seat: mark the payment for a full refund and ask staff to send it. */
async function requestUnusablePaymentRefund(
  req: PayloadRequest,
  payment: Payment,
  reason: RefundReason,
): Promise<Refund> {
  const status = nextPaymentStatus('succeeded', 'refund_requested')
  await req.payload.update({
    collection: 'payments',
    id: payment.id,
    data: { status },
    overrideAccess: true,
    req,
  })
  const refund = await req.payload.create({
    collection: 'refunds',
    data: {
      enrollment: payment.enrollment,
      payment: payment.id,
      amountPaise: payment.amountPaise,
      reason: REFUND_REASONS[reason],
      status: 'requested',
    },
    overrideAccess: true,
    req,
  })
  await audit({
    req,
    action: 'refund.requested',
    entity: { type: 'refunds', id: refund.id },
    after: { payment: payment.id, amountPaise: payment.amountPaise, reason },
  })
  return refund
}

/** What the learner sees after checkout. */
export type CheckoutState =
  | 'confirmed'
  | 'refund_requested'
  | 'processing'
  | 'failed'
  | 'awaiting_payment'
  | 'awaiting_offline'
  | 'expired'
  | 'seat_lost'
  | 'withdrawn'
  | 'closed'

/** The learner-facing state of an enrollment, from its status and its payment attempts (newest first). */
export function checkoutState(
  enrollment: Pick<Enrollment, 'status' | 'holdExpiresAt' | 'closeReason' | 'paymentRoute'>,
  payments: Pick<Payment, 'status'>[],
  now = new Date(),
): CheckoutState {
  const latest = payments[0]?.status
  switch (enrollment.status) {
    case 'confirmed':
    case 'completed':
      // A refund of a duplicate payment isn't a cancellation: the seat is still paid for.
      return payments.some((p) => p.status === 'refund_pending') &&
        !payments.some((p) => p.status === 'succeeded' || p.status === 'partially_refunded')
        ? 'refund_requested'
        : 'confirmed'
    case 'pending_payment':
      if (latest === 'pending') return 'processing'
      if (!enrollment.holdExpiresAt || new Date(enrollment.holdExpiresAt) <= now) return 'expired'
      if (enrollment.paymentRoute === 'offline') return 'awaiting_offline'
      return latest === 'failed' ? 'failed' : 'awaiting_payment'
    case 'cancelled':
      if (payments.some((p) => ['succeeded', 'refund_pending', 'refunded'].includes(p.status)))
        return 'seat_lost'
      return enrollment.closeReason === 'hold_expired' ? 'expired' : 'closed'
    case 'withdrawn':
      return 'withdrawn'
    default:
      return 'closed'
  }
}

export type CheckoutStatus = {
  state: CheckoutState
  enrollment: Enrollment
  batch: Batch
  course: Course
  payments: Payment[]
}

/**
 * A learner's own enrollment by reference, with its payments, or null when it
 * doesn't exist or isn't theirs. Access control decides; staff see any.
 */
export async function getCheckoutStatus(
  payload: Payload,
  user: User,
  reference: string,
  now = new Date(),
): Promise<CheckoutStatus | null> {
  if (!/^LH-\d{4}-\d{6}$/.test(reference)) return null
  const { docs } = await payload.find({
    collection: 'enrollments',
    where: { reference: { equals: reference } },
    depth: 0,
    limit: 1,
    user,
    overrideAccess: false,
  })
  const enrollment = docs[0]
  if (!enrollment) return null
  const [batch, course, { docs: payments }] = await Promise.all([
    payload.findByID({
      collection: 'batches',
      id: idOf(enrollment.batch),
      depth: 0,
      overrideAccess: true,
    }),
    payload.findByID({
      collection: 'courses',
      id: idOf(enrollment.course),
      depth: 0,
      overrideAccess: true,
    }),
    payload.find({
      collection: 'payments',
      where: { enrollment: { equals: enrollment.id } },
      sort: '-createdAt',
      depth: 0,
      user,
      overrideAccess: false,
    }),
  ])
  return {
    state: checkoutState(enrollment, payments, now),
    enrollment,
    batch: batch as Batch,
    course: course as Course,
    payments,
  }
}

/** The learner's live (pending, confirmed or completed) enrollment in a batch, if any. */
export async function currentEnrollmentFor(
  payload: Payload,
  user: User,
  batchId: number,
): Promise<Enrollment | null> {
  const { docs } = await payload.find({
    collection: 'enrollments',
    where: {
      batch: { equals: batchId },
      student: { equals: user.id },
      status: { in: ['pending_payment', 'confirmed', 'completed'] },
    },
    sort: '-createdAt',
    depth: 0,
    limit: 1,
    user,
    overrideAccess: false,
  })
  return docs[0] ?? null
}
