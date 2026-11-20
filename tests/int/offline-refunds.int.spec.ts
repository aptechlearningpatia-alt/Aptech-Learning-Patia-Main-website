import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { getSeatsTaken } from '@/modules/batches/seats'
import { composeEmail } from '@/modules/notifications/compose'
import { mockEvent } from '@/modules/payments/mock-provider'
import {
  PaymentActionError,
  recordOfflinePayment,
  requestOfflinePayment,
  staffEnroll,
} from '@/modules/payments/offline'
import { suggestRefund } from '@/modules/payments/refund-rules'
import {
  approveRefund,
  cancelUnpaidEnrollment,
  RefundError,
  rejectRefund,
  requestRefund,
  withdrawWithoutRefund,
} from '@/modules/payments/refunds'
import { beginCheckout, handlePaymentEvent } from '@/modules/payments/service'
import type { Batch, Course, User } from '@/payload-types'

import { makeBatch, makeCourse, makeUser, queuedEmails, resetWorld } from '../helpers/fixtures'

/** M11 acceptance: offline payments, staff enrollment, cancellations and refunds, all audited. */
let payload: Payload
let course: Course
let batch: Batch
let staff: User
const CONSENT = 'I agree.'
const today = () => new Date().toISOString().slice(0, 10)

const enrollment = (id: number) =>
  payload.findByID({ collection: 'enrollments', id, overrideAccess: true })
const paymentsOf = async (enrollmentId: number) =>
  (
    await payload.find({
      collection: 'payments',
      where: { enrollment: { equals: enrollmentId } },
      sort: 'createdAt',
      overrideAccess: true,
    })
  ).docs
const seats = async () => (await getSeatsTaken(payload, [batch.id])).get(batch.id)
const auditActions = async () =>
  (
    await payload.find({ collection: 'audit-logs', pagination: false, overrideAccess: true })
  ).docs.map((d) => d.action)

/** A learner who paid online and is confirmed. */
async function paidOnline(who = 'online'): Promise<{ learner: User; enrollmentId: number }> {
  const learner = await makeUser(payload, 'student', who)
  const step = await beginCheckout(payload, {
    userId: learner.id,
    batchId: batch.id,
    consentText: CONSENT,
  })
  const [payment] = await paymentsOf(step.enrollment.id)
  await handlePaymentEvent(
    payload,
    'mock',
    mockEvent(
      { orderId: payment!.providerOrderId!, amountPaise: payment!.amountPaise, currency: 'INR' },
      'succeeded',
    ),
  )
  return { learner, enrollmentId: step.enrollment.id }
}

beforeAll(async () => {
  payload = await getPayload({ config })
})

beforeEach(async () => {
  await resetWorld(payload)
  staff = await makeUser(payload, 'staff', 'desk')
  course = await makeCourse(payload)
  batch = await makeBatch(payload, course, { capacity: 2 })
})

describe('paying offline', () => {
  it('holds the seat for 48 hours, opens a staff inquiry and emails instructions', async () => {
    const learner = await makeUser(payload, 'student', 'asha')
    const now = new Date()
    const { enrollment: e } = await requestOfflinePayment(payload, {
      userId: learner.id,
      batchId: batch.id,
      consentText: CONSENT,
      now,
    })
    expect(e.paymentRoute).toBe('offline')
    expect(new Date(e.holdExpiresAt!).getTime() - now.getTime()).toBe(48 * 3600_000)
    const inquiries = await payload.find({ collection: 'inquiries', overrideAccess: true })
    expect(inquiries.docs).toHaveLength(1)
    expect(inquiries.docs[0]).toMatchObject({ type: 'offline_payment', stage: 'new' })
    expect((await queuedEmails(payload)).map(([kind]) => kind).sort()).toEqual([
      'enrollment.offlineRequested',
      'inquiry.staffAlert',
    ])

    // Asking again changes nothing.
    await requestOfflinePayment(payload, {
      userId: learner.id,
      batchId: batch.id,
      consentText: CONSENT,
    })
    expect((await payload.count({ collection: 'inquiries', overrideAccess: true })).totalDocs).toBe(
      1,
    )
  })

  it('switching from an online checkout keeps the same enrollment and lengthens the hold', async () => {
    const learner = await makeUser(payload, 'student', 'ravi')
    const online = await beginCheckout(payload, {
      userId: learner.id,
      batchId: batch.id,
      consentText: CONSENT,
    })
    const { enrollment: e } = await requestOfflinePayment(payload, {
      userId: learner.id,
      batchId: batch.id,
      consentText: CONSENT,
    })
    expect(e.id).toBe(online.enrollment.id)
    expect(new Date(e.holdExpiresAt!).getTime()).toBeGreaterThan(Date.now() + 47 * 3600_000)
  })

  it('the instructions email carries the institute’s payment details and the reference', async () => {
    await payload.updateGlobal({
      slug: 'site-settings',
      data: { offlinePaymentInstructions: 'Pay to UPI id learnhub@sample.' },
      overrideAccess: true,
    })
    const learner = await makeUser(payload, 'student', 'meera')
    const { enrollment: e } = await requestOfflinePayment(payload, {
      userId: learner.id,
      batchId: batch.id,
      consentText: CONSENT,
    })
    const email = await composeEmail(payload, 'enrollment.offlineRequested', e.id)
    expect(email?.text).toContain('Pay to UPI id learnhub@sample.')
    expect(email?.text).toContain(e.reference!)
  })
})

describe('staff recording an offline payment', () => {
  it('confirms the enrollment, issues a receipt, closes the inquiry and is audited', async () => {
    const learner = await makeUser(payload, 'student', 'asha')
    const { enrollment: e } = await requestOfflinePayment(payload, {
      userId: learner.id,
      batchId: batch.id,
      consentText: CONSENT,
    })
    const { payment } = await recordOfflinePayment(payload, staff.id, {
      enrollmentId: e.id,
      method: 'upi_direct',
      reference: 'UPI-12345',
      paidOn: today(),
    })
    expect(payment).toMatchObject({
      status: 'succeeded',
      method: 'upi_direct',
      reference: 'UPI-12345',
      amountPaise: 1_000_000,
    })
    expect(payment.receiptNumber).toMatch(/^RC-/)
    expect((await enrollment(e.id)).status).toBe('confirmed')
    const inquiry = (await payload.find({ collection: 'inquiries', overrideAccess: true })).docs[0]
    expect(inquiry!.stage).toBe('enrolled')
    expect(await auditActions()).toEqual(
      expect.arrayContaining(['payment.recorded_offline', 'enrollment.confirmed']),
    )
    const audit = await payload.find({
      collection: 'audit-logs',
      where: { action: { equals: 'payment.recorded_offline' } },
      overrideAccess: true,
    })
    expect(audit.docs[0]!.actorLabel).toBe(staff.email)
  })

  it('only staff can record, with a method, a reference and no future date', async () => {
    const learner = await makeUser(payload, 'student', 'asha')
    const { enrollment: e } = await requestOfflinePayment(payload, {
      userId: learner.id,
      batchId: batch.id,
      consentText: CONSENT,
    })
    const input = { enrollmentId: e.id, method: 'cash' as const, reference: 'R1', paidOn: today() }
    await expect(recordOfflinePayment(payload, learner.id, input)).rejects.toMatchObject({
      code: 'not_staff',
    })
    await expect(
      recordOfflinePayment(payload, staff.id, { ...input, reference: ' ' }),
    ).rejects.toMatchObject({
      code: 'invalid_input',
    })
    await expect(
      recordOfflinePayment(payload, staff.id, { ...input, paidOn: '2099-01-01' }),
    ).rejects.toMatchObject({
      code: 'invalid_input',
    })
    expect(await paymentsOf(e.id)).toHaveLength(0)
  })

  it('a lapsed hold can still be paid while a seat is free, never beyond capacity', async () => {
    const asha = await makeUser(payload, 'student', 'asha')
    const old = new Date(Date.now() - 49 * 3600_000)
    const { enrollment: e } = await requestOfflinePayment(payload, {
      userId: asha.id,
      batchId: batch.id,
      consentText: CONSENT,
      now: old,
    })
    const { expireSeatHolds } = await import('@/modules/enrollment/service')
    await expireSeatHolds(payload)
    expect((await enrollment(e.id)).status).toBe('cancelled')

    // Two others take both seats.
    for (const who of ['b1', 'b2']) {
      const other = await makeUser(payload, 'student', who)
      await staffEnroll(payload, staff.id, {
        studentEmail: other.email,
        batchId: batch.id,
        method: 'cash',
        reference: who,
        paidOn: today(),
      })
    }
    await expect(
      recordOfflinePayment(payload, staff.id, {
        enrollmentId: e.id,
        method: 'cash',
        reference: 'late',
        paidOn: today(),
      }),
    ).rejects.toMatchObject({ code: 'full' })
    expect(await paymentsOf(e.id)).toHaveLength(0)
    expect(await seats()).toBe(2)
  })
})

describe('staff enrolling a learner directly', () => {
  it('works for a closed batch but never beyond capacity, and needs a student account', async () => {
    await payload.update({
      collection: 'batches',
      id: batch.id,
      data: { status: 'in_progress' },
      overrideAccess: true,
    })
    const input = {
      batchId: batch.id,
      method: 'bank_transfer' as const,
      reference: 'NEFT1',
      paidOn: today(),
    }
    for (const who of ['s1', 's2']) {
      const learner = await makeUser(payload, 'student', who)
      const { enrollment: e } = await staffEnroll(payload, staff.id, {
        ...input,
        studentEmail: learner.email,
      })
      expect(e.source).toBe('staff')
    }
    const third = await makeUser(payload, 'student', 's3')
    await expect(
      staffEnroll(payload, staff.id, { ...input, studentEmail: third.email }),
    ).rejects.toMatchObject({
      code: 'full',
    })
    await expect(
      staffEnroll(payload, staff.id, { ...input, studentEmail: 'nobody@nowhere.test' }),
    ).rejects.toBeInstanceOf(PaymentActionError)
  })
})

describe('refund policy', () => {
  it('full refund a week or more before the start; minus classes held in the first two; otherwise staff decide', () => {
    expect(
      suggestRefund({
        refundablePaise: 1_000_000,
        daysUntilStart: 7,
        classesHeld: 0,
        totalClasses: 8,
      }),
    ).toEqual({
      rule: 'full',
      amountPaise: 1_000_000,
    })
    expect(
      suggestRefund({
        refundablePaise: 1_000_000,
        daysUntilStart: -3,
        classesHeld: 2,
        totalClasses: 8,
      }),
    ).toEqual({
      rule: 'pro_rata',
      amountPaise: 750_000,
    })
    expect(
      suggestRefund({
        refundablePaise: 999_900,
        daysUntilStart: -1,
        classesHeld: 1,
        totalClasses: 3,
      }),
    ).toEqual({
      rule: 'pro_rata',
      amountPaise: 666_600,
    })
    expect(
      suggestRefund({
        refundablePaise: 1_000_000,
        daysUntilStart: 3,
        classesHeld: 0,
        totalClasses: 8,
      }).rule,
    ).toBe('review')
    expect(
      suggestRefund({
        refundablePaise: 1_000_000,
        daysUntilStart: -20,
        classesHeld: 3,
        totalClasses: 8,
      }).rule,
    ).toBe('review')
  })
})

describe('refunds', () => {
  it('learner requests → staff approve through the gateway → seat freed, all audited and emailed', async () => {
    const { learner, enrollmentId } = await paidOnline()
    expect(await seats()).toBe(1)
    const { refund } = await requestRefund(payload, {
      enrollmentId,
      actorId: learner.id,
      reason: 'Timings clash',
    })
    expect(refund).toMatchObject({ status: 'requested', amountPaise: 1_000_000 }) // 3 weeks ahead: full
    expect((await paymentsOf(enrollmentId))[0]!.status).toBe('refund_pending')
    await expect(
      requestRefund(payload, { enrollmentId, actorId: learner.id, reason: 'again' }),
    ).rejects.toMatchObject({
      code: 'already_requested',
    })

    await approveRefund(payload, staff.id, {
      refundId: refund.id,
      amountPaise: 1_000_000,
      method: 'gateway',
    })
    const [payment] = await paymentsOf(enrollmentId)
    expect(payment).toMatchObject({ status: 'refunded', refundedPaise: 1_000_000 })
    const processed = await payload.findByID({
      collection: 'refunds',
      id: refund.id,
      overrideAccess: true,
    })
    expect(processed.providerRefundId).toMatch(/^rfnd_mock_/)
    expect((await enrollment(enrollmentId)).status).toBe('withdrawn')
    expect(await seats()).toBe(0)
    expect(await auditActions()).toEqual(
      expect.arrayContaining(['refund.requested', 'refund.processed', 'enrollment.withdrawn']),
    )
    const kinds = (await queuedEmails(payload)).map(([kind]) => kind)
    expect(kinds).toEqual(expect.arrayContaining(['refund.staffAlert', 'refund.processed']))
    const email = await composeEmail(payload, 'refund.processed', refund.id)
    expect(email?.to).toBe(learner.email)
  })

  it('a partial refund leaves the payment partly refunded; an offline payback needs a reference', async () => {
    const { learner, enrollmentId } = await paidOnline()
    const { refund } = await requestRefund(payload, {
      enrollmentId,
      actorId: learner.id,
      reason: 'Leaving',
    })
    await expect(
      approveRefund(payload, staff.id, {
        refundId: refund.id,
        amountPaise: 400_000,
        method: 'offline',
      }),
    ).rejects.toMatchObject({ code: 'reference_required' })
    await expect(
      approveRefund(payload, staff.id, {
        refundId: refund.id,
        amountPaise: 2_000_000,
        method: 'gateway',
      }),
    ).rejects.toMatchObject({ code: 'amount' })
    await approveRefund(payload, staff.id, {
      refundId: refund.id,
      amountPaise: 400_000,
      method: 'offline',
      reference: 'NEFT-BACK-1',
    })
    expect((await paymentsOf(enrollmentId))[0]).toMatchObject({
      status: 'partially_refunded',
      refundedPaise: 400_000,
    })
  })

  it('a rejected request keeps the seat and the payment', async () => {
    const { learner, enrollmentId } = await paidOnline()
    const { refund } = await requestRefund(payload, {
      enrollmentId,
      actorId: learner.id,
      reason: 'Changed my mind',
    })
    await expect(
      rejectRefund(payload, staff.id, { refundId: refund.id, note: ' ' }),
    ).rejects.toBeInstanceOf(RefundError)
    await rejectRefund(payload, staff.id, {
      refundId: refund.id,
      note: 'Outside the refund window.',
    })
    expect((await paymentsOf(enrollmentId))[0]!.status).toBe('succeeded')
    expect((await enrollment(enrollmentId)).status).toBe('confirmed')
    expect(await seats()).toBe(1)
    const email = await composeEmail(payload, 'refund.rejected', refund.id)
    expect(email?.text).toContain('Outside the refund window.')
  })

  it('learners can’t refund someone else’s enrollment; learners can’t approve', async () => {
    const { learner, enrollmentId } = await paidOnline('owner')
    const other = await makeUser(payload, 'student', 'other')
    await expect(
      requestRefund(payload, { enrollmentId, actorId: other.id, reason: 'x' }),
    ).rejects.toMatchObject({
      code: 'not_refundable',
    })
    const { refund } = await requestRefund(payload, {
      enrollmentId,
      actorId: learner.id,
      reason: 'x',
    })
    await expect(
      approveRefund(payload, learner.id, {
        refundId: refund.id,
        amountPaise: 100,
        method: 'gateway',
      }),
    ).rejects.toMatchObject({ code: 'not_staff' })
  })

  it('staff can withdraw a learner without a refund, freeing the seat', async () => {
    const { enrollmentId } = await paidOnline()
    await withdrawWithoutRefund(payload, staff.id, {
      enrollmentId,
      reason: 'Left after the refund window',
    })
    expect((await enrollment(enrollmentId)).status).toBe('withdrawn')
    expect(await seats()).toBe(0)
  })
})

describe('cancelling before paying', () => {
  it('the learner cancels their own unpaid enrollment, freeing the seat; nobody else can', async () => {
    const learner = await makeUser(payload, 'student', 'asha')
    const other = await makeUser(payload, 'student', 'other')
    const { enrollment: e } = await requestOfflinePayment(payload, {
      userId: learner.id,
      batchId: batch.id,
      consentText: CONSENT,
    })
    await expect(
      cancelUnpaidEnrollment(payload, { enrollmentId: e.id, actorId: other.id }),
    ).rejects.toBeInstanceOf(PaymentActionError)
    await cancelUnpaidEnrollment(payload, { enrollmentId: e.id, actorId: learner.id })
    expect((await enrollment(e.id)).status).toBe('cancelled')
    expect(await seats()).toBe(0)
    const inquiry = (await payload.find({ collection: 'inquiries', overrideAccess: true })).docs[0]
    expect(inquiry!.stage).toBe('closed')
  })
})
