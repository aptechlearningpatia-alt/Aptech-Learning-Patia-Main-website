import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { safeNext } from '@/modules/accounts/current-user'
import { registerStudent } from '@/modules/accounts/register'
import { getSeatsTaken } from '@/modules/batches/seats'
import { startEnrollment } from '@/modules/enrollment/service'
import { mockEvent } from '@/modules/payments/mock-provider'
import { cancelUnpaidEnrollment } from '@/modules/payments/refunds'
import { beginCheckout, handlePaymentEvent, payForEnrollment } from '@/modules/payments/service'
import { mockProvider } from '@/modules/payments/mock-provider'
import type { Batch, Course, Payment, User } from '@/payload-types'

import { makeBatch, makeCourse, makeUser, resetWorld } from '../helpers/fixtures'
import { clearCollections } from '../helpers/test-db'

/** Regression tests for the R1 security and code review findings. */
let payload: Payload
let course: Course
let batch: Batch
const CONSENT = 'I agree.'

const paymentsOf = async (enrollmentId: number) =>
  (
    await payload.find({
      collection: 'payments',
      where: { enrollment: { equals: enrollmentId } },
      sort: 'createdAt',
      overrideAccess: true,
    })
  ).docs as Payment[]
const pay = (payment: Payment, outcome: 'succeeded' | 'failed' = 'succeeded') =>
  handlePaymentEvent(
    payload,
    'mock',
    mockEvent(
      { orderId: payment.providerOrderId!, amountPaise: payment.amountPaise, currency: 'INR' },
      outcome,
    ),
  )
const statusOf = async (id: number) =>
  (await payload.findByID({ collection: 'enrollments', id, overrideAccess: true })).status

beforeAll(async () => {
  payload = await getPayload({ config })
})

beforeEach(async () => {
  await resetWorld(payload)
  course = await makeCourse(payload)
  batch = await makeBatch(payload, course, { capacity: 1 })
})

describe('late and unexpected payments', () => {
  it('money for a checkout the learner cancelled is recorded and refunded, not lost', async () => {
    const learner = await makeUser(payload, 'student', 'asha')
    const step = await beginCheckout(payload, {
      userId: learner.id,
      batchId: batch.id,
      consentText: CONSENT,
    })
    const [order] = await paymentsOf(step.enrollment.id)
    await cancelUnpaidEnrollment(payload, { enrollmentId: step.enrollment.id, actorId: learner.id })
    expect((await paymentsOf(step.enrollment.id))[0]!.status).toBe('failed') // the order was voided

    const result = await pay(order!)
    expect(result).toMatchObject({ outcome: 'seat_lost', status: 'refund_pending' })
    expect(await statusOf(step.enrollment.id)).toBe('cancelled')
    const refunds = await payload.find({ collection: 'refunds', overrideAccess: true })
    expect(refunds.docs[0]?.reason).toMatch(/cancelled or replaced/)
  })

  it('a second payment for a seat that is already paid is refunded', async () => {
    const learner = await makeUser(payload, 'student', 'ravi')
    const step = await beginCheckout(payload, {
      userId: learner.id,
      batchId: batch.id,
      consentText: CONSENT,
    })
    const [first] = await paymentsOf(step.enrollment.id)
    await pay(first!, 'failed')
    await payForEnrollment(payload, mockProvider, step.enrollment.id, learner.id)
    const [, second] = await paymentsOf(step.enrollment.id)
    await pay(second!)
    expect(await statusOf(step.enrollment.id)).toBe('confirmed')

    // The first order is captured late.
    const late = await pay(first!)
    expect(late).toMatchObject({ outcome: 'seat_lost', status: 'refund_pending' })
    expect(await statusOf(step.enrollment.id)).toBe('confirmed')
    expect((await paymentsOf(step.enrollment.id)).map((p) => p.status)).toEqual([
      'refund_pending',
      'succeeded',
    ])
  })

  it('a payment arriving after the hold lapsed — before the sweep ran — can’t overbook the batch', async () => {
    const asha = await makeUser(payload, 'student', 'asha')
    const old = await startEnrollment(payload, {
      userId: asha.id,
      batchId: batch.id,
      consentText: CONSENT,
      now: new Date(Date.now() - 20 * 60_000),
    })
    await payForEnrollment(payload, mockProvider, old.enrollment.id, asha.id).catch(() => null)
    // Asha's hold has lapsed (no sweep yet); Ravi takes the only seat and pays.
    const ravi = await makeUser(payload, 'student', 'ravi')
    const taken = await beginCheckout(payload, {
      userId: ravi.id,
      batchId: batch.id,
      consentText: CONSENT,
    })
    await pay((await paymentsOf(taken.enrollment.id))[0]!)

    // Asha's payment for the lapsed checkout comes in.
    const { docs } = await payload.find({
      collection: 'payments',
      where: { enrollment: { equals: old.enrollment.id } },
      overrideAccess: true,
    })
    if (docs[0]) {
      const result = await pay(docs[0] as Payment)
      expect(result.outcome).toBe('seat_lost')
    }
    expect(await statusOf(old.enrollment.id)).not.toBe('confirmed')
    expect((await getSeatsTaken(payload, [batch.id])).get(batch.id)).toBe(1)
  })
})

describe('discount codes and open checkouts', () => {
  it('parallel checkouts in different batches can’t both use a code’s last redemption', async () => {
    const other = await makeBatch(payload, course, { capacity: 5 })
    const big = await makeBatch(payload, course, { capacity: 5 })
    await payload.create({
      collection: 'discount-codes',
      data: { code: 'LASTONE', type: 'percent', value: 10, maxRedemptions: 1, active: true },
      overrideAccess: true,
    })
    const [a, b] = await Promise.all([
      makeUser(payload, 'student', 'a'),
      makeUser(payload, 'student', 'b'),
    ])
    const results = await Promise.allSettled([
      startEnrollment(payload, {
        userId: a.id,
        batchId: other.id,
        consentText: CONSENT,
        discountCode: 'LASTONE',
      }),
      startEnrollment(payload, {
        userId: b.id,
        batchId: big.id,
        consentText: CONSENT,
        discountCode: 'LASTONE',
      }),
    ])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  })

  it('a learner can hold at most three unpaid checkouts at once', async () => {
    const learner = await makeUser(payload, 'student', 'busy')
    const batches = await Promise.all(
      [1, 2, 3, 4].map(() => makeBatch(payload, course, { capacity: 5 })),
    )
    for (const b of batches.slice(0, 3))
      await startEnrollment(payload, { userId: learner.id, batchId: b.id, consentText: CONSENT })
    await expect(
      startEnrollment(payload, {
        userId: learner.id,
        batchId: batches[3]!.id,
        consentText: CONSENT,
      }),
    ).rejects.toMatchObject({ code: 'too_many_pending' })
  })
})

describe('accounts', () => {
  it('redirect targets can’t leave the site, even with tabs or backslashes', () => {
    expect(safeNext('/courses?x=1#y')).toBe('/courses?x=1#y')
    for (const evil of [
      '//evil.test',
      '/\t/evil.test',
      '/\\evil.test',
      'https://evil.test',
      '/%0a/x\n',
    ])
      expect(safeNext(evil, '/home')).toBe('/home')
  })

  it('on an empty database a public sign-up is still a student', async () => {
    await clearCollections(payload, ['users'])
    const { user } = await registerStudent(payload, {
      name: 'First Visitor',
      email: `first.${Date.now()}@review.test`,
      password: 'a-long-enough-password',
      ipHash: 'review-test',
    })
    const stored = (await payload.findByID({
      collection: 'users',
      id: user.id,
      overrideAccess: true,
    })) as User
    expect(stored.role).toBe('student')
    expect(stored.emailVerifiedAt).toBeFalsy()
  })
})
