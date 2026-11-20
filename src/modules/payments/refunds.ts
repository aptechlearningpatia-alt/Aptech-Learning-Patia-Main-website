import { sql } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'

import { txDb, withTransaction } from '@/lib/db'
import { todayIn } from '@/lib/time'
import type { Batch, Enrollment, Payment, Refund } from '@/payload-types'

import { audit } from '../audit/audit'
import { nextEnrollmentStatus, nextPaymentStatus } from '../enrollment/rules'
import { closePendingEnrollment } from '../enrollment/service'
import { queueEmail } from '../notifications/queue'
import { cancelOwedInstalments } from './instalments'
import { actAsStaff, PaymentActionError } from './offline'
import { paymentProvider } from './provider'
import { type RefundSuggestion, suggestRefund } from './refund-rules'

export type RefundErrorCode =
  | 'not_refundable'
  | 'already_requested'
  | 'not_open'
  | 'amount'
  | 'reference_required'
  | 'gateway_unavailable'
  | 'reason_required'

/** A refund action that can't go ahead. `code` explains why. */
export class RefundError extends Error {
  constructor(readonly code: RefundErrorCode) {
    super(`Refund refused: ${code}`)
    this.name = 'RefundError'
  }
}

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)
const lock = async (
  req: PayloadRequest,
  table: 'enrollments' | 'refunds' | 'payments',
  id: number,
) => (await txDb(req)).execute(sql`select id from ${sql.raw(table)} where id = ${id} for update`)

/** Days between two calendar dates (b − a). */
const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)

/** One payment that still has money to give back. */
export type RefundablePayment = { payment: Payment; refundablePaise: number }

export type RefundQuote = {
  /** The newest payment with money left to refund. */
  payment: Payment
  /** Every payment with money left (one per paid instalment; newest first). */
  payments: RefundablePayment[]
  /** Paid and not yet refunded, over all payments. */
  refundablePaise: number
  suggestion: RefundSuggestion
}

/**
 * What a confirmed enrollment could get back today under the refund policy,
 * or null when nothing was paid (or everything is already refunded). With
 * instalments, every paid instalment counts (D91).
 */
export async function refundQuote(
  payload: Payload,
  enrollmentId: number,
  now = new Date(),
  req?: PayloadRequest,
): Promise<RefundQuote | null> {
  const enrollment = (await payload.findByID({
    collection: 'enrollments',
    id: enrollmentId,
    depth: 1,
    overrideAccess: true,
    req,
  })) as Enrollment
  const { docs } = await payload.find({
    collection: 'payments',
    where: {
      enrollment: { equals: enrollmentId },
      status: { in: ['succeeded', 'partially_refunded'] },
    },
    sort: '-paidAt',
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const payments = docs
    .map((payment) => ({
      payment,
      refundablePaise: payment.amountPaise - (payment.refundedPaise ?? 0),
    }))
    .filter((entry) => entry.refundablePaise > 0)
  if (!payments.length) return null
  const refundablePaise = payments.reduce((sum, entry) => sum + entry.refundablePaise, 0)

  const batch = enrollment.batch as Batch
  const sessions = await payload.find({
    collection: 'class-sessions',
    where: { batch: { equals: batch.id }, status: { not_equals: 'cancelled' } },
    depth: 0,
    limit: 500,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const classesHeld = sessions.docs.filter((s) => new Date(s.startsAt) <= now).length
  return {
    payment: payments[0]!.payment,
    payments,
    refundablePaise,
    suggestion: suggestRefund({
      refundablePaise,
      daysUntilStart: daysBetween(todayIn(batch.timezone, now), batch.startDate),
      classesHeld,
      totalClasses: sessions.docs.length,
    }),
  }
}

/**
 * Split a refund over the payments it comes from, newest first, never more
 * than each has left. With one payment (paid in full) it is that payment.
 */
export function splitRefund(
  payments: readonly RefundablePayment[],
  amountPaise: number,
): { payment: Payment; amountPaise: number }[] {
  let left = amountPaise
  const parts: { payment: Payment; amountPaise: number }[] = []
  for (const entry of payments) {
    if (left <= 0) break
    const share = Math.min(left, entry.refundablePaise)
    parts.push({ payment: entry.payment, amountPaise: share })
    left -= share
  }
  return parts
}

/**
 * Ask to cancel a paid enrollment and get money back — by the learner, or by
 * staff on their behalf (who may set the amount). The learner keeps their
 * seat until staff approve. Staff are alerted. With instalments, one refund
 * request is opened per paid instalment that money comes back from (D91);
 * the returned refund is the first of them.
 */
export async function requestRefund(
  payload: Payload,
  input: {
    enrollmentId: number
    actorId: number
    reason: string
    /** Staff only: the amount to request instead of the policy's suggestion. */
    amountPaise?: number
    now?: Date
  },
): Promise<{ refund: Refund; jobIds: (number | string)[] }> {
  const now = input.now ?? new Date()
  const reason = input.reason.trim()
  if (!reason) throw new RefundError('reason_required')
  return withTransaction(payload, async (req) => {
    const actor = await payload.findByID({
      collection: 'users',
      id: input.actorId,
      overrideAccess: true,
      req,
    })
    req.user = { ...actor, collection: 'users' }
    const isStaff = actor.role === 'admin' || actor.role === 'staff'
    await lock(req, 'enrollments', input.enrollmentId)
    const enrollment = (await payload.findByID({
      collection: 'enrollments',
      id: input.enrollmentId,
      depth: 0,
      overrideAccess: true,
      req,
    })) as Enrollment
    if (!isStaff && idOf(enrollment.student) !== actor.id) throw new RefundError('not_refundable')
    if (enrollment.status !== 'confirmed') throw new RefundError('not_refundable')
    const open = await payload.count({
      collection: 'refunds',
      where: { enrollment: { equals: enrollment.id }, status: { equals: 'requested' } },
      overrideAccess: true,
      req,
    })
    if (open.totalDocs) throw new RefundError('already_requested')

    const quote = await refundQuote(payload, enrollment.id, now, req)
    if (!quote) throw new RefundError('not_refundable')
    const amountPaise =
      isStaff && input.amountPaise !== undefined
        ? input.amountPaise
        : (quote.suggestion.amountPaise ?? quote.refundablePaise)
    if (!Number.isInteger(amountPaise) || amountPaise <= 0 || amountPaise > quote.refundablePaise)
      throw new RefundError('amount')

    const refunds: Refund[] = []
    const jobIds: (number | string)[] = []
    for (const part of splitRefund(quote.payments, amountPaise)) {
      await lock(req, 'payments', part.payment.id)
      await payload.update({
        collection: 'payments',
        id: part.payment.id,
        data: { status: nextPaymentStatus(part.payment.status, 'refund_requested') },
        overrideAccess: true,
        req,
      })
      const refund = await payload.create({
        collection: 'refunds',
        data: {
          enrollment: enrollment.id,
          payment: part.payment.id,
          amountPaise: part.amountPaise,
          reason: reason.slice(0, 2000),
          status: 'requested',
          requestedBy: actor.id,
        },
        overrideAccess: true,
        req,
      })
      await audit({
        req,
        action: 'refund.requested',
        entity: { type: 'refunds', id: refund.id },
        after: {
          enrollment: enrollment.reference,
          payment: part.payment.id,
          amountPaise: part.amountPaise,
          totalPaise: amountPaise,
          policy: quote.suggestion.rule,
          by: isStaff ? 'staff' : 'learner',
        },
      })
      refunds.push(refund)
      jobIds.push(await queueEmail(req, 'refund.staffAlert', refund.id))
    }
    return { refund: refunds[0]!, jobIds }
  })
}

/**
 * Staff approve a refund: the money goes back through the payment gateway
 * (online payments) or is recorded as paid back offline. The enrollment is
 * withdrawn, which frees its seat, and the learner is emailed.
 */
export async function approveRefund(
  payload: Payload,
  staffId: number,
  input: {
    refundId: number
    amountPaise: number
    method: 'gateway' | 'offline'
    reference?: string
    note?: string
    now?: Date
  },
): Promise<{ refund: Refund; jobIds: (number | string)[] }> {
  const now = input.now ?? new Date()
  return withTransaction(payload, async (req) => {
    await actAsStaff(req, staffId)
    await lock(req, 'refunds', input.refundId)
    const refund = (await payload.findByID({
      collection: 'refunds',
      id: input.refundId,
      depth: 0,
      overrideAccess: true,
      req,
    })) as Refund
    if (refund.status !== 'requested') throw new RefundError('not_open')
    await lock(req, 'payments', idOf(refund.payment))
    const payment = (await payload.findByID({
      collection: 'payments',
      id: idOf(refund.payment),
      depth: 0,
      overrideAccess: true,
      req,
    })) as Payment
    const alreadyRefunded = payment.refundedPaise ?? 0
    const refundable = payment.amountPaise - alreadyRefunded
    if (
      !Number.isInteger(input.amountPaise) ||
      input.amountPaise <= 0 ||
      input.amountPaise > refundable
    )
      throw new RefundError('amount')

    let providerRefundId: string | null = null
    const reference = input.reference?.trim() || null
    if (input.method === 'gateway') {
      const provider = paymentProvider()
      if (
        !provider ||
        payment.method !== 'online' ||
        payment.provider !== provider.id ||
        !payment.providerPaymentId
      )
        throw new RefundError('gateway_unavailable')
      providerRefundId = (
        await provider.refund({
          paymentId: payment.providerPaymentId,
          amountPaise: input.amountPaise,
        })
      ).refundId
    } else if (!reference) {
      throw new RefundError('reference_required')
    }

    const refundedPaise = alreadyRefunded + input.amountPaise
    const paymentStatus = nextPaymentStatus(
      payment.status,
      refundedPaise >= payment.amountPaise ? 'refund_completed_full' : 'refund_completed_partial',
    )
    await payload.update({
      collection: 'payments',
      id: payment.id,
      data: { status: paymentStatus, refundedPaise },
      overrideAccess: true,
      req,
    })
    const processed = await payload.update({
      collection: 'refunds',
      id: refund.id,
      data: {
        status: 'processed',
        amountPaise: input.amountPaise,
        method: input.method,
        reference,
        providerRefundId,
        decidedBy: staffId,
        decisionNote: input.note?.trim() || null,
        processedAt: now.toISOString(),
      },
      overrideAccess: true,
      req,
    })
    await audit({
      req,
      action: 'refund.processed',
      entity: { type: 'refunds', id: refund.id },
      before: { status: refund.status, amountPaise: refund.amountPaise },
      after: {
        status: 'processed',
        amountPaise: input.amountPaise,
        method: input.method,
        paymentStatus,
      },
    })

    const enrollment = (await payload.findByID({
      collection: 'enrollments',
      id: idOf(refund.enrollment),
      depth: 0,
      overrideAccess: true,
      req,
    })) as Enrollment
    if (enrollment.status === 'confirmed') await withdraw(req, enrollment, 'refunded', now)

    const jobIds = [await queueEmail(req, 'refund.processed', refund.id)]
    return { refund: processed, jobIds }
  })
}

/** Staff turn down a refund request; the learner keeps their seat and is told why. */
export async function rejectRefund(
  payload: Payload,
  staffId: number,
  input: { refundId: number; note: string; now?: Date },
): Promise<{ refund: Refund; jobIds: (number | string)[] }> {
  const note = input.note.trim()
  if (!note) throw new RefundError('reason_required')
  return withTransaction(payload, async (req) => {
    await actAsStaff(req, staffId)
    await lock(req, 'refunds', input.refundId)
    const refund = (await payload.findByID({
      collection: 'refunds',
      id: input.refundId,
      depth: 0,
      overrideAccess: true,
      req,
    })) as Refund
    if (refund.status !== 'requested') throw new RefundError('not_open')
    const payment = (await payload.findByID({
      collection: 'payments',
      id: idOf(refund.payment),
      depth: 0,
      overrideAccess: true,
      req,
    })) as Payment
    await payload.update({
      collection: 'payments',
      id: payment.id,
      data: {
        status: nextPaymentStatus(
          payment.status,
          (payment.refundedPaise ?? 0) > 0 ? 'refund_rejected_after_partial' : 'refund_rejected',
        ),
      },
      overrideAccess: true,
      req,
    })
    const rejected = await payload.update({
      collection: 'refunds',
      id: refund.id,
      data: {
        status: 'rejected',
        decidedBy: staffId,
        decisionNote: note.slice(0, 2000),
        processedAt: (input.now ?? new Date()).toISOString(),
      },
      overrideAccess: true,
      req,
    })
    await audit({
      req,
      action: 'refund.rejected',
      entity: { type: 'refunds', id: refund.id },
      before: { status: refund.status },
      after: { status: 'rejected', note },
    })
    const jobIds = [await queueEmail(req, 'refund.rejected', refund.id)]
    return { refund: rejected, jobIds }
  })
}

async function withdraw(req: PayloadRequest, enrollment: Enrollment, reason: string, now: Date) {
  const status = nextEnrollmentStatus(enrollment.status, 'withdrawn')
  await req.payload.update({
    collection: 'enrollments',
    id: enrollment.id,
    data: { status, closedAt: now.toISOString(), closeReason: reason },
    overrideAccess: true,
    req,
  })
  await audit({
    req,
    action: 'enrollment.withdrawn',
    entity: { type: 'enrollments', id: enrollment.id },
    before: { status: enrollment.status },
    after: { status, reason },
  })
  // Nothing more is collected from a learner who left (D91).
  await cancelOwedInstalments(req, enrollment.id)
}

/** Staff withdraw a paid learner without a refund (e.g. they leave after the refund window). Frees the seat. */
export async function withdrawWithoutRefund(
  payload: Payload,
  staffId: number,
  input: { enrollmentId: number; reason: string; now?: Date },
): Promise<{ jobIds: (number | string)[] }> {
  const reason = input.reason.trim()
  if (!reason) throw new RefundError('reason_required')
  return withTransaction(payload, async (req) => {
    await actAsStaff(req, staffId)
    await lock(req, 'enrollments', input.enrollmentId)
    const enrollment = (await payload.findByID({
      collection: 'enrollments',
      id: input.enrollmentId,
      depth: 0,
      overrideAccess: true,
      req,
    })) as Enrollment
    if (enrollment.status !== 'confirmed') throw new PaymentActionError('not_awaiting_payment')
    await withdraw(req, enrollment, reason.slice(0, 300), input.now ?? new Date())
    return { jobIds: [await queueEmail(req, 'enrollment.cancelled', enrollment.id)] }
  })
}

/**
 * Cancel an enrollment that hasn't been paid for, by the learner or by staff.
 * Frees the seat. Refused while a bank is still confirming a payment.
 */
export async function cancelUnpaidEnrollment(
  payload: Payload,
  input: { enrollmentId: number; actorId: number; now?: Date },
): Promise<{ jobIds: (number | string)[] }> {
  return withTransaction(payload, async (req) => {
    const actor = await payload.findByID({
      collection: 'users',
      id: input.actorId,
      overrideAccess: true,
      req,
    })
    req.user = { ...actor, collection: 'users' }
    const isStaff = actor.role === 'admin' || actor.role === 'staff'
    await lock(req, 'enrollments', input.enrollmentId)
    const enrollment = (await payload.findByID({
      collection: 'enrollments',
      id: input.enrollmentId,
      depth: 0,
      overrideAccess: true,
      req,
    })) as Enrollment
    if (!isStaff && idOf(enrollment.student) !== actor.id)
      throw new PaymentActionError('not_awaiting_payment')
    if (enrollment.status !== 'pending_payment')
      throw new PaymentActionError('not_awaiting_payment')
    const inFlight = await payload.count({
      collection: 'payments',
      where: { enrollment: { equals: enrollment.id }, status: { in: ['pending', 'succeeded'] } },
      overrideAccess: true,
      req,
    })
    if (inFlight.totalDocs) throw new PaymentActionError('payment_in_progress')
    await closePendingEnrollment(req, enrollment, 'cancelled', input.now ?? new Date())
    await payload.update({
      collection: 'inquiries',
      where: { enrollment: { equals: enrollment.id }, stage: { not_in: ['enrolled', 'closed'] } },
      data: { stage: 'closed' },
      overrideAccess: true,
      req,
    })
    return {
      jobIds: isStaff ? [await queueEmail(req, 'enrollment.cancelled', enrollment.id)] : [],
    }
  })
}
