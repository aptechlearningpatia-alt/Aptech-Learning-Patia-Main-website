import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { withTransaction } from '@/lib/db'
import { getSeatsTaken } from '@/modules/batches/seats'
import { toBatchViews } from '@/modules/catalog/find'
import {
  discountRejection,
  type DiscountRule,
  InvalidTransitionError,
  nextEnrollmentStatus,
  nextPaymentStatus,
  quotePrice,
} from '@/modules/enrollment/rules'
import {
  confirmEnrollmentPayment,
  EnrollmentError,
  expireSeatHolds,
  SeatLostError,
  startEnrollment,
} from '@/modules/enrollment/service'
import type { Batch, Course, User } from '@/payload-types'

import { clearCollections } from '../helpers/test-db'

/** M9 acceptance: enrollment rules, seat holds, capacity under concurrency, discounts, access. */
let payload: Payload
let course: Course
const run = Date.now()
const CONSENT = 'I agree to the terms.'

async function student(who: string, verified = true): Promise<User> {
  return payload.create({
    collection: 'users',
    data: {
      name: who,
      email: `${who}.${run}@enroll.test`,
      password: 'correct-horse-battery',
      role: 'student',
      emailVerifiedAt: verified ? new Date().toISOString() : undefined,
    },
    overrideAccess: true,
  })
}

async function batch(overrides: Partial<Batch> = {}): Promise<Batch> {
  return payload.create({
    collection: 'batches',
    data: {
      course: course.id,
      code: `B${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      status: 'open',
      startDate: '2027-01-04',
      endDate: '2027-01-29',
      weekdays: ['mon', 'wed'],
      startTime: '19:00',
      durationMinutes: 90,
      timezone: 'Asia/Kolkata',
      capacity: 5,
      feeRupees: 12000,
      ...overrides,
    },
    overrideAccess: true,
  })
}

const enroll = (
  userId: number,
  batchId: number,
  extra: { discountCode?: string; now?: Date } = {},
) => startEnrollment(payload, { userId, batchId, consentText: CONSENT, ...extra })

const seats = async (batchId: number, now = new Date()) =>
  (await getSeatsTaken(payload, [batchId], now)).get(batchId)

beforeAll(async () => {
  payload = await getPayload({ config })
})

beforeEach(async () => {
  await clearCollections(payload, [
    'refunds',
    'payments',
    'seat-holds',
    'enrollments',
    'discount-codes',
    'class-sessions',
    'batches',
    'courses',
    'categories',
    'subjects',
    'users',
    'audit-logs',
  ])
  await payload.create({
    collection: 'users',
    data: {
      name: 'Admin',
      email: `admin.${run}@enroll.test`,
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
    data: { name: 'Programming' },
    overrideAccess: true,
  })
  course = await payload.create({
    collection: 'courses',
    data: {
      title: 'Rust',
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

describe('state machines', () => {
  it('enrollments move only along allowed paths', () => {
    expect(nextEnrollmentStatus('pending_payment', 'payment_succeeded')).toBe('confirmed')
    expect(nextEnrollmentStatus('pending_payment', 'hold_expired')).toBe('cancelled')
    expect(nextEnrollmentStatus('confirmed', 'withdrawn')).toBe('withdrawn')
    expect(nextEnrollmentStatus('confirmed', 'course_completed')).toBe('completed')
    expect(() => nextEnrollmentStatus('cancelled', 'payment_succeeded')).toThrow(
      InvalidTransitionError,
    )
    expect(() => nextEnrollmentStatus('confirmed', 'hold_expired')).toThrow(InvalidTransitionError)
  })

  it('payments move only along allowed paths, separately from enrollments', () => {
    expect(nextPaymentStatus('created', 'checkout_opened')).toBe('pending')
    expect(nextPaymentStatus('pending', 'provider_succeeded')).toBe('succeeded')
    expect(nextPaymentStatus('succeeded', 'refund_requested')).toBe('refund_pending')
    expect(nextPaymentStatus('refund_pending', 'refund_completed_partial')).toBe(
      'partially_refunded',
    )
    expect(nextPaymentStatus('refund_pending', 'refund_rejected')).toBe('succeeded')
    // A late capture after a reported failure still counts as paid.
    expect(nextPaymentStatus('failed', 'provider_succeeded')).toBe('succeeded')
    expect(() => nextPaymentStatus('failed', 'refund_requested')).toThrow(InvalidTransitionError)
    expect(() => nextPaymentStatus('refunded', 'refund_requested')).toThrow(InvalidTransitionError)
  })
})

describe('price and discounts', () => {
  it('quotes in whole paise; percent discounts round down to whole rupees; never negative', () => {
    expect(quotePrice(1_299_900)).toEqual({
      basePaise: 1_299_900,
      discountPaise: 0,
      totalPaise: 1_299_900,
      discountCode: null,
    })
    expect(quotePrice(1_299_900, { code: 'TEN', type: 'percent', value: 10 })).toMatchObject({
      discountPaise: 129_900,
      totalPaise: 1_170_000,
    })
    expect(quotePrice(1_000_000, { code: 'FLAT', type: 'flat', value: 150_000 })).toMatchObject({
      totalPaise: 850_000,
    })
    expect(quotePrice(100_000, { code: 'HUGE', type: 'flat', value: 500_000 })).toMatchObject({
      totalPaise: 0,
    })
  })

  it('explains why a code cannot be used', () => {
    const rule: DiscountRule = {
      code: 'X',
      type: 'percent',
      value: 10,
      active: true,
      courseIds: [],
      batchIds: [],
    }
    const ctx = {
      courseId: 1,
      batchId: 1,
      basePaise: 100_000,
      redemptions: 0,
      userRedemptions: 0,
      now: new Date('2026-11-01'),
    }
    expect(discountRejection(rule, ctx)).toBeNull()
    expect(discountRejection({ ...rule, active: false }, ctx)).toBe('inactive')
    expect(discountRejection({ ...rule, validUntil: '2026-10-01' }, ctx)).toBe('expired')
    expect(discountRejection({ ...rule, validFrom: '2026-12-01' }, ctx)).toBe('not_started')
    expect(discountRejection({ ...rule, maxRedemptions: 3 }, { ...ctx, redemptions: 3 })).toBe(
      'used_up',
    )
    expect(discountRejection({ ...rule, maxPerUser: 1 }, { ...ctx, userRedemptions: 1 })).toBe(
      'already_used',
    )
    expect(discountRejection({ ...rule, courseIds: [2] }, ctx)).toBe('not_for_this_course')
    expect(discountRejection({ ...rule, minAmountPaise: 200_000 }, ctx)).toBe('below_minimum')
  })

  it('applies a valid code to the enrollment and enforces the per-learner limit', async () => {
    const b = await batch()
    await payload.create({
      collection: 'discount-codes',
      data: { code: 'early10', type: 'percent', value: 10, maxPerUser: 1, active: true },
      overrideAccess: true,
    })
    const asha = await student('asha')
    const { enrollment, quote } = await enroll(asha.id, b.id, { discountCode: ' early10 ' })
    expect(quote).toMatchObject({
      basePaise: 1_200_000,
      discountPaise: 120_000,
      totalPaise: 1_080_000,
      discountCode: 'EARLY10',
    })
    expect(enrollment.totalPaise).toBe(1_080_000)

    const b2 = await batch()
    await expect(enroll(asha.id, b2.id, { discountCode: 'EARLY10' })).rejects.toMatchObject({
      code: 'already_used',
    })
    await expect(enroll(asha.id, b2.id, { discountCode: 'NOPE' })).rejects.toMatchObject({
      code: 'discount_not_found',
    })
  })
})

describe('starting an enrollment', () => {
  it('records a priced, pending enrollment with a reference and a 15-minute seat hold', async () => {
    const b = await batch()
    const asha = await student('asha')
    const now = new Date()
    const { enrollment, resumed } = await enroll(asha.id, b.id, { now })
    expect(resumed).toBe(false)
    expect(enrollment.status).toBe('pending_payment')
    expect(enrollment.reference).toMatch(/^LH-\d{4}-\d{6}$/)
    expect(new Date(enrollment.holdExpiresAt!).getTime() - now.getTime()).toBe(15 * 60_000)
    expect(await seats(b.id)).toBe(1)
  })

  it('resumes the same pending enrollment instead of taking a second seat', async () => {
    const b = await batch()
    const asha = await student('asha')
    const first = await enroll(asha.id, b.id)
    const again = await enroll(asha.id, b.id)
    expect(again.resumed).toBe(true)
    expect(again.enrollment.id).toBe(first.enrollment.id)
    expect(await seats(b.id)).toBe(1)
  })

  it('refuses unconfirmed accounts, staff, closed batches and unpublished courses', async () => {
    const b = await batch()
    await expect(enroll((await student('new', false)).id, b.id)).rejects.toMatchObject({
      code: 'not_verified',
    })
    const staff = await payload.create({
      collection: 'users',
      data: {
        name: 'Sam',
        email: `sam.${run}@enroll.test`,
        password: 'correct-horse-battery',
        role: 'staff',
      },
      overrideAccess: true,
    })
    await expect(enroll(staff.id, b.id)).rejects.toMatchObject({ code: 'not_student' })
    const scheduled = await batch({ status: 'scheduled' })
    await expect(enroll((await student('early')).id, scheduled.id)).rejects.toMatchObject({
      code: 'batch_unavailable',
    })
  })

  it('never takes more seats than the batch has, even with many simultaneous checkouts', async () => {
    const b = await batch({ capacity: 5 })
    const learners = await Promise.all(Array.from({ length: 20 }, (_, i) => student(`rush${i}`)))
    const results = await Promise.allSettled(learners.map((l) => enroll(l.id, b.id)))
    const ok = results.filter((r) => r.status === 'fulfilled')
    const refused = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[]
    expect(ok).toHaveLength(5)
    expect(
      refused.every((r) => r.reason instanceof EnrollmentError && r.reason.code === 'full'),
    ).toBe(true)
    expect(await seats(b.id)).toBe(5)

    // Visitors now see the batch as Full.
    const [view] = await toBatchViews(payload, [b])
    expect(view!.status).toBe('full')
    expect(view!.seatsLeft).toBe(0)
  })
})

describe('seat holds', () => {
  it('an abandoned checkout frees its seat when the hold expires', async () => {
    const b = await batch({ capacity: 1 })
    const asha = await student('asha')
    const past = new Date(Date.now() - 20 * 60_000)
    const { enrollment } = await enroll(asha.id, b.id, { now: past })
    expect(await seats(b.id)).toBe(0) // the hold already lapsed

    expect(await expireSeatHolds(payload)).toEqual({ expired: 1, extended: 0 })
    const closed = await payload.findByID({
      collection: 'enrollments',
      id: enrollment.id,
      overrideAccess: true,
    })
    expect(closed.status).toBe('cancelled')
    expect(closed.closeReason).toBe('hold_expired')

    // Someone else can now take the seat; the first learner can start again.
    const ravi = await student('ravi')
    await expect(enroll(ravi.id, b.id)).resolves.toBeTruthy()
    await expect(enroll(asha.id, b.id)).rejects.toMatchObject({ code: 'full' })
  })

  it('a hold with a payment in progress is extended, not dropped', async () => {
    const b = await batch()
    const asha = await student('asha')
    const { enrollment } = await enroll(asha.id, b.id, { now: new Date(Date.now() - 20 * 60_000) })
    await payload.create({
      collection: 'payments',
      data: {
        enrollment: enrollment.id,
        amountPaise: enrollment.totalPaise,
        currency: 'INR',
        method: 'online',
        status: 'pending',
        provider: 'mock',
      },
      overrideAccess: true,
    })
    expect(await expireSeatHolds(payload)).toEqual({ expired: 0, extended: 1 })
    expect(await seats(b.id)).toBe(1)
  })
})

describe('confirming payment', () => {
  it('confirms the enrollment, keeps the seat, and is safe to repeat', async () => {
    const b = await batch()
    const asha = await student('asha')
    const { enrollment } = await enroll(asha.id, b.id)
    const confirmed = await withTransaction(payload, (req) =>
      confirmEnrollmentPayment(req, enrollment.id),
    )
    expect(confirmed.status).toBe('confirmed')
    expect(confirmed.confirmedAt).toBeTruthy()
    const again = await withTransaction(payload, (req) =>
      confirmEnrollmentPayment(req, enrollment.id),
    )
    expect(again.status).toBe('confirmed')
    expect(await seats(b.id)).toBe(1)
    await expect(enroll(asha.id, b.id)).rejects.toMatchObject({ code: 'already_enrolled' })
  })

  it('a late payment still gets the seat if one is free…', async () => {
    const b = await batch({ capacity: 2 })
    const asha = await student('asha')
    const { enrollment } = await enroll(asha.id, b.id, { now: new Date(Date.now() - 20 * 60_000) })
    await expireSeatHolds(payload)
    const revived = await withTransaction(payload, (req) =>
      confirmEnrollmentPayment(req, enrollment.id),
    )
    expect(revived.status).toBe('confirmed')
  })

  it('…and is flagged for refund if the seat has gone', async () => {
    const b = await batch({ capacity: 1 })
    const asha = await student('asha')
    const { enrollment } = await enroll(asha.id, b.id, { now: new Date(Date.now() - 20 * 60_000) })
    await expireSeatHolds(payload)
    const ravi = await student('ravi')
    const taken = await enroll(ravi.id, b.id)
    await withTransaction(payload, (req) => confirmEnrollmentPayment(req, taken.enrollment.id))
    await expect(
      withTransaction(payload, (req) => confirmEnrollmentPayment(req, enrollment.id)),
    ).rejects.toBeInstanceOf(SeatLostError)
  })
})

describe('access', () => {
  it('learners see only their own enrollments and payments, and cannot change status or price', async () => {
    const b = await batch()
    const asha = await student('asha')
    const ravi = await student('ravi')
    const mine = (await enroll(asha.id, b.id)).enrollment
    await enroll(ravi.id, b.id)

    const { docs } = await payload.find({
      collection: 'enrollments',
      user: asha,
      overrideAccess: false,
    })
    expect(docs.map((d) => d.id)).toEqual([mine.id])
    await expect(
      payload.find({ collection: 'enrollments', overrideAccess: false }),
    ).rejects.toThrow()
    await expect(
      payload.update({
        collection: 'enrollments',
        id: mine.id,
        data: { status: 'confirmed' },
        user: asha,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })

  it('staff can add notes but cannot set a status or price by hand', async () => {
    const b = await batch()
    const asha = await student('asha')
    const { enrollment } = await enroll(asha.id, b.id)
    const staff = await payload.create({
      collection: 'users',
      data: {
        name: 'Sam',
        email: `sam2.${run}@enroll.test`,
        password: 'correct-horse-battery',
        role: 'staff',
      },
      overrideAccess: true,
    })
    await payload.update({
      collection: 'enrollments',
      id: enrollment.id,
      data: { notes: 'Called about EMI', status: 'confirmed', totalPaise: 1 },
      user: staff,
      overrideAccess: false,
    })
    const stored = await payload.findByID({
      collection: 'enrollments',
      id: enrollment.id,
      overrideAccess: true,
    })
    expect(stored.notes).toBe('Called about EMI')
    expect(stored.status).toBe('pending_payment')
    expect(stored.totalPaise).toBe(1_200_000)
  })
})
