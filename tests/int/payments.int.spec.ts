import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { getSeatsTaken } from '@/modules/batches/seats'
import { expireSeatHolds } from '@/modules/enrollment/service'
import { composeEmail } from '@/modules/notifications/compose'
import {
  MOCK_SIGNATURE_HEADER,
  mockEvent,
  mockOrderFromToken,
  mockProvider,
  signMockWebhook,
} from '@/modules/payments/mock-provider'
import { loadReceipt, renderReceipt } from '@/modules/payments/receipt'
import {
  beginCheckout,
  getCheckoutStatus,
  handlePaymentEvent,
  payForEnrollment,
} from '@/modules/payments/service'
import type { Batch, Course, Payment, User } from '@/payload-types'

import { clearCollections } from '../helpers/test-db'

/** M10 acceptance: checkout, signed webhooks, idempotency, retries, receipts. */
let payload: Payload
let course: Course
const run = Date.now()
const CONSENT = 'I agree to the terms.'

async function student(who: string): Promise<User> {
  return payload.create({
    collection: 'users',
    data: {
      name: who,
      email: `${who}.${run}@pay.test`,
      password: 'correct-horse-battery',
      role: 'student',
      emailVerifiedAt: new Date().toISOString(),
    },
    overrideAccess: true,
  })
}

async function batch(overrides: Partial<Batch> = {}): Promise<Batch> {
  return payload.create({
    collection: 'batches',
    data: {
      course: course.id,
      code: `P${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      status: 'open',
      startDate: '2027-02-01',
      endDate: '2027-02-26',
      weekdays: ['tue', 'thu'],
      startTime: '19:30',
      durationMinutes: 90,
      timezone: 'Asia/Kolkata',
      capacity: 5,
      feeRupees: 9999,
      ...overrides,
    },
    overrideAccess: true,
  })
}

const checkout = (userId: number, batchId: number, discountCode?: string) =>
  beginCheckout(payload, { userId, batchId, consentText: CONSENT, discountCode })

const paymentsFor = async (enrollmentId: number) =>
  (
    await payload.find({
      collection: 'payments',
      where: { enrollment: { equals: enrollmentId } },
      sort: 'createdAt',
      overrideAccess: true,
    })
  ).docs as Payment[]

/** The gateway reports an outcome for the payment's order. */
const report = (payment: Payment, outcome: 'succeeded' | 'failed' | 'pending', at = new Date()) =>
  handlePaymentEvent(
    payload,
    'mock',
    mockEvent(
      { orderId: payment.providerOrderId!, amountPaise: payment.amountPaise, currency: 'INR' },
      outcome,
      at,
    ),
  )

const enrollmentStatus = async (id: number) =>
  (await payload.findByID({ collection: 'enrollments', id, overrideAccess: true })).status

beforeAll(async () => {
  payload = await getPayload({ config })
})

beforeEach(async () => {
  await clearCollections(payload, [
    'payment-events',
    'discount-codes',
    'class-sessions',
    'batches',
    'courses',
    'categories',
    'subjects',
    'users',
    'audit-logs',
    'payload-jobs',
  ])
  await payload.create({
    collection: 'users',
    data: {
      name: 'Admin',
      email: `admin.${run}@pay.test`,
      password: 'correct-horse-battery',
      role: 'admin',
    },
    overrideAccess: true,
  })
  const category = await payload.create({
    collection: 'categories',
    data: { name: 'Short', kind: 'short_term', summary: 's' },
    overrideAccess: true,
  })
  const subject = await payload.create({
    collection: 'subjects',
    data: { name: 'Data' },
    overrideAccess: true,
  })
  course = await payload.create({
    collection: 'courses',
    data: {
      title: 'SQL Basics',
      overview: 'o',
      category: category.id,
      subject: subject.id,
      level: 'beginner',
      audiences: ['college_students'],
      outcomes: [{ item: 'x' }],
      teachingHours: 10,
      durationWeeks: 4,
      language: 'english',
      deliveryMode: 'live_online',
      certificate: { type: 'institute_completion' },
      _status: 'published',
    },
    overrideAccess: true,
  })
})

describe('mock gateway webhooks', () => {
  const event = mockEvent({ orderId: 'order_x', amountPaise: 100, currency: 'INR' }, 'succeeded')
  const body = JSON.stringify(event)
  const headers = (signature: string) => new Headers({ [MOCK_SIGNATURE_HEADER]: signature })

  it('accept only a correct, recent signature over the exact body', () => {
    expect(mockProvider.verifyWebhook(body, headers(signMockWebhook(body)))).toEqual(event)
    expect(
      mockProvider.verifyWebhook(body.replace('100', '1'), headers(signMockWebhook(body))),
    ).toBeNull()
    expect(mockProvider.verifyWebhook(body, headers('t=1,v1=abc'))).toBeNull()
    expect(mockProvider.verifyWebhook(body, new Headers())).toBeNull()
    const old = signMockWebhook(body, new Date(Date.now() - 10 * 60_000))
    expect(mockProvider.verifyWebhook(body, headers(old))).toBeNull()
  })

  it('checkout links carry a signed order that cannot be altered', () => {
    const url = new URL(
      mockProvider.checkoutUrl(
        { orderId: 'order_y', amountPaise: 500, currency: 'INR', receipt: 'r', description: 'd' },
        'http://localhost/checkout/x',
      ),
    )
    const token = url.searchParams.get('order')!
    expect(mockOrderFromToken(token)).toMatchObject({ orderId: 'order_y', amountPaise: 500 })
    expect(mockOrderFromToken(token.replace(/^./, 'x'))).toBeNull()
  })
})

describe('checkout', () => {
  it('reserves the seat and opens one order, however many times Pay is clicked', async () => {
    const b = await batch()
    const asha = await student('asha')
    const clicks = await Promise.all([checkout(asha.id, b.id), checkout(asha.id, b.id)])
    const again = await checkout(asha.id, b.id)
    expect(clicks.every((s) => s.next === 'pay')).toBe(true)
    expect(new Set([...clicks, again].map((s) => s.enrollment.id)).size).toBe(1)
    const payments = await paymentsFor(again.enrollment.id)
    expect(payments).toHaveLength(1)
    expect(payments[0]).toMatchObject({ status: 'created', amountPaise: 999_900, method: 'online' })
    expect(await getSeatsTaken(payload, [b.id]).then((m) => m.get(b.id))).toBe(1)
  })

  it('a verified success confirms the enrollment, issues a receipt and queues the email', async () => {
    const b = await batch()
    const asha = await student('asha')
    const { enrollment } = await checkout(asha.id, b.id)
    const [payment] = await paymentsFor(enrollment.id)
    const result = await report(payment!, 'succeeded')
    expect(result).toMatchObject({ outcome: 'applied', status: 'succeeded' })
    expect(result.jobIds).toHaveLength(1)
    const [paid] = await paymentsFor(enrollment.id)
    expect(paid).toMatchObject({ status: 'succeeded' })
    expect(paid!.receiptNumber).toMatch(/^RC-\d{4}-\d{6}$/)
    expect(paid!.providerPaymentId).toMatch(/^pay_mock_/)
    expect(await enrollmentStatus(enrollment.id)).toBe('confirmed')

    const audit = await payload.find({
      collection: 'audit-logs',
      where: { action: { in: ['payment.succeeded', 'enrollment.confirmed'] } },
      overrideAccess: true,
    })
    expect(audit.totalDocs).toBe(2)
  })

  it('duplicate and out-of-order webhooks change nothing', async () => {
    const b = await batch()
    const asha = await student('asha')
    const { enrollment } = await checkout(asha.id, b.id)
    const [payment] = await paymentsFor(enrollment.id)
    const success = mockEvent(
      { orderId: payment!.providerOrderId!, amountPaise: payment!.amountPaise, currency: 'INR' },
      'succeeded',
    )
    const deliveries = await Promise.all([
      handlePaymentEvent(payload, 'mock', success),
      handlePaymentEvent(payload, 'mock', success),
      handlePaymentEvent(payload, 'mock', success),
    ])
    expect(deliveries.map((d) => d.outcome).sort()).toEqual(['applied', 'duplicate', 'duplicate'])
    expect((await report(payment!, 'failed')).outcome).toBe('ignored')
    expect((await report(payment!, 'succeeded')).outcome).toBe('ignored')

    const payments = await paymentsFor(enrollment.id)
    expect(payments).toHaveLength(1)
    expect(payments[0]!.status).toBe('succeeded')
    expect(await enrollmentStatus(enrollment.id)).toBe('confirmed')
    const enrollments = await payload.count({
      collection: 'enrollments',
      where: { student: { equals: asha.id } },
      overrideAccess: true,
    })
    expect(enrollments.totalDocs).toBe(1)
  })

  it('refuses events for unknown orders or with the wrong amount', async () => {
    const b = await batch()
    const asha = await student('asha')
    const { enrollment } = await checkout(asha.id, b.id)
    const [payment] = await paymentsFor(enrollment.id)
    const wrong = await handlePaymentEvent(
      payload,
      'mock',
      mockEvent(
        { orderId: payment!.providerOrderId!, amountPaise: 100, currency: 'INR' },
        'succeeded',
      ),
    )
    expect(wrong.outcome).toBe('amount_mismatch')
    expect(await enrollmentStatus(enrollment.id)).toBe('pending_payment')
    const unknown = await handlePaymentEvent(
      payload,
      'mock',
      mockEvent({ orderId: 'order_nope', amountPaise: 100, currency: 'INR' }, 'succeeded'),
    )
    expect(unknown.outcome).toBe('unknown_order')
  })

  it('after a failure the learner retries with a new order and can still succeed', async () => {
    const b = await batch()
    const asha = await student('asha')
    const { enrollment } = await checkout(asha.id, b.id)
    const [first] = await paymentsFor(enrollment.id)
    const failed = await report(first!, 'failed')
    expect(failed).toMatchObject({ outcome: 'applied', status: 'failed' })
    expect(failed.jobIds).toHaveLength(1) // "payment failed" email
    const status = await getCheckoutStatus(payload, asha, enrollment.reference!)
    expect(status?.state).toBe('failed')

    const retry = await payForEnrollment(payload, mockProvider, enrollment.id, asha.id)
    expect(retry.next).toBe('pay')
    const [, second] = await paymentsFor(enrollment.id)
    expect(second!.providerOrderId).not.toBe(first!.providerOrderId)
    await report(second!, 'succeeded')
    expect(await enrollmentStatus(enrollment.id)).toBe('confirmed')
    expect((await paymentsFor(enrollment.id)).map((p) => p.status)).toEqual(['failed', 'succeeded'])
  })

  it('a pending payment keeps the seat past the hold, then succeeds later', async () => {
    const b = await batch()
    const asha = await student('asha')
    const { enrollment } = await checkout(asha.id, b.id)
    const [payment] = await paymentsFor(enrollment.id)
    await report(payment!, 'pending')
    expect((await getCheckoutStatus(payload, asha, enrollment.reference!))?.state).toBe(
      'processing',
    )

    await expireSeatHolds(payload, new Date(Date.now() + 20 * 60_000))
    expect(await enrollmentStatus(enrollment.id)).toBe('pending_payment')
    await report(payment!, 'succeeded')
    expect(await enrollmentStatus(enrollment.id)).toBe('confirmed')
  })

  it('money arriving after the seat has gone is flagged for a full refund', async () => {
    const b = await batch({ capacity: 1 })
    const asha = await student('asha')
    const { enrollment } = await checkout(asha.id, b.id)
    const [payment] = await paymentsFor(enrollment.id)
    // Asha's hold lapses and Ravi takes the only seat.
    await expireSeatHolds(payload, new Date(Date.now() + 20 * 60_000))
    const ravi = await student('ravi')
    const taken = await checkout(ravi.id, b.id)
    const [raviPayment] = await paymentsFor(taken.enrollment.id)
    await report(raviPayment!, 'succeeded')

    const late = await report(payment!, 'succeeded')
    expect(late).toMatchObject({ outcome: 'seat_lost', status: 'refund_pending' })
    expect(late.jobIds).toHaveLength(2) // learner + staff
    const refunds = await payload.find({ collection: 'refunds', overrideAccess: true })
    expect(refunds.docs).toHaveLength(1)
    expect(refunds.docs[0]).toMatchObject({
      status: 'requested',
      amountPaise: payment!.amountPaise,
    })
    expect(await enrollmentStatus(enrollment.id)).toBe('cancelled')
    expect((await getCheckoutStatus(payload, asha, enrollment.reference!))?.state).toBe('seat_lost')
    expect(await getSeatsTaken(payload, [b.id]).then((m) => m.get(b.id))).toBe(1)
  })

  it('a 100% discount confirms the seat without a payment', async () => {
    const b = await batch()
    await payload.create({
      collection: 'discount-codes',
      data: { code: 'SCHOLAR', type: 'percent', value: 100, active: true },
      overrideAccess: true,
    })
    const asha = await student('asha')
    const step = await checkout(asha.id, b.id, 'scholar')
    expect(step.next).toBe('status')
    expect(await enrollmentStatus(step.enrollment.id)).toBe('confirmed')
    expect(await paymentsFor(step.enrollment.id)).toHaveLength(0)
  })
})

describe('privacy', () => {
  it('learners see only their own enrollment status and payments', async () => {
    const b = await batch()
    const asha = await student('asha')
    const ravi = await student('ravi')
    const { enrollment } = await checkout(asha.id, b.id)
    await checkout(ravi.id, b.id)

    expect(await getCheckoutStatus(payload, asha, enrollment.reference!)).not.toBeNull()
    expect(await getCheckoutStatus(payload, ravi, enrollment.reference!)).toBeNull()
    const seen = await payload.find({ collection: 'payments', user: ravi, overrideAccess: false })
    expect(seen.docs).toHaveLength(1)
    expect(seen.docs.every((p) => p.enrollment !== enrollment.id)).toBe(true)
    await expect(
      payload.find({ collection: 'payment-events', user: ravi, overrideAccess: false }),
    ).rejects.toThrow()
  })
})

describe('receipt and emails', () => {
  it('produces a PDF receipt and a confirmation email with it attached', async () => {
    const b = await batch()
    const asha = await student('asha')
    const { enrollment } = await checkout(asha.id, b.id)
    const [payment] = await paymentsFor(enrollment.id)
    await report(payment!, 'succeeded')
    const data = await loadReceipt(payload, payment!.id)
    expect(data).toMatchObject({
      amountPaise: 999_900,
      reference: enrollment.reference,
      course: 'SQL Basics',
    })
    const pdf = await renderReceipt(data!)
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF')

    const email = await composeEmail(payload, 'enrollment.confirmed', enrollment.id)
    expect(email?.to).toBe(asha.email)
    expect(email?.subject).toBe('You’re enrolled: SQL Basics')
    expect(email?.text).toContain(enrollment.reference!)
    expect(email?.attachments?.[0]).toMatchObject({
      filename: `${data!.receiptNumber}.pdf`,
      contentType: 'application/pdf',
    })
  })

  it('does not send a stale "payment failed" email once a newer attempt exists', async () => {
    const b = await batch()
    const asha = await student('asha')
    const { enrollment } = await checkout(asha.id, b.id)
    const [first] = await paymentsFor(enrollment.id)
    await report(first!, 'failed')
    expect(await composeEmail(payload, 'payment.failed', first!.id)).not.toBeNull()
    await payForEnrollment(payload, mockProvider, enrollment.id, asha.id)
    expect(await composeEmail(payload, 'payment.failed', first!.id)).toBeNull()
  })
})
