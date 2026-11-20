import { sql } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest, Where } from 'payload'

import { txDb, withTransaction } from '@/lib/db'
import type { Batch, Course, Enrollment, User } from '@/payload-types'

import { audit } from '../audit/audit'
import { batchDisplayStatus, type BatchStatus } from '../batches/rules'
import { introOfferActive, introOfferRule } from '../payments/intro-offer'
import {
  type DiscountRejection,
  discountRejection,
  type DiscountRule,
  enrollmentReference,
  instalmentSchedule,
  instituteToday,
  nextEnrollmentStatus,
  nextPaymentStatus,
  normalizeCode,
  type PaymentPlan,
  type PriceQuote,
  MAX_OPEN_CHECKOUTS,
  quotePrice,
  SEAT_HOLD_MINUTES,
} from './rules'

export type EnrollmentErrorCode =
  | 'not_student'
  | 'not_verified'
  | 'batch_unavailable'
  | 'full'
  | 'already_enrolled'
  | 'discount_not_found'
  | 'too_many_pending'
  | 'instalments_unavailable'
  | DiscountRejection

/** Why an enrollment can't start. `code` maps to a message in the catalog. */
export class EnrollmentError extends Error {
  constructor(readonly code: EnrollmentErrorCode) {
    super(`Enrollment refused: ${code}`)
    this.name = 'EnrollmentError'
  }
}

/** Seats in use per batch: confirmed or completed enrollments plus live seat holds. */
export async function seatsTakenByBatch(
  db: Awaited<ReturnType<typeof txDb>>,
  batchIds: number[],
  now: Date,
): Promise<Map<number, number>> {
  const seats = new Map(batchIds.map((id) => [id, 0]))
  if (!batchIds.length) return seats
  const result = await db.execute<{ batch_id: number; taken: string }>(sql`
    select batch_id, count(*)::text as taken from (
      select batch_id from enrollments
       where batch_id in ${batchIds} and status in ('confirmed', 'completed')
      union all
      select batch_id from seat_holds
       where batch_id in ${batchIds} and status = 'active' and expires_at > ${now.toISOString()}
    ) used
    group by batch_id
  `)
  for (const row of result.rows) seats.set(Number(row.batch_id), Number(row.taken))
  return seats
}

const toRule = (doc: {
  code: string
  type: 'percent' | 'flat'
  value: number
  valuePaise?: number | null
  active?: boolean | null
  validFrom?: string | null
  validUntil?: string | null
  maxRedemptions?: number | null
  maxPerUser?: number | null
  minAmountRupees?: number | null
  courses?: (number | { id: number })[] | null
  batches?: (number | { id: number })[] | null
}): DiscountRule => ({
  code: doc.code,
  type: doc.type,
  value: doc.type === 'flat' ? (doc.valuePaise ?? 0) : doc.value,
  active: doc.active ?? false,
  validFrom: doc.validFrom,
  validUntil: doc.validUntil,
  maxRedemptions: doc.maxRedemptions,
  maxPerUser: doc.maxPerUser,
  minAmountPaise: doc.minAmountRupees != null ? Math.round(doc.minAmountRupees * 100) : null,
  courseIds: (doc.courses ?? []).map((c) => (typeof c === 'object' ? c.id : c)),
  batchIds: (doc.batches ?? []).map((b) => (typeof b === 'object' ? b.id : b)),
})

type DiscountContext = {
  code: string
  userId: number
  courseId: number
  batchId: number
  basePaise: number
  now: Date
}

/** The rule behind a discount code, checked for this learner and batch. Throws EnrollmentError when it can't be used. */
async function resolveDiscount(
  payload: Payload,
  req: PayloadRequest | undefined,
  { code: raw, userId, courseId, batchId, basePaise, now }: DiscountContext,
): Promise<DiscountRule> {
  const code = normalizeCode(raw)
  // Inside a checkout, lock the code so parallel checkouts can't both use its last redemption.
  if (req)
    await (
      await txDb(req)
    ).execute(sql`select id from discount_codes where code = ${code} for update`)
  const found = (
    await payload.find({
      collection: 'discount-codes',
      where: { code: { equals: code } },
      limit: 1,
      overrideAccess: true,
      req,
    })
  ).docs[0]
  if (!found) throw new EnrollmentError('discount_not_found')
  const rule = toRule(found)
  // Cancelled enrollments don't use up a code, and neither does this learner's own
  // unpaid checkout for this batch (it is resumed or replaced, not added to).
  const used: Where = {
    and: [
      { discountCode: { equals: code } },
      { status: { in: ['pending_payment', 'confirmed', 'completed'] } },
      {
        or: [
          { student: { not_equals: userId } },
          { batch: { not_equals: batchId } },
          { status: { not_equals: 'pending_payment' } },
        ],
      },
    ],
  }
  const [redemptions, userRedemptions] = await Promise.all([
    payload.count({ collection: 'enrollments', where: used, overrideAccess: true, req }),
    payload.count({
      collection: 'enrollments',
      where: { and: [used, { student: { equals: userId } }] },
      overrideAccess: true,
      req,
    }),
  ])
  const rejection = discountRejection(rule, {
    courseId,
    batchId,
    basePaise,
    redemptions: redemptions.totalDocs,
    userRedemptions: userRedemptions.totalDocs,
    now,
  })
  if (rejection) throw new EnrollmentError(rejection)
  return rule
}

/**
 * What a learner would pay for a batch, with an optional discount code,
 * without reserving anything. Throws EnrollmentError for an unusable code.
 */
export async function previewQuote(
  payload: Payload,
  input: { userId: number; batchId: number; discountCode?: string; now?: Date },
): Promise<PriceQuote> {
  const batch = (await payload.findByID({
    collection: 'batches',
    id: input.batchId,
    depth: 0,
    overrideAccess: true,
  })) as Batch
  const basePaise = batch.feePaise ?? 0
  // The introductory offer (D109) takes the place of any code while it is on.
  const rule = (await introOfferActive(payload))
    ? introOfferRule
    : input.discountCode?.trim()
      ? await resolveDiscount(payload, undefined, {
          code: input.discountCode,
          userId: input.userId,
          courseId: typeof batch.course === 'object' ? batch.course.id : batch.course,
          batchId: batch.id,
          basePaise,
          now: input.now ?? new Date(),
        })
      : null
  return quotePrice(basePaise, rule)
}

/** Lock an enrollment row for the rest of the transaction (the payment webhook and the hold sweep can race). */
export async function lockEnrollment(req: PayloadRequest, enrollmentId: number): Promise<void> {
  const db = await txDb(req)
  await db.execute(sql`select id from enrollments where id = ${enrollmentId} for update`)
}

async function lockBatch(req: PayloadRequest, batchId: number): Promise<void> {
  const db = await txDb(req)
  await db.execute(sql`select id from batches where id = ${batchId} for update`)
}

export type StartEnrollmentInput = {
  userId: number
  batchId: number
  discountCode?: string
  consentText: string
  now?: Date
  /** How long the seat is held; defaults to SEAT_HOLD_MINUTES. */
  holdMinutes?: number
  paymentRoute?: 'online' | 'offline'
  /** Pay in full (default) or in instalments (M26, D91). */
  paymentPlan?: PaymentPlan
  /** A staff member enrolling the learner: unconfirmed emails and closed or not-yet-open batches are allowed (never full ones). */
  staffId?: number
}

export type StartedEnrollment = { enrollment: Enrollment; quote: PriceQuote; resumed: boolean }

/**
 * Begin checkout: reserve a seat for 15 minutes and record a priced, pending
 * enrollment. The batch row is locked for the whole transaction, so concurrent
 * checkouts can never take more seats than the batch has. Calling it again
 * for the same learner and batch resumes the pending enrollment.
 */
export async function startEnrollment(
  payload: Payload,
  input: StartEnrollmentInput,
): Promise<StartedEnrollment> {
  const now = input.now ?? new Date()
  return withTransaction(payload, async (req) => {
    const user = (await payload.findByID({
      collection: 'users',
      id: input.userId,
      overrideAccess: true,
      req,
    })) as User
    if (user.role !== 'student') throw new EnrollmentError('not_student')
    if (!input.staffId && !user.emailVerifiedAt) throw new EnrollmentError('not_verified')
    const actor = input.staffId
      ? ((await payload.findByID({
          collection: 'users',
          id: input.staffId,
          overrideAccess: true,
          req,
        })) as User)
      : user
    req.user = { ...actor, collection: 'users' }

    await lockBatch(req, input.batchId)
    const batch = (await payload
      .findByID({ collection: 'batches', id: input.batchId, depth: 0, overrideAccess: true, req })
      .catch(() => null)) as Batch | null
    if (!batch) throw new EnrollmentError('batch_unavailable')
    const courseId = typeof batch.course === 'object' ? batch.course.id : batch.course
    const course = (await payload.findByID({
      collection: 'courses',
      id: courseId,
      depth: 0,
      overrideAccess: true,
      req,
    })) as Course
    if (course._status !== 'published') throw new EnrollmentError('batch_unavailable')

    // One live enrollment per learner and batch.
    const { docs: existing } = await payload.find({
      collection: 'enrollments',
      where: {
        student: { equals: user.id },
        batch: { equals: batch.id },
        status: { in: ['pending_payment', 'confirmed', 'completed'] },
      },
      limit: 1,
      overrideAccess: true,
      req,
    })
    const current = existing[0]
    if (current && current.status !== 'pending_payment')
      throw new EnrollmentError('already_enrolled')
    if (current && current.holdExpiresAt && new Date(current.holdExpiresAt) > now) {
      const plan = input.paymentPlan ?? 'full'
      const resumed =
        (current.paymentPlan ?? 'full') === plan
          ? current
          : await changePaymentPlan(req, current, batch, plan, now)
      return {
        enrollment: resumed,
        quote: {
          basePaise: current.basePaise,
          discountPaise: current.discountPaise,
          totalPaise: current.totalPaise,
          discountCode: current.discountCode ?? null,
        },
        resumed: true,
      }
    }
    if (current) await closePendingEnrollment(req, current, 'hold_expired', now)

    // Unpaid checkouts hold seats: cap how many one learner can have open at once.
    if (!input.staffId) {
      const open = await payload.count({
        collection: 'enrollments',
        where: {
          student: { equals: user.id },
          status: { equals: 'pending_payment' },
          holdExpiresAt: { greater_than: now.toISOString() },
        },
        overrideAccess: true,
        req,
      })
      if (open.totalDocs >= MAX_OPEN_CHECKOUTS) throw new EnrollmentError('too_many_pending')
    }

    const seatsTaken =
      (await seatsTakenByBatch(await txDb(req), [batch.id], now)).get(batch.id) ?? 0
    const display = batchDisplayStatus({
      status: batch.status as BatchStatus,
      capacity: batch.capacity,
      seatsTaken,
      enrollmentOpensAt: batch.enrollmentOpensAt ? new Date(batch.enrollmentOpensAt) : null,
      enrollmentClosesAt: batch.enrollmentClosesAt ? new Date(batch.enrollmentClosesAt) : null,
      now,
    })
    // Capacity is absolute, whatever the batch shows (a closed batch never reports "full").
    if (display === 'full' || seatsTaken >= batch.capacity) throw new EnrollmentError('full')
    const staffMayEnroll = !!input.staffId && (display === 'closed' || display === 'upcoming')
    if (display !== 'open' && !staffMayEnroll) throw new EnrollmentError('batch_unavailable')

    const basePaise = batch.feePaise ?? 0
    // The introductory offer (D109) takes the place of any code while it is on.
    const rule = (await introOfferActive(payload, req))
      ? introOfferRule
      : input.discountCode?.trim()
        ? await resolveDiscount(payload, req, {
            code: input.discountCode,
            userId: user.id,
            courseId,
            batchId: batch.id,
            basePaise,
            now,
          })
        : null
    const quote = quotePrice(basePaise, rule)
    const paymentPlan = input.paymentPlan ?? 'full'
    const schedule =
      paymentPlan === 'instalments' ? planInstalments(quote.totalPaise, batch, now) : null

    const holdMinutes = input.holdMinutes ?? SEAT_HOLD_MINUTES
    const holdExpiresAt = new Date(now.getTime() + holdMinutes * 60_000).toISOString()
    const created = await payload.create({
      collection: 'enrollments',
      data: {
        student: user.id,
        batch: batch.id,
        course: courseId,
        status: 'pending_payment',
        basePaise: quote.basePaise,
        discountPaise: quote.discountPaise,
        totalPaise: quote.totalPaise,
        currency: 'INR',
        discountCode: quote.discountCode,
        holdExpiresAt,
        paymentRoute: input.paymentRoute ?? 'online',
        paymentPlan,
        balanceStatus: schedule ? 'on_track' : null,
        source: input.staffId ? 'staff' : 'online',
        createdBy: input.staffId,
        consentAt: now.toISOString(),
        consentText: input.consentText,
      },
      overrideAccess: true,
      req,
    })
    const enrollment = await payload.update({
      collection: 'enrollments',
      id: created.id,
      data: { reference: enrollmentReference(created.id, new Date(created.createdAt)) },
      overrideAccess: true,
      req,
    })
    await payload.create({
      collection: 'seat-holds',
      data: {
        batch: batch.id,
        enrollment: enrollment.id,
        expiresAt: holdExpiresAt,
        status: 'active',
      },
      overrideAccess: true,
      req,
    })
    if (schedule) await writeSchedule(req, enrollment.id, schedule)
    await audit({
      req,
      action: 'enrollment.started',
      entity: { type: 'enrollments', id: enrollment.id },
      after: {
        reference: enrollment.reference,
        batch: batch.code,
        totalPaise: quote.totalPaise,
        discountCode: quote.discountCode,
        paymentPlan,
        ...(schedule && { instalments: schedule }),
      },
    })
    return { enrollment, quote, resumed: false }
  })
}

/** The instalment schedule for a price and batch, or EnrollmentError when the fee can't be split. */
function planInstalments(totalPaise: number, batch: Batch, now: Date) {
  const schedule = instalmentSchedule({
    totalPaise,
    enrolledOn: instituteToday(now),
    batchStart: batch.startDate,
    batchEnd: batch.endDate,
  })
  if (!schedule) throw new EnrollmentError('instalments_unavailable')
  return schedule
}

/** Save an enrolment's instalment rows (D91). Runs in the caller's transaction. */
async function writeSchedule(
  req: PayloadRequest,
  enrollmentId: number,
  schedule: NonNullable<ReturnType<typeof instalmentSchedule>>,
): Promise<void> {
  for (const part of schedule)
    await req.payload.create({
      collection: 'instalments',
      data: { enrollment: enrollmentId, ...part, status: 'scheduled' },
      overrideAccess: true,
      req,
    })
}

/**
 * The learner came back to an unpaid checkout and chose the other payment
 * plan: switch it, unless a payment is already on its way (then the plan they
 * started paying stays). Unpaid gateway orders are voided and the instalment
 * rows, which hold no money yet, are replaced. Audited.
 */
async function changePaymentPlan(
  req: PayloadRequest,
  enrollment: Enrollment,
  batch: Batch,
  plan: PaymentPlan,
  now: Date,
): Promise<Enrollment> {
  const inFlight = await req.payload.count({
    collection: 'payments',
    where: { enrollment: { equals: enrollment.id }, status: { in: ['pending', 'succeeded'] } },
    overrideAccess: true,
    req,
  })
  if (inFlight.totalDocs) return enrollment
  const schedule =
    plan === 'instalments' ? planInstalments(enrollment.totalPaise, batch, now) : null
  await voidOpenOrders(req, enrollment.id, 'Payment plan changed')
  await req.payload.delete({
    collection: 'instalments',
    where: { enrollment: { equals: enrollment.id } },
    overrideAccess: true,
    req,
  })
  if (schedule) await writeSchedule(req, enrollment.id, schedule)
  const updated = await req.payload.update({
    collection: 'enrollments',
    id: enrollment.id,
    data: { paymentPlan: plan, balanceStatus: schedule ? 'on_track' : null },
    overrideAccess: true,
    req,
  })
  await audit({
    req,
    action: 'enrollment.plan_changed',
    entity: { type: 'enrollments', id: enrollment.id },
    before: { paymentPlan: enrollment.paymentPlan ?? 'full' },
    after: { paymentPlan: plan, ...(schedule && { instalments: schedule }) },
  })
  return updated
}

async function releaseHolds(
  req: PayloadRequest,
  enrollmentId: number,
  status: 'released' | 'converted',
) {
  await req.payload.update({
    collection: 'seat-holds',
    where: { enrollment: { equals: enrollmentId }, status: { equals: 'active' } },
    data: { status },
    overrideAccess: true,
    req,
  })
}

/**
 * Mark gateway orders that were opened but never paid as failed, so they no
 * longer look payable. If one is paid anyway, the webhook refunds it.
 */
export async function voidOpenOrders(
  req: PayloadRequest,
  enrollmentId: number,
  reason: string,
): Promise<void> {
  await req.payload.update({
    collection: 'payments',
    where: { enrollment: { equals: enrollmentId }, status: { equals: 'created' } },
    data: { status: nextPaymentStatus('created', 'provider_failed'), failureReason: reason },
    overrideAccess: true,
    req,
  })
}

/** Close a pending enrollment (checkout abandoned or cancelled) and free its seat. Runs in the caller's transaction. */
export async function closePendingEnrollment(
  req: PayloadRequest,
  enrollment: Enrollment,
  event: 'hold_expired' | 'cancelled',
  now = new Date(),
): Promise<Enrollment> {
  const status = nextEnrollmentStatus(enrollment.status, event)
  const updated = await req.payload.update({
    collection: 'enrollments',
    id: enrollment.id,
    data: { status, closedAt: now.toISOString(), closeReason: event },
    overrideAccess: true,
    req,
  })
  await releaseHolds(req, enrollment.id, 'released')
  await voidOpenOrders(req, enrollment.id, 'Checkout closed before payment')
  await audit({
    req,
    action: `enrollment.${event}`,
    entity: { type: 'enrollments', id: enrollment.id },
    before: { status: enrollment.status },
    after: { status },
  })
  return updated
}

/** A payment was confirmed for a seat that is no longer available. Staff must refund it. */
export class SeatLostError extends Error {
  constructor(
    readonly enrollmentId: number,
    /** Why the money can't buy this seat: it went to someone else, or the enrollment was closed or replaced. */
    readonly reason: 'seat_taken' | 'enrollment_closed' = 'seat_taken',
  ) {
    super(`Payment can't be applied to enrollment ${enrollmentId}: ${reason}`)
    this.name = 'SeatLostError'
  }
}

/**
 * Money for an enrollment has been verified: confirm it and turn its hold
 * into a seat. Idempotent. A checkout whose hold has lapsed (whether or not
 * the expiry job has run yet) is confirmed only when a seat is still free and
 * the learner hasn't enrolled again meanwhile. An enrollment the learner or
 * staff closed is never revived. Otherwise SeatLostError is thrown so the
 * payment is refunded.
 */
export async function confirmEnrollmentPayment(
  req: PayloadRequest,
  enrollmentId: number,
  now = new Date(),
): Promise<Enrollment> {
  await lockEnrollment(req, enrollmentId)
  const enrollment = (await req.payload.findByID({
    collection: 'enrollments',
    id: enrollmentId,
    depth: 0,
    overrideAccess: true,
    req,
  })) as Enrollment
  if (enrollment.status === 'confirmed' || enrollment.status === 'completed') return enrollment

  const batchId = typeof enrollment.batch === 'object' ? enrollment.batch.id : enrollment.batch
  const lapsed =
    (enrollment.status === 'pending_payment' &&
      (!enrollment.holdExpiresAt || new Date(enrollment.holdExpiresAt) <= now)) ||
    (enrollment.status === 'cancelled' && enrollment.closeReason === 'hold_expired')
  if (enrollment.status !== 'pending_payment' && !lapsed)
    throw new SeatLostError(enrollmentId, 'enrollment_closed')
  if (lapsed) {
    await lockBatch(req, batchId)
    // A newer enrollment by the same learner in this batch replaces this one.
    const newer = await req.payload.count({
      collection: 'enrollments',
      where: {
        id: { not_equals: enrollmentId },
        student: {
          equals:
            typeof enrollment.student === 'object' ? enrollment.student.id : enrollment.student,
        },
        batch: { equals: batchId },
        status: { in: ['pending_payment', 'confirmed', 'completed'] },
      },
      overrideAccess: true,
      req,
    })
    if (newer.totalDocs) throw new SeatLostError(enrollmentId, 'enrollment_closed')
    const batch = (await req.payload.findByID({
      collection: 'batches',
      id: batchId,
      depth: 0,
      overrideAccess: true,
      req,
    })) as Batch
    // A lapsed hold no longer counts, so this compares against everyone else.
    const taken = (await seatsTakenByBatch(await txDb(req), [batchId], now)).get(batchId) ?? 0
    if (taken >= batch.capacity) throw new SeatLostError(enrollmentId)
  }

  const updated = await req.payload.update({
    collection: 'enrollments',
    id: enrollmentId,
    data: {
      status: 'confirmed',
      confirmedAt: now.toISOString(),
      closedAt: null,
      closeReason: null,
    },
    overrideAccess: true,
    req,
  })
  await releaseHolds(req, enrollmentId, 'converted')
  await audit({
    req,
    action: 'enrollment.confirmed',
    entity: { type: 'enrollments', id: enrollmentId },
    before: { status: enrollment.status },
    after: { status: 'confirmed' },
  })
  return updated
}

/**
 * Background clean-up: expire lapsed seat holds and close their abandoned
 * enrollments. A hold whose payment is still processing is extended instead,
 * so a learner mid-payment never loses their seat.
 */
export async function expireSeatHolds(
  payload: Payload,
  now = new Date(),
): Promise<{ expired: number; extended: number }> {
  const { docs: lapsed } = await payload.find({
    collection: 'seat-holds',
    where: { status: { equals: 'active' }, expiresAt: { less_than_equal: now.toISOString() } },
    depth: 0,
    limit: 200,
    overrideAccess: true,
  })
  let expired = 0
  let extended = 0
  for (const hold of lapsed) {
    const enrollmentId = typeof hold.enrollment === 'object' ? hold.enrollment.id : hold.enrollment
    await withTransaction(payload, async (req) => {
      await lockEnrollment(req, enrollmentId)
      const current = await payload.findByID({
        collection: 'seat-holds',
        id: hold.id,
        depth: 0,
        overrideAccess: true,
        req,
      })
      if (current.status !== 'active' || new Date(current.expiresAt) > now) return
      const processing = await payload.count({
        collection: 'payments',
        where: { enrollment: { equals: enrollmentId }, status: { equals: 'pending' } },
        overrideAccess: true,
        req,
      })
      // Keep the seat for a payment the bank is still confirming — unless someone
      // else took it in the moments since the hold lapsed.
      const batchId = typeof hold.batch === 'object' ? hold.batch.id : hold.batch
      let roomToExtend = false
      if (processing.totalDocs) {
        await lockBatch(req, batchId)
        const batch = (await payload.findByID({
          collection: 'batches',
          id: batchId,
          depth: 0,
          overrideAccess: true,
          req,
        })) as Batch
        const taken = (await seatsTakenByBatch(await txDb(req), [batchId], now)).get(batchId) ?? 0
        roomToExtend = taken < batch.capacity
      }
      if (roomToExtend) {
        const expiresAt = new Date(now.getTime() + SEAT_HOLD_MINUTES * 60_000).toISOString()
        await payload.update({
          collection: 'seat-holds',
          id: hold.id,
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
        extended++
        return
      }
      const enrollment = (await payload.findByID({
        collection: 'enrollments',
        id: enrollmentId,
        depth: 0,
        overrideAccess: true,
        req,
      })) as Enrollment
      if (enrollment.status === 'pending_payment')
        await closePendingEnrollment(req, enrollment, 'hold_expired', now)
      else
        await payload.update({
          collection: 'seat-holds',
          id: hold.id,
          data: { status: 'released' },
          overrideAccess: true,
          req,
        })
      expired++
    })
  }
  return { expired, extended }
}
