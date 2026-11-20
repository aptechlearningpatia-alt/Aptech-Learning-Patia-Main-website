import { sql } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'

import { txDb, withTransaction } from '@/lib/db'
import type { Batch, Enrollment, User } from '@/payload-types'

import { audit } from '../audit/audit'
import {
  canApplyFeeEvent,
  type FeeStatus,
  feeGraceDay,
  instalmentSchedule,
  instituteToday,
  MAX_FEE_PAISE,
  nextFeeStatus,
  type PaymentPlan,
  type PlannedInstalment,
} from '../enrollment/rules'
import { queueEmail } from '../notifications/queue'
import { actAsStaff } from './offline'

/**
 * Fees set after a consultation (D115). While the introductory offer is on a
 * learner takes a seat free; after their consultation staff set the fee for
 * that learner; the learner (or staff for them) picks full or instalments,
 * which writes the instalment rows; every payment is recorded by staff at
 * the office (recordOfflineInstalment). Recordings and notes stay open on the
 * first class day and then pause until the first payment
 * (learningPausedForPayment). Every change is audited.
 */

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)

/** Why a fee action can't go ahead. */
export class FeeError extends Error {
  constructor(readonly code: 'not_found' | 'wrong_state' | 'amount' | 'instalments_unavailable') {
    super(`Fee action refused: ${code}`)
    this.name = 'FeeError'
  }
}

async function lockAndRead(req: PayloadRequest, id: number): Promise<Enrollment> {
  await (await txDb(req)).execute(sql`select id from enrollments where id = ${id} for update`)
  const found = (await req.payload
    .findByID({ collection: 'enrollments', id, depth: 0, overrideAccess: true, req })
    .catch(() => null)) as Enrollment | null
  if (!found) throw new FeeError('not_found')
  return found
}

const confirmed = (e: Enrollment) => e.status === 'confirmed' || e.status === 'completed'

/**
 * A seat taken free under the introductory offer becomes a fee-later
 * enrolment: fee not set yet, the first class day free. Runs in the
 * confirming transaction (the enrolment is locked by the caller).
 */
export async function startFeeLater(
  req: PayloadRequest,
  enrollment: Enrollment,
  now = new Date(),
): Promise<void> {
  if (enrollment.feeStatus) return
  const batch = (await req.payload.findByID({
    collection: 'batches',
    id: idOf(enrollment.batch),
    depth: 0,
    overrideAccess: true,
    req,
  })) as Batch
  const feeGraceUntil = feeGraceDay(batch.startDate, instituteToday(now))
  await req.payload.update({
    collection: 'enrollments',
    id: enrollment.id,
    data: { feeStatus: 'awaiting_fee', feeGraceUntil },
    overrideAccess: true,
    req,
  })
  await audit({
    req,
    action: 'enrollment.fee_later',
    entity: { type: 'enrollments', id: enrollment.id },
    after: { feeStatus: 'awaiting_fee', feeGraceUntil },
  })
}

/**
 * Staff set (or, before a plan is chosen, correct) a learner's fee after their
 * consultation. The learner is emailed that their fee and plan choice are on
 * their dashboard. Audited.
 */
export async function setCourseFee(
  payload: Payload,
  staffId: number,
  input: { enrollmentId: number; feePaise: number },
): Promise<{ enrollment: Enrollment; jobIds: (number | string)[] }> {
  if (!Number.isInteger(input.feePaise) || input.feePaise < 100 || input.feePaise > MAX_FEE_PAISE)
    throw new FeeError('amount')
  return withTransaction(payload, async (req) => {
    await actAsStaff(req, staffId)
    const current = await lockAndRead(req, input.enrollmentId)
    const from = current.feeStatus as FeeStatus | null | undefined
    if (!from || !confirmed(current) || !canApplyFeeEvent(from, 'fee_set'))
      throw new FeeError('wrong_state')
    const feeStatus = nextFeeStatus(from, 'fee_set')
    const enrollment = await payload.update({
      collection: 'enrollments',
      id: current.id,
      data: { feeStatus, agreedFeePaise: input.feePaise },
      overrideAccess: true,
      req,
    })
    await audit({
      req,
      action: 'enrollment.fee_set',
      entity: { type: 'enrollments', id: current.id },
      before: { feeStatus: from, agreedFeePaise: current.agreedFeePaise ?? null },
      after: { feeStatus, agreedFeePaise: input.feePaise },
    })
    return { enrollment, jobIds: [await queueEmail(req, 'enrollment.feeSet', current.id)] }
  })
}

/** The parts a fee would be paid in under a plan; null when it can't be split. */
export function feeParts(
  plan: PaymentPlan,
  feePaise: number,
  today: string,
  batch: Pick<Batch, 'startDate' | 'endDate'>,
): PlannedInstalment[] | null {
  if (plan === 'full') return [{ number: 1, amountPaise: feePaise, dueOn: today }]
  return instalmentSchedule({
    totalPaise: feePaise,
    enrolledOn: today,
    batchStart: batch.startDate,
    batchEnd: batch.endDate,
  })
}

/**
 * The learner (their own enrolment) or staff (for them) choose to pay the
 * set fee in full or in instalments. Writes the instalment rows: the first is
 * due today, later ones follow the instalment rules (D91). Audited.
 */
export async function chooseFeePlan(
  payload: Payload,
  actor: { userId: number } | { staffId: number },
  input: { enrollmentId: number; plan: PaymentPlan; now?: Date },
): Promise<Enrollment> {
  const now = input.now ?? new Date()
  return withTransaction(payload, async (req) => {
    if ('staffId' in actor) await actAsStaff(req, actor.staffId)
    const current = await lockAndRead(req, input.enrollmentId)
    if ('userId' in actor) {
      if (idOf(current.student) !== actor.userId) throw new FeeError('not_found')
      req.user = {
        ...((await payload.findByID({
          collection: 'users',
          id: actor.userId,
          depth: 0,
          overrideAccess: true,
          req,
        })) as User),
        collection: 'users',
      }
    }
    const from = current.feeStatus as FeeStatus | null | undefined
    if (
      !from ||
      !confirmed(current) ||
      !current.agreedFeePaise ||
      !canApplyFeeEvent(from, 'plan_chosen')
    )
      throw new FeeError('wrong_state')
    const batch = (await payload.findByID({
      collection: 'batches',
      id: idOf(current.batch),
      depth: 0,
      overrideAccess: true,
      req,
    })) as Batch
    const parts = feeParts(input.plan, current.agreedFeePaise, instituteToday(now), batch)
    if (!parts) throw new FeeError('instalments_unavailable')
    for (const part of parts)
      await payload.create({
        collection: 'instalments',
        data: { enrollment: current.id, ...part, status: 'scheduled' },
        overrideAccess: true,
        req,
      })
    const feeStatus = nextFeeStatus(from, 'plan_chosen')
    const enrollment = await payload.update({
      collection: 'enrollments',
      id: current.id,
      data: { feeStatus, paymentPlan: input.plan, balanceStatus: 'on_track' },
      overrideAccess: true,
      req,
    })
    await audit({
      req,
      action: 'enrollment.fee_plan_chosen',
      entity: { type: 'enrollments', id: current.id },
      before: { feeStatus: from },
      after: { feeStatus, paymentPlan: input.plan, parts: parts.length },
    })
    return enrollment
  })
}

/** The first payment of a fee-later enrolment was recorded: from now on it is collected like any plan. */
export async function feeFirstPaid(req: PayloadRequest, enrollment: Enrollment): Promise<void> {
  const from = enrollment.feeStatus as FeeStatus | null | undefined
  if (!from || !canApplyFeeEvent(from, 'first_paid')) return
  const feeStatus = nextFeeStatus(from, 'first_paid')
  await req.payload.update({
    collection: 'enrollments',
    id: enrollment.id,
    data: { feeStatus },
    overrideAccess: true,
    req,
  })
  await audit({
    req,
    action: 'enrollment.fee_first_paid',
    entity: { type: 'enrollments', id: enrollment.id },
    before: { feeStatus: from },
    after: { feeStatus },
  })
}

/** A fee-later enrolment as its learner sees it before a plan is chosen. */
export type CourseFeeView = {
  enrollmentId: number
  status: FeeStatus
  feePaise: number | null
  /** The day recordings and notes stay open until, without a payment. */
  graceUntil: string | null
  /** What each plan would look like (only once the fee is set). */
  plans: { plan: PaymentPlan; parts: PlannedInstalment[] }[]
}

/**
 * The fee-later state of an enrolment the user may read (access control on),
 * or null for an ordinary enrolment. Uncached: it changes with staff actions.
 */
export async function courseFeeFor(
  payload: Payload,
  user: User,
  enrollmentId: number,
  now = new Date(),
): Promise<CourseFeeView | null> {
  const enrollment = (await payload
    .findByID({
      collection: 'enrollments',
      id: enrollmentId,
      depth: 1,
      user,
      overrideAccess: false,
    })
    .catch(() => null)) as Enrollment | null
  if (!enrollment?.feeStatus) return null
  const fee = enrollment.agreedFeePaise ?? null
  const batch = typeof enrollment.batch === 'object' ? enrollment.batch : null
  const today = instituteToday(now)
  const plans =
    fee && batch && enrollment.feeStatus === 'awaiting_plan'
      ? (['full', 'instalments'] as const).flatMap((plan) => {
          const parts = feeParts(plan, fee, today, batch)
          return parts ? [{ plan, parts }] : []
        })
      : []
  return {
    enrollmentId: enrollment.id,
    status: enrollment.feeStatus as FeeStatus,
    feePaise: fee,
    graceUntil: enrollment.feeGraceUntil ?? null,
    plans,
  }
}
