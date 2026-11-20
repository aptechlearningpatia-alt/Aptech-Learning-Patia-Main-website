import { sql } from '@payloadcms/db-postgres'
import type { File, Payload, PayloadRequest } from 'payload'

import { txDb, withTransaction } from '@/lib/db'
import { addDays, DEFAULT_TIMEZONE, isISODate, todayIn, zonedTimeToUtc } from '@/lib/time'
import type { Enrollment, Instalment, Payment, User } from '@/payload-types'

import { audit } from '../audit/audit'
import {
  canApplyInstalmentEvent,
  nextInstalmentStatus,
  nextPaymentStatus,
  OFFLINE_HOLD_HOURS,
  OWED_INSTALMENT_STATUSES,
  receiptNumber,
} from '../enrollment/rules'
import {
  closePendingEnrollment,
  confirmEnrollmentPayment,
  SeatLostError,
  startEnrollment,
  type StartEnrollmentInput,
  voidOpenOrders,
} from '../enrollment/service'
import { queueEmail } from '../notifications/queue'
import { feeFirstPaid } from './fee-later'
import {
  lockInstalment,
  markInstalmentPaid,
  nextOwed,
  scheduleOf,
  syncBalance,
} from './instalments'

export const OFFLINE_METHODS = ['cash', 'bank_transfer', 'upi_direct'] as const
export type OfflineMethod = (typeof OFFLINE_METHODS)[number]

export type PaymentActionErrorCode =
  | 'not_staff'
  | 'not_awaiting_payment'
  | 'payment_in_progress'
  | 'full'
  | 'student_not_found'
  | 'invalid_input'
  | 'instalment_not_owed'
  | 'instalment_order'
  | 'due_date'

/** A staff money action that can't go ahead. `code` explains why. */
export class PaymentActionError extends Error {
  constructor(readonly code: PaymentActionErrorCode) {
    super(`Payment action refused: ${code}`)
    this.name = 'PaymentActionError'
  }
}

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)

/** Load a staff member and make them the actor for audit entries. */
export async function actAsStaff(req: PayloadRequest, staffId: number): Promise<User> {
  const staff = (await req.payload
    .findByID({ collection: 'users', id: staffId, overrideAccess: true, req })
    .catch(() => null)) as User | null
  if (!staff || (staff.role !== 'admin' && staff.role !== 'staff'))
    throw new PaymentActionError('not_staff')
  req.user = { ...staff, collection: 'users' }
  return staff
}

const lockEnrollment = async (req: PayloadRequest, id: number) =>
  (await txDb(req)).execute(sql`select id from enrollments where id = ${id} for update`)

/**
 * The learner chooses to pay by bank transfer, UPI or cash. Their seat is
 * held for 48 hours, staff get an inquiry to follow up, and the learner is
 * emailed the payment instructions and their reference.
 */
export async function requestOfflinePayment(
  payload: Payload,
  input: Omit<StartEnrollmentInput, 'holdMinutes' | 'paymentRoute' | 'staffId'>,
): Promise<{ enrollment: Enrollment; jobIds: (number | string)[] }> {
  const now = input.now ?? new Date()
  const started = await startEnrollment(payload, {
    ...input,
    holdMinutes: OFFLINE_HOLD_HOURS * 60,
    paymentRoute: 'offline',
  })
  return withTransaction(payload, async (req) => {
    await lockEnrollment(req, started.enrollment.id)
    let enrollment = (await payload.findByID({
      collection: 'enrollments',
      id: started.enrollment.id,
      depth: 0,
      overrideAccess: true,
      req,
    })) as Enrollment
    if (enrollment.status !== 'pending_payment') return { enrollment, jobIds: [] }
    const inFlight = await payload.count({
      collection: 'payments',
      where: { enrollment: { equals: enrollment.id }, status: { in: ['pending', 'succeeded'] } },
      overrideAccess: true,
      req,
    })
    if (inFlight.totalDocs) throw new PaymentActionError('payment_in_progress')

    // Switching from an online checkout: hold the seat for the offline window instead.
    if (enrollment.paymentRoute !== 'offline') {
      const expiresAt = new Date(now.getTime() + OFFLINE_HOLD_HOURS * 3600_000).toISOString()
      enrollment = await payload.update({
        collection: 'enrollments',
        id: enrollment.id,
        data: { paymentRoute: 'offline', holdExpiresAt: expiresAt },
        overrideAccess: true,
        req,
      })
      await payload.update({
        collection: 'seat-holds',
        where: { enrollment: { equals: enrollment.id }, status: { equals: 'active' } },
        data: { expiresAt },
        overrideAccess: true,
        req,
      })
    }

    const existing = await payload.count({
      collection: 'inquiries',
      where: { enrollment: { equals: enrollment.id } },
      overrideAccess: true,
      req,
    })
    if (existing.totalDocs) return { enrollment, jobIds: [] }

    const student = (await payload.findByID({
      collection: 'users',
      id: input.userId,
      overrideAccess: true,
      req,
    })) as User
    const inquiry = await payload.create({
      collection: 'inquiries',
      data: {
        type: 'offline_payment',
        name: student.name,
        email: student.email,
        phone: student.phone,
        course: idOf(enrollment.course),
        batch: idOf(enrollment.batch),
        enrollment: enrollment.id,
        message: `Wants to pay offline for enrollment ${enrollment.reference}.`,
        timezone: student.timezone,
        consentAt: now.toISOString(),
        consentText: input.consentText,
        stage: 'new',
      },
      overrideAccess: true,
      req,
    })
    await audit({
      req,
      action: 'enrollment.offline_requested',
      entity: { type: 'enrollments', id: enrollment.id },
      after: { inquiry: inquiry.id, holdExpiresAt: enrollment.holdExpiresAt },
    })
    const jobIds = [
      await queueEmail(req, 'enrollment.offlineRequested', enrollment.id),
      await queueEmail(req, 'inquiry.staffAlert', inquiry.id),
    ]
    return { enrollment, jobIds }
  })
}

/** Validate staff-entered payment details; the day paid can't be in the future. */
function checkOfflineInput(
  input: Pick<OfflinePaymentInput, 'method' | 'reference' | 'paidOn'>,
  now: Date,
): { reference: string; paidAt: Date } {
  const reference = input.reference.trim()
  if (
    !OFFLINE_METHODS.includes(input.method) ||
    !reference ||
    reference.length > 120 ||
    !isISODate(input.paidOn)
  )
    throw new PaymentActionError('invalid_input')
  if (input.paidOn > todayIn(DEFAULT_TIMEZONE, now)) throw new PaymentActionError('invalid_input')
  // Midday India time on the day paid; recorded today means now.
  const paidAt =
    input.paidOn === todayIn(DEFAULT_TIMEZONE, now)
      ? now
      : zonedTimeToUtc(input.paidOn, '12:00', DEFAULT_TIMEZONE)
  return { reference, paidAt }
}

export type OfflinePaymentInput = {
  enrollmentId: number
  method: OfflineMethod
  /** Bank/UPI reference or cash receipt number. */
  reference: string
  /** Day the money was received, YYYY-MM-DD (institute timezone). */
  paidOn: string
  proof?: File
  now?: Date
}

/**
 * Staff received the fee by bank transfer, UPI or cash: record it (with an
 * optional proof file), confirm the enrollment and email the learner their
 * receipt. Refused when the batch has no seat left for an expired hold.
 */
export async function recordOfflinePayment(
  payload: Payload,
  staffId: number,
  input: OfflinePaymentInput,
): Promise<{ payment: Payment; jobIds: (number | string)[] }> {
  const now = input.now ?? new Date()
  const { reference, paidAt } = checkOfflineInput(input, now)

  return withTransaction(payload, async (req) => {
    await actAsStaff(req, staffId)
    await lockEnrollment(req, input.enrollmentId)
    const enrollment = (await payload.findByID({
      collection: 'enrollments',
      id: input.enrollmentId,
      depth: 0,
      overrideAccess: true,
      req,
    })) as Enrollment
    const revivable = enrollment.status === 'cancelled' && enrollment.closeReason === 'hold_expired'
    if (enrollment.status !== 'pending_payment' && !revivable)
      throw new PaymentActionError('not_awaiting_payment')
    const inFlight = await payload.count({
      collection: 'payments',
      where: { enrollment: { equals: enrollment.id }, status: { in: ['pending', 'succeeded'] } },
      overrideAccess: true,
      req,
    })
    if (inFlight.totalDocs) throw new PaymentActionError('payment_in_progress')

    try {
      await confirmEnrollmentPayment(req, enrollment.id, now)
    } catch (error) {
      if (error instanceof SeatLostError) throw new PaymentActionError('full')
      throw error
    }

    await voidOpenOrders(req, enrollment.id, 'Paid offline instead')
    // Paying in instalments: this records the first one (D91).
    const first =
      enrollment.paymentPlan === 'instalments'
        ? ((await scheduleOf(req, enrollment.id))[0] ?? null)
        : null
    const instalment = first ? await lockInstalment(req, first.id) : null
    if (instalment && !canApplyInstalmentEvent(instalment.status, 'paid'))
      throw new PaymentActionError('instalment_not_owed')
    const proof = input.proof
      ? await payload.create({
          collection: 'documents',
          data: { description: `Payment proof for ${enrollment.reference}` },
          file: input.proof,
          overrideAccess: true,
          req,
        })
      : null
    const created = await payload.create({
      collection: 'payments',
      data: {
        enrollment: enrollment.id,
        instalment: instalment?.id,
        amountPaise: instalment?.amountPaise ?? enrollment.totalPaise,
        currency: 'INR',
        method: input.method,
        status: nextPaymentStatus('created', 'provider_succeeded'),
        reference,
        recordedBy: staffId,
        proof: proof?.id,
        paidAt: paidAt.toISOString(),
      },
      overrideAccess: true,
      req,
    })
    const payment = await payload.update({
      collection: 'payments',
      id: created.id,
      data: { receiptNumber: receiptNumber(created.id, paidAt) },
      overrideAccess: true,
      req,
    })
    if (enrollment.paymentRoute !== 'offline') {
      await payload.update({
        collection: 'enrollments',
        id: enrollment.id,
        data: { paymentRoute: 'offline' },
        overrideAccess: true,
        req,
      })
    }
    // The follow-up inquiry, if any, is done.
    await payload.update({
      collection: 'inquiries',
      where: { enrollment: { equals: enrollment.id }, stage: { not_in: ['enrolled', 'closed'] } },
      data: { stage: 'enrolled' },
      overrideAccess: true,
      req,
    })
    await audit({
      req,
      action: 'payment.recorded_offline',
      entity: { type: 'payments', id: payment.id },
      after: {
        enrollment: enrollment.reference,
        method: input.method,
        amountPaise: payment.amountPaise,
        reference,
        paidOn: input.paidOn,
        proof: proof?.id ?? null,
        ...(instalment && { instalment: instalment.number }),
      },
    })
    if (instalment) await markInstalmentPaid(req, instalment, payment, now)
    const jobIds = [await queueEmail(req, 'enrollment.confirmed', enrollment.id)]
    return { payment, jobIds }
  })
}

/**
 * Staff enroll a learner who has already paid offline (D6): finds their
 * student account by email, takes a seat and records the payment in one go.
 * Allowed for closed or not-yet-open batches, never beyond capacity.
 */
export async function staffEnroll(
  payload: Payload,
  staffId: number,
  input: Omit<OfflinePaymentInput, 'enrollmentId'> & {
    studentEmail: string
    batchId: number
    discountCode?: string
    /** In instalments, the payment recorded is the first instalment (D91). */
    paymentPlan?: StartEnrollmentInput['paymentPlan']
  },
): Promise<{ enrollment: Enrollment; payment: Payment; jobIds: (number | string)[] }> {
  checkOfflineInput(input, input.now ?? new Date())
  const { docs } = await payload.find({
    collection: 'users',
    where: { email: { equals: input.studentEmail.trim().toLowerCase() } },
    limit: 1,
    overrideAccess: true,
  })
  const student = docs[0]
  if (!student || student.role !== 'student') throw new PaymentActionError('student_not_found')
  const staff = await payload.findByID({ collection: 'users', id: staffId, overrideAccess: true })
  const { enrollment, resumed } = await startEnrollment(payload, {
    userId: student.id,
    batchId: input.batchId,
    discountCode: input.discountCode,
    consentText: `Enrolled by staff (${staff.email}) after an offline payment; the learner agreed in person.`,
    staffId,
    paymentRoute: 'offline',
    paymentPlan: input.paymentPlan,
    holdMinutes: OFFLINE_HOLD_HOURS * 60,
    now: input.now,
  })
  try {
    const { payment, jobIds } = await recordOfflinePayment(payload, staffId, {
      ...input,
      enrollmentId: enrollment.id,
    })
    return { enrollment, payment, jobIds }
  } catch (error) {
    // Don't leave a seat held for an enrollment nobody paid for (e.g. the proof upload failed).
    if (!resumed)
      await withTransaction(payload, async (req) => {
        await actAsStaff(req, staffId)
        const current = (await payload.findByID({
          collection: 'enrollments',
          id: enrollment.id,
          depth: 0,
          overrideAccess: true,
          req,
        })) as Enrollment
        if (current.status === 'pending_payment')
          await closePendingEnrollment(req, current, 'cancelled')
      })
    throw error
  }
}

/**
 * Staff received a later instalment (#2, #3) by bank transfer, UPI or cash:
 * record it as its own payment with its own receipt, mark the instalment paid
 * (clearing an overdue state) and email the learner their receipt. Only the
 * next unpaid instalment can be recorded, so parts are paid in order. Audited.
 */
export async function recordOfflineInstalment(
  payload: Payload,
  staffId: number,
  input: Omit<OfflinePaymentInput, 'enrollmentId'> & { instalmentId: number },
): Promise<{ payment: Payment; jobIds: (number | string)[] }> {
  const now = input.now ?? new Date()
  const { reference, paidAt } = checkOfflineInput(input, now)
  return withTransaction(payload, async (req) => {
    await actAsStaff(req, staffId)
    const found = (await payload
      .findByID({
        collection: 'instalments',
        id: input.instalmentId,
        depth: 0,
        overrideAccess: true,
        req,
      })
      .catch(() => null)) as Instalment | null
    if (!found) throw new PaymentActionError('instalment_not_owed')
    const enrollmentId = idOf(found.enrollment)
    await lockEnrollment(req, enrollmentId)
    const instalment = await lockInstalment(req, found.id)
    const enrollment = (await payload.findByID({
      collection: 'enrollments',
      id: enrollmentId,
      depth: 0,
      overrideAccess: true,
      req,
    })) as Enrollment
    // The first instalment confirms the seat: it goes through recordOfflinePayment.
    // A fee set after a consultation (D115) is different: the seat is already
    // confirmed and every part, the first included, is recorded here.
    if (
      (instalment.number === 1 && !enrollment.feeStatus) ||
      !['confirmed', 'completed'].includes(enrollment.status)
    )
      throw new PaymentActionError('not_awaiting_payment')
    if (!canApplyInstalmentEvent(instalment.status, 'paid'))
      throw new PaymentActionError('instalment_not_owed')
    if (nextOwed(await scheduleOf(req, enrollmentId))?.id !== instalment.id)
      throw new PaymentActionError('instalment_order')
    const inFlight = await payload.count({
      collection: 'payments',
      where: { instalment: { equals: instalment.id }, status: { in: ['pending', 'succeeded'] } },
      overrideAccess: true,
      req,
    })
    if (inFlight.totalDocs) throw new PaymentActionError('payment_in_progress')
    // Unpaid gateway orders for this instalment no longer look payable.
    await payload.update({
      collection: 'payments',
      where: { instalment: { equals: instalment.id }, status: { equals: 'created' } },
      data: {
        status: nextPaymentStatus('created', 'provider_failed'),
        failureReason: 'Paid offline instead',
      },
      overrideAccess: true,
      req,
    })

    const proof = input.proof
      ? await payload.create({
          collection: 'documents',
          data: {
            description: `Payment proof for ${enrollment.reference}, instalment ${instalment.number}`,
          },
          file: input.proof,
          overrideAccess: true,
          req,
        })
      : null
    const created = await payload.create({
      collection: 'payments',
      data: {
        enrollment: enrollmentId,
        instalment: instalment.id,
        amountPaise: instalment.amountPaise,
        currency: 'INR',
        method: input.method,
        status: nextPaymentStatus('created', 'provider_succeeded'),
        reference,
        recordedBy: staffId,
        proof: proof?.id,
        paidAt: paidAt.toISOString(),
      },
      overrideAccess: true,
      req,
    })
    const payment = await payload.update({
      collection: 'payments',
      id: created.id,
      data: { receiptNumber: receiptNumber(created.id, paidAt) },
      overrideAccess: true,
      req,
    })
    await audit({
      req,
      action: 'payment.recorded_offline',
      entity: { type: 'payments', id: payment.id },
      after: {
        enrollment: enrollment.reference,
        instalment: instalment.number,
        method: input.method,
        amountPaise: payment.amountPaise,
        reference,
        paidOn: input.paidOn,
        proof: proof?.id ?? null,
      },
    })
    await markInstalmentPaid(req, instalment, payment, now)
    if (enrollment.feeStatus) await feeFirstPaid(req, enrollment)
    return { payment, jobIds: [await queueEmail(req, 'instalment.paid', payment.id)] }
  })
}

/** How far after the batch's end staff may move a due date. */
export const LATEST_DUE_AFTER_END_DAYS = 365

/**
 * Staff give a learner more time: move an unpaid instalment's due date to
 * another day (today or later, at most a year after the batch ends), with a
 * note saying why. Reminders start over for the new date, an overdue
 * instalment is back on track (so is the enrolment, unless another part is
 * overdue) and the learner is emailed the new date. Audited with both dates and the note.
 */
export async function moveInstalmentDueDate(
  payload: Payload,
  staffId: number,
  input: { instalmentId: number; dueOn: string; note: string; now?: Date },
): Promise<{ instalment: Instalment; jobIds: (number | string)[] }> {
  const now = input.now ?? new Date()
  const note = input.note.trim()
  const today = todayIn(DEFAULT_TIMEZONE, now)
  if (!note || note.length > 500 || !isISODate(input.dueOn))
    throw new PaymentActionError('invalid_input')
  return withTransaction(payload, async (req) => {
    await actAsStaff(req, staffId)
    const found = (await payload
      .findByID({
        collection: 'instalments',
        id: input.instalmentId,
        depth: 0,
        overrideAccess: true,
        req,
      })
      .catch(() => null)) as Instalment | null
    if (!found) throw new PaymentActionError('instalment_not_owed')
    const enrollmentId = idOf(found.enrollment)
    await lockEnrollment(req, enrollmentId)
    const instalment = await lockInstalment(req, found.id)
    if (!OWED_INSTALMENT_STATUSES.includes(instalment.status))
      throw new PaymentActionError('instalment_not_owed')
    const enrollment = (await payload.findByID({
      collection: 'enrollments',
      id: enrollmentId,
      depth: 1,
      overrideAccess: true,
      req,
    })) as Enrollment
    if (!['confirmed', 'completed'].includes(enrollment.status))
      throw new PaymentActionError('not_awaiting_payment')
    const batch = enrollment.batch as { endDate: string }
    if (
      input.dueOn < today ||
      input.dueOn > addDays(batch.endDate, LATEST_DUE_AFTER_END_DAYS) ||
      input.dueOn === instalment.dueOn
    )
      throw new PaymentActionError('due_date')

    // The new date is today or later, so an overdue instalment is back inside its grace days.
    const status = nextInstalmentStatus(instalment.status, 'due_date_moved')
    const updated = await payload.update({
      collection: 'instalments',
      id: instalment.id,
      data: {
        dueOn: input.dueOn,
        status,
        reminderSentAt: null,
        dueReminderSentAt: null,
        overdueAt: null,
      },
      overrideAccess: true,
      req,
    })
    await audit({
      req,
      action: 'instalment.due_date_moved',
      entity: { type: 'instalments', id: instalment.id },
      before: { dueOn: instalment.dueOn, status: instalment.status },
      after: { dueOn: input.dueOn, status, number: instalment.number, note },
    })
    await syncBalance(req, enrollmentId)
    return {
      instalment: updated,
      jobIds: [await queueEmail(req, 'instalment.dueDateMoved', instalment.id)],
    }
  })
}
