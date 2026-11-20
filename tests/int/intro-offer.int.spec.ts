import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { createFormat } from '@/i18n/format'
import { previewQuote } from '@/modules/enrollment/service'
import { INTRO_OFFER_CODE } from '@/modules/payments/intro-offer'
import { toQuoteView } from '@/modules/payments/quote-view'
import { beginCheckout } from '@/modules/payments/service'
import type { Batch, Enrollment, User } from '@/payload-types'

import { makeBatch, makeCourse, makeUser, resetWorld } from '../helpers/fixtures'

/** M36 (D109): the introductory offer makes every course seat ₹0, priced on the server. */
let payload: Payload
let batch: Batch
let asha: User

const setOffer = (active: boolean) =>
  payload.updateGlobal({
    slug: 'site-settings',
    data: { introOffer: { active } },
    overrideAccess: true,
  })

beforeAll(async () => {
  payload = await getPayload({ config })
})

beforeEach(async () => {
  await resetWorld(payload)
  batch = await makeBatch(payload, await makeCourse(payload, 'Data Science'))
  asha = await makeUser(payload, 'student', 'asha')
})

afterEach(async () => {
  await setOffer(false)
})

describe('introductory offer', () => {
  it('prices a seat at ₹0 while on, keeping the batch fee on record, and the normal fee when off', async () => {
    const base = batch.feePaise!
    expect(base).toBeGreaterThan(0)
    expect(await previewQuote(payload, { userId: asha.id, batchId: batch.id })).toMatchObject({
      totalPaise: base,
      discountCode: null,
    })
    await setOffer(true)
    const quote = await previewQuote(payload, { userId: asha.id, batchId: batch.id })
    expect(quote).toEqual({
      basePaise: base,
      discountPaise: base,
      totalPaise: 0,
      discountCode: INTRO_OFFER_CODE,
    })
    const view = toQuoteView(quote, createFormat('en'))
    expect(view).toMatchObject({ free: true, offer: true, code: null })
  })

  it('confirms the seat at once, with no payment, and ignores a typed code', async () => {
    await setOffer(true)
    await beginCheckout(payload, {
      userId: asha.id,
      batchId: batch.id,
      consentText: 'I agree.',
      discountCode: 'NOT-A-CODE',
    })
    const { docs } = await payload.find({
      collection: 'enrollments',
      where: { student: { equals: asha.id } },
      overrideAccess: true,
    })
    const enrollment = docs[0] as Enrollment
    expect(enrollment).toMatchObject({
      status: 'confirmed',
      totalPaise: 0,
      discountCode: INTRO_OFFER_CODE,
    })
    const payments = await payload.count({
      collection: 'payments',
      where: { enrollment: { equals: enrollment.id } },
      overrideAccess: true,
    })
    expect(payments.totalDocs).toBe(0)
  })
})
