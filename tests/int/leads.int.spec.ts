import config from '@payload-config'
import { getPayload, type Payload, type Where } from 'payload'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { composeEmail } from '@/modules/notifications/compose'
import { bookDemo, DemoSlotUnavailableError, type NewDemoBooking } from '@/modules/crm/demo'
import { inquirySchema, inquiryTypeIssues } from '@/modules/crm/form-schemas'
import { createInquiry, type NewInquiry } from '@/modules/crm/inquiries'
import { isRateLimited } from '@/modules/crm/rate-limit'
import type { DemoSlot, User } from '@/payload-types'

import { clearCollections } from '../helpers/test-db'
import { mailpitMessages } from '../helpers/mailpit'

/** M5 acceptance: lead capture, demo capacity, email pipeline and pipeline audit. */
let payload: Payload
let staff: User
const run = Date.now()
const email = (who: string) => `${who}.${run}@leads.test`
const STAFF_INBOX = `staff.${run}@leads.test`

async function makeSlot(overrides: Partial<DemoSlot> = {}): Promise<DemoSlot> {
  return payload.create({
    collection: 'demo-slots',
    data: {
      title: 'Python demo',
      startsAt: new Date(Date.now() + 3 * 24 * 3600_000).toISOString(),
      durationMinutes: 45,
      timezone: 'Asia/Kolkata',
      capacity: 3,
      seatsBooked: 0,
      status: 'scheduled',
      meetingLink: 'https://meet.example.com/demo',
      ...overrides,
    },
    overrideAccess: true,
  })
}

const booking = (slotId: number, who: string): NewDemoBooking => ({
  slotId,
  name: who,
  email: email(who),
  timezone: 'America/New_York',
  consentText: 'I agree to be contacted about this request.',
  ipHash: `ip-${who}`,
})

const inquiry = (who: string, overrides: Partial<NewInquiry> = {}): NewInquiry => ({
  type: 'question',
  name: who,
  email: email(who),
  message: 'When does the next batch start?',
  consentText: 'I agree to be contacted about this request.',
  ipHash: `ip-${who}`,
  ...overrides,
})

/** A request from the home page's career-call form (a callback with the caller's answers). */
const call = (who: string, overrides: Partial<NewInquiry> = {}) =>
  inquiry(who, {
    type: 'callback',
    phone: '+91 98765 43210',
    message: undefined,
    sourcePage: '/',
    currentStatus: 'working_it',
    preferredTime: 'evening',
    timezone: 'America/New_York',
    ...overrides,
  })

const seats = async (id: number) =>
  (await payload.findByID({ collection: 'demo-slots', id, overrideAccess: true })).seatsBooked

beforeAll(async () => {
  payload = await getPayload({ config })
  await payload.updateGlobal({
    slug: 'site-settings',
    data: {
      instituteName: 'LearnHub',
      staffNotificationEmail: STAFF_INBOX,
      contactEmail: 'hello@learnhub.local',
    },
    overrideAccess: true,
  })
})

beforeEach(async () => {
  await clearCollections(payload, [
    'demo-bookings',
    'demo-slots',
    'inquiries',
    'payload-jobs',
    'users',
    'audit-logs',
  ])
  staff = await payload.create({
    collection: 'users',
    data: {
      name: 'Sam',
      email: `sam.${run}@leads.test`,
      password: 'Test-password-123!',
      role: 'staff',
    },
    overrideAccess: true,
  })
})

describe('demo booking capacity', () => {
  it('never books more seats than the slot has, even with simultaneous requests', async () => {
    const slot = await makeSlot({ capacity: 3 })
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, (_, i) => bookDemo(payload, booking(slot.id, `rush${i}`))),
    )
    const booked = results.filter((r) => r.status === 'fulfilled')
    const refused = results.filter((r) => r.status === 'rejected')
    expect(booked).toHaveLength(3)
    expect(
      refused.every((r) => (r as PromiseRejectedResult).reason instanceof DemoSlotUnavailableError),
    ).toBe(true)
    expect(await seats(slot.id)).toBe(3)
    expect(
      (await payload.count({ collection: 'demo-bookings', overrideAccess: true })).totalDocs,
    ).toBe(3)
  })

  it('refuses cancelled and past slots', async () => {
    const cancelled = await makeSlot({ status: 'cancelled' })
    const past = await makeSlot({ startsAt: new Date(Date.now() - 3600_000).toISOString() })
    await expect(bookDemo(payload, booking(cancelled.id, 'a'))).rejects.toBeInstanceOf(
      DemoSlotUnavailableError,
    )
    await expect(bookDemo(payload, booking(past.id, 'b'))).rejects.toBeInstanceOf(
      DemoSlotUnavailableError,
    )
  })

  it('a failed booking leaves no half-claimed seat behind', async () => {
    const slot = await makeSlot({ capacity: 3 })
    await expect(
      bookDemo(payload, { ...booking(slot.id, 'bad'), email: 'not-an-email' }),
    ).rejects.toThrow()
    expect(await seats(slot.id)).toBe(0)
  })

  it('cancelling a booking frees its seat', async () => {
    const slot = await makeSlot({ capacity: 1 })
    const { booking: b } = await bookDemo(payload, booking(slot.id, 'first'))
    await expect(bookDemo(payload, booking(slot.id, 'second'))).rejects.toBeInstanceOf(
      DemoSlotUnavailableError,
    )

    await payload.update({
      collection: 'demo-bookings',
      id: b.id,
      data: { status: 'cancelled' },
      user: staff,
      overrideAccess: false,
    })
    expect(await seats(slot.id)).toBe(0)
    await expect(bookDemo(payload, booking(slot.id, 'second'))).resolves.toBeTruthy()
  })

  it('staff editing a slot cannot overwrite the booked-seat count', async () => {
    const slot = await makeSlot({ capacity: 5 })
    await bookDemo(payload, booking(slot.id, 'one'))
    await payload.update({
      collection: 'demo-slots',
      id: slot.id,
      data: { capacity: 6, seatsBooked: 0 },
      user: staff,
      overrideAccess: false,
    })
    expect(await seats(slot.id)).toBe(1)
  })
})

describe('access control', () => {
  it('visitors cannot create inquiries or bookings through the API', async () => {
    await expect(
      payload.create({
        collection: 'inquiries',
        data: {
          name: 'x',
          email: 'x@x.in',
          type: 'question',
          stage: 'new',
          consentAt: new Date().toISOString(),
          consentText: 'x',
        },
        overrideAccess: false,
      }),
    ).rejects.toThrow()
    await expect(payload.find({ collection: 'inquiries', overrideAccess: false })).rejects.toThrow()
    await expect(
      payload.find({ collection: 'demo-bookings', overrideAccess: false }),
    ).rejects.toThrow()
  })

  it('visitors see only future scheduled slots, without the class link', async () => {
    await makeSlot({ title: 'Upcoming' })
    await makeSlot({ title: 'Cancelled', status: 'cancelled' })
    await makeSlot({ title: 'Past', startsAt: new Date(Date.now() - 3600_000).toISOString() })
    const { docs } = await payload.find({ collection: 'demo-slots', overrideAccess: false })
    expect(docs.map((d) => d.title)).toEqual(['Upcoming'])
    expect(docs[0]!.meetingLink).toBeUndefined()
  })
})

describe('email pipeline', () => {
  it('an inquiry emails the visitor and alerts staff', async () => {
    const { inquiry: saved, jobIds } = await createInquiry(payload, inquiry('asha'))
    expect(jobIds).toHaveLength(2)
    expect(saved.stage).toBe('new')
    expect(saved.consentText).toBeTruthy()

    await payload.jobs.run({ limit: 10 })
    const visitor = await mailpitMessages(email('asha'))
    const team = await mailpitMessages(STAFF_INBOX)
    expect(visitor.map((m) => m.Subject)).toEqual(['We got your message about our courses'])
    expect(team.map((m) => m.Subject)).toEqual(['New question: asha'])
  })

  it('a demo booking sends a confirmation with a calendar invite, alerts staff and schedules a reminder', async () => {
    const slot = await makeSlot({
      startsAt: new Date(Date.now() + 3 * 24 * 3600_000).toISOString(),
    })
    const { booking: b } = await bookDemo(payload, booking(slot.id, 'ravi'))

    const reminder = await payload.find({
      collection: 'payload-jobs',
      where: { 'input.kind': { equals: 'demo.reminder' } },
      overrideAccess: true,
    })
    expect(reminder.docs).toHaveLength(1)
    const waitUntil = new Date(reminder.docs[0]!.waitUntil!)
    expect(Math.round((new Date(slot.startsAt).getTime() - waitUntil.getTime()) / 3600_000)).toBe(
      24,
    )

    await payload.jobs.run({ limit: 10 })
    const [confirmation] = await mailpitMessages(email('ravi'), { withAttachments: true })
    expect(confirmation?.Subject).toMatch(/^Booked: Python demo/)
    expect(confirmation?.Attachments?.map((a) => a.FileName)).toEqual(['demo.ics'])
    expect((await mailpitMessages(STAFF_INBOX)).map((m) => m.Subject)).toContain(
      'New demo booking: Python demo',
    )

    // The confirmation shows the visitor's own time (New York) as well as IST.
    const email1 = await composeEmail(payload, 'demo.booked', b.id)
    expect(email1?.text).toMatch(/IST/)
    expect(email1?.text).toMatch(/EST|EDT/)
  })

  it('reminders are skipped for cancelled bookings', async () => {
    const slot = await makeSlot()
    const { booking: b } = await bookDemo(payload, booking(slot.id, 'gone'))
    await payload.update({
      collection: 'demo-bookings',
      id: b.id,
      data: { status: 'cancelled' },
      overrideAccess: true,
    })
    expect(await composeEmail(payload, 'demo.reminder', b.id)).toBeNull()
  })
})

describe('career call (M21)', () => {
  it("saves the caller's situation and preferred time; both emails show them, and staff are alerted", async () => {
    const { inquiry: saved } = await createInquiry(payload, call('kiran'))
    expect(saved).toMatchObject({
      type: 'callback',
      currentStatus: 'working_it',
      preferredTime: 'evening',
    })

    const alert = await composeEmail(payload, 'inquiry.staffAlert', saved.id)
    expect(alert?.subject).toBe('New callback request: kiran')
    for (const text of [
      'Current status',
      'Working in IT',
      'Preferred time',
      'Evening',
      'Their timezone',
      'America/New_York',
    ])
      expect(alert?.text).toContain(text)

    const confirmation = await composeEmail(payload, 'inquiry.received', saved.id)
    expect(confirmation?.to).toBe(email('kiran'))
    expect(confirmation?.text).toContain(
      'An advisor will call you on +91 98765 43210, usually within one working day',
    )
    expect(confirmation?.text).toContain('Evening')

    await payload.jobs.run({ limit: 10 })
    expect((await mailpitMessages(STAFF_INBOX)).map((m) => m.Subject)).toContain(
      'New callback request: kiran',
    )
    expect(await mailpitMessages(email('kiran'))).toHaveLength(1)
  })

  it('a callback from the contact page (without these answers) keeps its usual emails', async () => {
    const { inquiry: saved } = await createInquiry(
      payload,
      inquiry('lata', { type: 'callback', phone: '+91 98765 43210', message: 'After 6 pm' }),
    )
    const alert = await composeEmail(payload, 'inquiry.staffAlert', saved.id)
    for (const text of ['Current status', 'Preferred time', 'Their timezone'])
      expect(alert?.text).not.toContain(text)
    const confirmation = await composeEmail(payload, 'inquiry.received', saved.id)
    expect(confirmation?.text).toContain(
      "We'll call you back on +91 98765 43210 within one working day.",
    )
  })

  it('staff can filter inquiries by situation and preferred time', async () => {
    await createInquiry(
      payload,
      call('early', { currentStatus: 'student', preferredTime: 'morning' }),
    )
    await createInquiry(payload, call('late', { currentStatus: 'graduate' }))
    const names = async (where: Where) =>
      (
        await payload.find({ collection: 'inquiries', where, user: staff, overrideAccess: false })
      ).docs.map((d) => d.name)
    expect(await names({ preferredTime: { equals: 'evening' } })).toEqual(['late'])
    expect(await names({ currentStatus: { equals: 'student' } })).toEqual(['early'])
    // Visitors and learners can't read inquiries at all: access-matrix.int.spec.ts.
  })

  it('the form schema accepts the career-call answers and names mistakes with catalog keys', () => {
    const base = {
      type: 'callback',
      name: 'Kiran',
      email: 'kiran@example.com',
      phone: '+91 98765 43210',
      consent: 'on',
    }
    const answered = inquirySchema.safeParse({
      ...base,
      currentStatus: 'graduate',
      preferredTime: 'morning',
      course: '',
    })
    expect(answered.success).toBe(true)
    expect(answered.data).toMatchObject({ currentStatus: 'graduate', preferredTime: 'morning' })
    expect(answered.data?.course).toBeUndefined() // "Not sure yet"

    const blank = inquirySchema.safeParse({ ...base, currentStatus: '', preferredTime: '' })
    expect(blank.success).toBe(true)
    expect(blank.data?.currentStatus).toBeUndefined()
    expect(blank.data?.preferredTime).toBeUndefined()

    const tampered = inquirySchema.safeParse({
      ...base,
      currentStatus: 'ceo',
      preferredTime: 'midnight',
    })
    expect(tampered.success).toBe(false)
    expect(tampered.error?.issues.map((i) => [i.path[0], i.message])).toEqual([
      ['currentStatus', 'choose'],
      ['preferredTime', 'choose'],
    ])

    expect(inquiryTypeIssues({ ...base, phone: '' })).toEqual([
      { field: 'phone', key: 'phoneRequired' },
    ])
  })
})

describe('pipeline', () => {
  it('stage changes are audit-logged and new notes are stamped with author and time', async () => {
    const { inquiry: saved } = await createInquiry(payload, inquiry('neha'))
    const updated = await payload.update({
      collection: 'inquiries',
      id: saved.id,
      data: { stage: 'contacted', notes: [{ note: 'Called, will decide by Friday.' }] },
      user: staff,
      overrideAccess: false,
    })
    expect(updated.notes?.[0]?.at).toBeTruthy()
    const author = updated.notes?.[0]?.author
    expect(typeof author === 'object' ? author?.id : author).toBe(staff.id)

    const { docs } = await payload.find({
      collection: 'audit-logs',
      where: {
        action: { equals: 'inquiry.stage_changed' },
        entityId: { equals: String(saved.id) },
      },
      overrideAccess: true,
    })
    expect(docs[0]?.before).toEqual({ stage: 'new' })
    expect(docs[0]?.after).toEqual({ stage: 'contacted' })
    expect(docs[0]?.actorLabel).toBe(staff.email)
  })
})

describe('rate limiting', () => {
  it('blocks a sixth submission from the same network within ten minutes', async () => {
    for (let i = 0; i < 5; i++) {
      expect(await isRateLimited(payload, 'inquiries', 'ip-busy')).toBe(false)
      await createInquiry(payload, inquiry(`busy${i}`, { ipHash: 'ip-busy' }))
    }
    expect(await isRateLimited(payload, 'inquiries', 'ip-busy')).toBe(true)
    expect(await isRateLimited(payload, 'inquiries', 'ip-other')).toBe(false)
  })
})
