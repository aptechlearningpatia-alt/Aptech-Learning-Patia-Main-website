import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { addDays } from '@/lib/time'
import { instituteToday, learningPausedForPayment } from '@/modules/enrollment/rules'
import { chooseFeePlan, courseFeeFor, FeeError, setCourseFee } from '@/modules/payments/fee-later'
import {
  InstalmentPayError,
  instalmentPlansFor,
  payInstalment,
} from '@/modules/payments/instalments'
import { recordOfflineInstalment } from '@/modules/payments/offline'
import type { PaymentProvider } from '@/modules/payments/provider'
import { beginCheckout } from '@/modules/payments/service'
import type { Batch, Enrollment, User } from '@/payload-types'

import { makeBatch, makeCourse, makeUser, queuedEmails, resetWorld } from '../helpers/fixtures'

/**
 * D115: under the introductory offer a seat is taken free; staff set the fee
 * after the consultation; the learner picks full or instalments; every
 * payment is recorded at the office; recordings and notes pause after the
 * first class day until the first payment.
 */
let payload: Payload
let batch: Batch
let asha: User
let ravi: User
let staff: User

const setOffer = (active: boolean) =>
  payload.updateGlobal({
    slug: 'site-settings',
    data: { introOffer: { active } },
    overrideAccess: true,
  })

const freeSeat = async (): Promise<Enrollment> => {
  await beginCheckout(payload, { userId: asha.id, batchId: batch.id, consentText: 'I agree.' })
  const { docs } = await payload.find({
    collection: 'enrollments',
    where: { student: { equals: asha.id } },
    overrideAccess: true,
  })
  return docs[0] as Enrollment
}

const reload = (id: number) =>
  payload.findByID({ collection: 'enrollments', id, overrideAccess: true }) as Promise<Enrollment>

const refusal = (work: Promise<unknown>) =>
  work.then(
    () => null,
    (error: unknown) => (error instanceof FeeError ? error.code : error),
  )

beforeAll(async () => {
  payload = await getPayload({ config })
})

beforeEach(async () => {
  await resetWorld(payload)
  batch = await makeBatch(payload, await makeCourse(payload, 'Data Science'))
  asha = await makeUser(payload, 'student', 'asha')
  ravi = await makeUser(payload, 'student', 'ravi')
  staff = await makeUser(payload, 'staff', 'desk')
  await setOffer(true)
})

afterEach(async () => {
  await setOffer(false)
})

describe('fee set after a consultation', () => {
  it('starts as "fee not set" with the first class day free', async () => {
    const enrollment = await freeSeat()
    expect(enrollment).toMatchObject({
      status: 'confirmed',
      feeStatus: 'awaiting_fee',
      feeGraceUntil: batch.startDate,
    })
    // Only the services write these fields: a learner can't set their own fee.
    await expect(
      payload.update({
        collection: 'enrollments',
        id: enrollment.id,
        data: { agreedFeePaise: 100, feeStatus: 'paying' },
        user: asha,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
    expect(await reload(enrollment.id)).toMatchObject({ feeStatus: 'awaiting_fee' })
    expect(
      await refusal(
        chooseFeePlan(payload, { userId: asha.id }, { enrollmentId: enrollment.id, plan: 'full' }),
      ),
    ).toBe('wrong_state')
  })

  it('pauses recordings and notes after the first class day until the first payment', () => {
    const grace = '2026-12-07'
    const unpaid = { feeStatus: 'awaiting_plan', feeGraceUntil: grace }
    expect(learningPausedForPayment(unpaid, grace)).toBe(false)
    expect(learningPausedForPayment(unpaid, addDays(grace, 1))).toBe(true)
    expect(learningPausedForPayment({ ...unpaid, feeStatus: 'paying' }, addDays(grace, 1))).toBe(
      false,
    )
    // Once paying, an overdue instalment pauses them like any instalment plan (D91).
    expect(
      learningPausedForPayment(
        { feeStatus: 'paying', paymentPlan: 'full', balanceStatus: 'overdue' },
        grace,
      ),
    ).toBe(true)
  })

  it('staff set the fee, the learner picks instalments, staff record the first payment at the office', async () => {
    const enrollment = await freeSeat()
    // Only staff can set a fee; the amount is checked.
    await expect(
      setCourseFee(payload, asha.id, { enrollmentId: enrollment.id, feePaise: 3_000_000 }),
    ).rejects.toThrow()
    expect(
      await refusal(setCourseFee(payload, staff.id, { enrollmentId: enrollment.id, feePaise: 0 })),
    ).toBe('amount')

    await setCourseFee(payload, staff.id, { enrollmentId: enrollment.id, feePaise: 3_000_000 })
    expect(await reload(enrollment.id)).toMatchObject({
      feeStatus: 'awaiting_plan',
      agreedFeePaise: 3_000_000,
    })
    expect((await queuedEmails(payload)).map(([kind]) => kind)).toContain('enrollment.feeSet')

    // The learner sees the fee and both plans; another learner sees nothing and can't choose.
    const view = await courseFeeFor(payload, asha, enrollment.id)
    expect(view).toMatchObject({ status: 'awaiting_plan', feePaise: 3_000_000 })
    expect(view!.plans.map((p) => p.plan)).toEqual(['full', 'instalments'])
    expect(await courseFeeFor(payload, ravi, enrollment.id)).toBeNull()
    expect(
      await refusal(
        chooseFeePlan(payload, { userId: ravi.id }, { enrollmentId: enrollment.id, plan: 'full' }),
      ),
    ).toBe('not_found')

    await chooseFeePlan(
      payload,
      { userId: asha.id },
      { enrollmentId: enrollment.id, plan: 'instalments' },
    )
    expect(await reload(enrollment.id)).toMatchObject({
      feeStatus: 'awaiting_first',
      paymentPlan: 'instalments',
    })
    const { docs: parts } = await payload.find({
      collection: 'instalments',
      where: { enrollment: { equals: enrollment.id } },
      sort: 'number',
      overrideAccess: true,
    })
    expect(parts.length).toBeGreaterThan(1)
    expect(parts.reduce((sum, p) => sum + p.amountPaise, 0)).toBe(3_000_000)
    expect(parts[0]!.dueOn).toBe(instituteToday())
    // The fee can't change once a plan is chosen.
    expect(
      await refusal(
        setCourseFee(payload, staff.id, { enrollmentId: enrollment.id, feePaise: 100_000 }),
      ),
    ).toBe('wrong_state')

    // Office only: no online payment, and the learner's plan says so.
    const plan = (await instalmentPlansFor(payload, asha, [enrollment.id])).get(enrollment.id)
    expect(plan).toMatchObject({ office: true, canPay: false, totalPaise: 3_000_000 })
    await expect(
      payInstalment(payload, {} as PaymentProvider, {
        reference: enrollment.reference!,
        number: 1,
        userId: asha.id,
      }),
    ).rejects.toBeInstanceOf(InstalmentPayError)

    // Staff record instalment 1 at the office: the learner is now paying.
    const { payment } = await recordOfflineInstalment(payload, staff.id, {
      instalmentId: parts[0]!.id,
      method: 'cash',
      reference: 'CASH-1',
      paidOn: instituteToday(),
    })
    expect(payment).toMatchObject({ amountPaise: parts[0]!.amountPaise, status: 'succeeded' })
    const paying = await reload(enrollment.id)
    expect(paying).toMatchObject({ feeStatus: 'paying', balanceStatus: 'on_track' })
    expect(learningPausedForPayment(paying, addDays(batch.startDate, 3))).toBe(false)
  })

  it('a learner can pick "pay in full": one part, the whole fee, due today', async () => {
    const enrollment = await freeSeat()
    await setCourseFee(payload, staff.id, { enrollmentId: enrollment.id, feePaise: 500_000 })
    await chooseFeePlan(
      payload,
      { staffId: staff.id },
      { enrollmentId: enrollment.id, plan: 'full' },
    )
    const { docs: parts } = await payload.find({
      collection: 'instalments',
      where: { enrollment: { equals: enrollment.id } },
      overrideAccess: true,
    })
    expect(parts).toHaveLength(1)
    expect(parts[0]).toMatchObject({ amountPaise: 500_000, dueOn: instituteToday() })
    expect(await reload(enrollment.id)).toMatchObject({
      paymentPlan: 'full',
      feeStatus: 'awaiting_first',
    })
  })
})
