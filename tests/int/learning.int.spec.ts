import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { composeEmail } from '@/modules/notifications/compose'
import { sendClassReminders } from '@/modules/learning/notify'
import { getEnrollmentSpace, getMyLearning } from '@/modules/learning/queries'
import { joinWindow } from '@/modules/learning/rules'
import {
  cancelSession,
  postAnnouncement,
  rescheduleSession,
  teachingBatch,
  teachingBatches,
} from '@/modules/learning/teaching'
import { requestOfflinePayment } from '@/modules/payments/offline'
import type { Batch, ClassSession, Course, User } from '@/payload-types'

import {
  enrollConfirmed,
  isoDaysFromNow,
  makeBatch,
  makeCourse,
  makeInstructorFor,
  makeUser,
  queuedEmails,
  resetWorld,
} from '../helpers/fixtures'
import { clearCollections } from '../helpers/test-db'

/** M12 + M13 acceptance: the learner's classroom, the instructor's area, class emails. */
let payload: Payload
let course: Course
let batch: Batch
let otherBatch: Batch
let staff: User
let learner: User
let reference: string

const sessionsOf = async (batchId: number) =>
  (
    await payload.find({
      collection: 'class-sessions',
      where: { batch: { equals: batchId } },
      sort: 'startsAt',
      pagination: false,
      overrideAccess: true,
    })
  ).docs as ClassSession[]

/** Put a class at a given distance from now (bookkeeping write: no change emails). */
async function moveTo(session: ClassSession, msFromNow: number) {
  const start = new Date(Date.now() + msFromNow)
  return payload.update({
    collection: 'class-sessions',
    id: session.id,
    data: {
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + 90 * 60_000).toISOString(),
      reminder24hSentAt: null,
      reminder1hSentAt: null,
    },
    context: { fromSchedule: true },
    overrideAccess: true,
  })
}

beforeAll(async () => {
  payload = await getPayload({ config })
})

beforeEach(async () => {
  await resetWorld(payload)
  staff = await makeUser(payload, 'staff', 'desk')
  course = await makeCourse(payload)
  batch = await makeBatch(payload, course)
  otherBatch = await makeBatch(payload, course)
  learner = await makeUser(payload, 'student', 'asha')
  const enrollmentId = await enrollConfirmed(payload, batch, learner, staff)
  reference = (
    await payload.findByID({ collection: 'enrollments', id: enrollmentId, overrideAccess: true })
  ).reference!
  await clearCollections(payload, ['payload-jobs'])
})

describe('join window', () => {
  const s = (startOffsetMin: number, status = 'scheduled') => {
    const start = Date.now() + startOffsetMin * 60_000
    return {
      startsAt: new Date(start).toISOString(),
      endsAt: new Date(start + 90 * 60_000).toISOString(),
      status,
    }
  }
  it('opens 30 minutes before a class and closes 30 minutes after it ends', () => {
    expect(joinWindow(s(31))).toBe('not_yet')
    expect(joinWindow(s(29))).toBe('open')
    expect(joinWindow(s(-100))).toBe('open')
    expect(joinWindow(s(-125))).toBe('over')
    expect(joinWindow(s(10, 'cancelled'))).toBe('cancelled')
  })
})

describe('what a learner can see', () => {
  it('sessions, published announcements and materials of their own batch only — never meeting links', async () => {
    await payload.create({
      collection: 'announcements',
      data: { batch: batch.id, title: 'Live', body: 'b', status: 'published' },
      overrideAccess: true,
    })
    await payload.create({
      collection: 'announcements',
      data: { batch: batch.id, title: 'Draft', body: 'b', status: 'draft' },
      overrideAccess: true,
    })
    await payload.create({
      collection: 'announcements',
      data: { batch: otherBatch.id, title: 'Other batch', body: 'b', status: 'published' },
      overrideAccess: true,
    })
    for (const [title, batchId] of [
      ['Course-wide', null],
      ['Mine', batch.id],
      ['Theirs', otherBatch.id],
    ] as const)
      await payload.create({
        collection: 'materials',
        data: {
          course: course.id,
          batch: batchId,
          title,
          kind: 'link',
          url: 'https://example.test/x',
          status: 'published',
        },
        overrideAccess: true,
      })

    const read = <T extends 'class-sessions' | 'announcements' | 'materials'>(
      collection: T,
      user: User,
    ) => payload.find({ collection, user, overrideAccess: false, pagination: false })

    const sessions = await read('class-sessions', learner)
    expect(sessions.docs.length).toBeGreaterThan(0)
    expect(
      sessions.docs.every((s) => (typeof s.batch === 'object' ? s.batch.id : s.batch) === batch.id),
    ).toBe(true)
    expect(sessions.docs.every((s) => !('meetingLink' in s) || !s.meetingLink)).toBe(true)
    expect((await read('announcements', learner)).docs.map((a) => a.title)).toEqual(['Live'])
    expect((await read('materials', learner)).docs.map((m) => m.title).sort()).toEqual([
      'Course-wide',
      'Mine',
    ])

    // A learner who hasn't paid yet sees none of it.
    const pending = await makeUser(payload, 'student', 'pending')
    await requestOfflinePayment(payload, {
      userId: pending.id,
      batchId: otherBatch.id,
      consentText: 'x',
    })
    await expect(read('class-sessions', pending)).rejects.toThrow()
    await expect(read('materials', pending)).rejects.toThrow()
  })

  it('their dashboard and batch space; someone else’s reference finds nothing', async () => {
    const mine = await getMyLearning(payload, learner)
    expect(mine.active).toHaveLength(1)
    expect(mine.upcoming.length).toBeGreaterThan(0)
    expect(mine.payments.map((p) => p.status)).toEqual(['succeeded'])
    const space = await getEnrollmentSpace(payload, learner, reference)
    expect(space?.sessions.length).toBe(mine.active[0]!.totalClasses)
    const stranger = await makeUser(payload, 'student', 'stranger')
    expect(await getEnrollmentSpace(payload, stranger, reference)).toBeNull()
    expect((await getMyLearning(payload, stranger)).active).toHaveLength(0)
  })
})

describe('the instructor area', () => {
  it('instructors see and manage only the batches they teach', async () => {
    const teacher = await makeInstructorFor(payload, batch)
    const outsider = await makeUser(payload, 'instructor', 'outsider')
    expect((await teachingBatches(payload, teacher)).map((c) => c.batch.id)).toEqual([batch.id])
    expect(await teachingBatches(payload, outsider)).toEqual([])
    expect(await teachingBatch(payload, teacher, otherBatch.code)).toBeNull()

    const space = await teachingBatch(payload, teacher, batch.code)
    expect(space?.students).toEqual([
      expect.objectContaining({ id: learner.id, name: learner.name }),
    ])
    expect(space?.students[0]).not.toHaveProperty('email')
    const sessions = await payload.find({
      collection: 'class-sessions',
      user: teacher,
      overrideAccess: false,
    })
    expect(
      sessions.docs.every((s) => (typeof s.batch === 'object' ? s.batch.id : s.batch) === batch.id),
    ).toBe(true)

    await expect(
      postAnnouncement(payload, outsider.id, { batchId: batch.id, title: 'Hi', body: 'b' }),
    ).rejects.toMatchObject({ code: 'not_allowed' })
    await expect(
      postAnnouncement(payload, learner.id, { batchId: batch.id, title: 'Hi', body: 'b' }),
    ).rejects.toMatchObject({ code: 'not_allowed' })
  })

  it('an announcement is emailed to each learner who wants announcements', async () => {
    const teacher = await makeInstructorFor(payload, batch)
    const quiet = await makeUser(payload, 'student', 'quiet', {
      notifications: { classReminders: true, announcements: false, marketing: false },
    })
    await enrollConfirmed(payload, batch, quiet, staff)
    await clearCollections(payload, ['payload-jobs'])
    const announcement = await postAnnouncement(payload, teacher.id, {
      batchId: batch.id,
      title: 'Bring a laptop',
      body: 'We code live tomorrow.',
    })
    expect(await queuedEmails(payload)).toEqual([
      ['announcement.posted', announcement.id, learner.id],
    ])
    const email = await composeEmail(
      payload,
      'announcement.posted',
      announcement.id,
      undefined,
      undefined,
      learner.id,
    )
    expect(email).toMatchObject({ to: learner.email, subject: `${course.title}: Bring a laptop` })
  })

  it('moving a class re-arms reminders, emails learners and is audited; past classes can’t move', async () => {
    const teacher = await makeInstructorFor(payload, batch)
    const [first] = await sessionsOf(batch.id)
    const moved = await rescheduleSession(payload, teacher.id, {
      sessionId: first!.id,
      date: isoDaysFromNow(30),
      time: '18:30',
      reason: 'Instructor travelling',
    })
    expect(moved).toMatchObject({
      status: 'rescheduled',
      customized: true,
      previousStartsAt: first!.startsAt,
    })
    expect(new Date(moved.endsAt).getTime() - new Date(moved.startsAt).getTime()).toBe(90 * 60_000)
    expect(await queuedEmails(payload)).toEqual([['session.changed', first!.id, learner.id]])
    const email = await composeEmail(
      payload,
      'session.changed',
      first!.id,
      undefined,
      undefined,
      learner.id,
    )
    expect(email?.subject).toMatch(/^Class moved:/)
    expect(email?.text).toContain('Instructor travelling')
    const audit = await payload.find({
      collection: 'audit-logs',
      where: { action: { equals: 'session.moved' } },
      overrideAccess: true,
    })
    expect(audit.docs[0]?.actorLabel).toBe(teacher.email)

    await expect(
      rescheduleSession(payload, teacher.id, {
        sessionId: first!.id,
        date: '2020-01-01',
        time: '10:00',
      }),
    ).rejects.toMatchObject({ code: 'in_past' })
  })

  it('cancelling a class emails learners with the reason', async () => {
    const teacher = await makeInstructorFor(payload, batch)
    const [, second] = await sessionsOf(batch.id)
    await cancelSession(payload, teacher.id, { sessionId: second!.id, reason: 'Public holiday' })
    const email = await composeEmail(
      payload,
      'session.changed',
      second!.id,
      undefined,
      undefined,
      learner.id,
    )
    expect(email?.subject).toMatch(/^Class cancelled:/)
    expect(email?.text).toContain('Public holiday')
  })
})

describe('class reminders', () => {
  it('a day before and an hour before, once each, only to learners who want them', async () => {
    const off = await makeUser(payload, 'student', 'nope', {
      notifications: { classReminders: false, announcements: true, marketing: false },
    })
    await enrollConfirmed(payload, batch, off, staff)
    await clearCollections(payload, ['payload-jobs'])
    const [first, second] = await sessionsOf(batch.id)
    await moveTo(first!, 20 * 3600_000) // tomorrow
    await moveTo(second!, 40 * 60_000) // in 40 minutes

    await sendClassReminders(payload)
    expect((await queuedEmails(payload)).sort()).toEqual(
      [
        ['class.reminder1h', second!.id, learner.id],
        ['class.reminder24h', first!.id, learner.id],
      ].sort(),
    )
    await sendClassReminders(payload)
    expect(await queuedEmails(payload)).toHaveLength(2)

    // Twenty hours later the first class is an hour away: the one-hour reminder follows.
    await sendClassReminders(payload, new Date(Date.now() + 19.5 * 3600_000))
    expect(await queuedEmails(payload)).toHaveLength(3)

    const email = await composeEmail(
      payload,
      'class.reminder24h',
      first!.id,
      undefined,
      undefined,
      learner.id,
    )
    // "Tomorrow", or "Today" when 20 hours from now is still today in India.
    expect(email?.subject).toMatch(/^(Tomorrow|Today):/)
    expect(
      await composeEmail(payload, 'class.reminder24h', first!.id, undefined, undefined, off.id),
    ).toBeNull()
  })
})
