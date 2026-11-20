import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { FROM_SCHEDULE } from '@/modules/batches/sessions'
import { composeEmail } from '@/modules/notifications/compose'
import { addDays, todayIn, zonedTimeToUtc } from '@/lib/time'
import {
  batchPractice,
  correctCompletion,
  getPracticeUnit,
  learnerStreak,
  type PracticeInput,
  practiceForEnrollment,
  reviewPractice,
  savePractice,
} from '@/modules/learning/practice'
import type { Batch, ClassSession, ClassUnit, Course, Enrollment, User } from '@/payload-types'

import {
  enrollConfirmed,
  makeBatch,
  makeCourse,
  makeInstructorFor,
  makeUser,
  queuedEmails,
  resetWorld,
} from '../helpers/fixtures'
import { clearCollections } from '../helpers/test-db'

/** M16 + M17 acceptance: class units, practice, review, progress (SPEC 5.13) and study streaks (5.14). */
let payload: Payload
let course: Course
let batch: Batch
let otherBatch: Batch
let staff: User
let learner: User
let other: User
let enrollment: Enrollment
let reference: string

const HOUR = 3_600_000

/** Put the batch's first classes at the given hours from now (bookkeeping write, no emails). */
async function scheduleClasses(batchId: number, hoursFromNow: number[]) {
  const { docs } = await payload.find({
    collection: 'class-sessions',
    where: { batch: { equals: batchId } },
    sort: 'startsAt',
    pagination: false,
    overrideAccess: true,
  })
  const base = Date.now()
  for (const [i, hours] of hoursFromNow.entries()) {
    const start = new Date(base + hours * HOUR)
    await payload.update({
      collection: 'class-sessions',
      id: (docs[i] as ClassSession).id,
      data: {
        startsAt: start.toISOString(),
        endsAt: new Date(start.getTime() + 90 * 60_000).toISOString(),
      },
      context: { [FROM_SCHEDULE]: true },
      overrideAccess: true,
    })
  }
}

const makeUnit = async (classNumber: number, extra: Partial<ClassUnit> = {}) =>
  (await payload.create({
    collection: 'class-units',
    data: {
      course: course.id,
      classNumber,
      title: `Unit ${classNumber}`,
      answerFormat: 'text',
      questions: [{ prompt: 'First question' }, { prompt: 'Second question' }],
      required: true,
      completion: 'submission',
      status: 'published',
      ...extra,
    },
    overrideAccess: true,
  })) as ClassUnit

const answered = (unit: ClassUnit, text = 'my answer') =>
  Object.fromEntries((unit.questions ?? []).map((q) => [q.id!, text]))

const input = (unit: ClassUnit, answers = answered(unit)): PracticeInput => ({
  reference,
  unitId: unit.id,
  answers,
})

const submissionsOf = async (unitId: number) =>
  (
    await payload.find({
      collection: 'practice-submissions',
      where: { unit: { equals: unitId } },
      pagination: false,
      overrideAccess: true,
    })
  ).docs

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
  other = await makeUser(payload, 'student', 'bilal')
  const id = await enrollConfirmed(payload, batch, learner, staff)
  await enrollConfirmed(payload, otherBatch, other, staff)
  enrollment = (await payload.findByID({
    collection: 'enrollments',
    id,
    overrideAccess: true,
  })) as Enrollment
  reference = enrollment.reference!
  await clearCollections(payload, ['payload-jobs'])
})

describe('when a unit opens', () => {
  it("opens with the batch's matching class; before that its content is withheld and nothing can be saved", async () => {
    await scheduleClasses(batch.id, [-48, 24])
    const first = await makeUnit(1)
    const second = await makeUnit(2)

    const open = await getPracticeUnit(payload, learner, reference, first.id)
    expect(open?.view.state).toBe('not_started')
    expect(open?.view.unit.questions).toHaveLength(2)

    const closed = await getPracticeUnit(payload, learner, reference, second.id)
    expect(closed?.view.state).toBe('locked')
    expect(closed?.view.unit.questions).toEqual([])
    expect(closed?.view.unit.notes).toBeNull()
    await expect(
      savePractice(payload, learner.id, input(second), { submit: false }),
    ).rejects.toMatchObject({ code: 'not_open' })
  })

  it('is due when the next class starts, or after its own days', async () => {
    await scheduleClasses(batch.id, [-48, 24])
    await makeUnit(1)
    await makeUnit(1, { title: 'Extra', dueDays: 2, required: false })
    const { units } = await practiceForEnrollment(payload, enrollment)
    const main = units.find((u) => u.unit.title === 'Unit 1')
    const extra = units.find((u) => u.unit.title === 'Extra')
    expect(new Date(main!.dueAt).getTime() - new Date(main!.opensAt).getTime()).toBe(72 * HOUR)
    expect(new Date(extra!.dueAt).getTime() - new Date(extra!.opensAt).getTime()).toBe(48 * HOUR)
  })
})

describe('drafts and submissions', () => {
  it('keeps a draft; a failed submit stays a draft; repeated and simultaneous submits leave one submission', async () => {
    await scheduleClasses(batch.id, [-48, 24])
    const unit = await makeUnit(1)
    const [q1] = unit.questions!

    await savePractice(payload, learner.id, input(unit, { [q1!.id!]: 'half done' }), {
      submit: false,
    })
    const reloaded = await getPracticeUnit(payload, learner, reference, unit.id)
    expect(reloaded?.view.state).toBe('draft')
    expect(reloaded?.view.submission?.answers?.[0]?.answer).toBe('half done')

    await expect(
      savePractice(payload, learner.id, input(unit, { [q1!.id!]: 'only one' }), { submit: true }),
    ).rejects.toMatchObject({ code: 'incomplete' })
    expect((await submissionsOf(unit.id))[0]?.status).toBe('draft')

    const results = await Promise.all(
      [1, 2, 3].map(() => savePractice(payload, learner.id, input(unit), { submit: true })),
    )
    const rows = await submissionsOf(unit.id)
    expect(rows).toHaveLength(1)
    expect(rows[0]?.status).toBe('submitted')
    expect(results.filter((r) => !r.alreadySubmitted)).toHaveLength(1)

    await expect(
      savePractice(payload, learner.id, input(unit), { submit: false }),
    ).rejects.toMatchObject({ code: 'locked' })
  })

  it('accepts late work and marks it late', async () => {
    await scheduleClasses(batch.id, [-72, -24])
    const unit = await makeUnit(1)
    const { submission } = await savePractice(payload, learner.id, input(unit), { submit: true })
    expect(submission.late).toBe(true)
  })
})

describe('course progress', () => {
  it('counts required units only; an acceptance unit counts once accepted', async () => {
    await scheduleClasses(batch.id, [-72, -48, -24])
    const plain = await makeUnit(1)
    const graded = await makeUnit(2, { completion: 'acceptance' })
    const optional = await makeUnit(3, { required: false })
    for (const unit of [plain, graded, optional])
      await savePractice(payload, learner.id, input(unit), { submit: true })

    expect((await practiceForEnrollment(payload, enrollment)).progress).toEqual({
      done: 1,
      total: 2,
      percent: 50,
    })
    const instructor = await makeInstructorFor(payload, batch)
    const [gradedRow] = await submissionsOf(graded.id)
    await reviewPractice(payload, instructor.id, {
      submissionId: gradedRow!.id,
      decision: 'accept',
      feedback: '',
    })
    expect((await practiceForEnrollment(payload, enrollment)).progress?.percent).toBe(100)
  })
})

describe('review', () => {
  it("only the batch's instructors and staff review; changes requested are emailed and the learner can resubmit", async () => {
    await scheduleClasses(batch.id, [-48, 24])
    const unit = await makeUnit(1)
    const { submission } = await savePractice(payload, learner.id, input(unit), { submit: true })
    const instructor = await makeInstructorFor(payload, batch)
    const outsider = await makeInstructorFor(payload, otherBatch)

    await expect(
      reviewPractice(payload, outsider.id, {
        submissionId: submission.id,
        decision: 'accept',
        feedback: '',
      }),
    ).rejects.toMatchObject({ code: 'not_allowed' })
    await expect(
      reviewPractice(payload, instructor.id, {
        submissionId: submission.id,
        decision: 'request_changes',
        feedback: '  ',
      }),
    ).rejects.toMatchObject({ code: 'invalid_input' })

    const { submission: reviewed } = await reviewPractice(payload, instructor.id, {
      submissionId: submission.id,
      decision: 'request_changes',
      feedback: 'Add a comment explaining the second answer.',
    })
    expect(reviewed.status).toBe('changes_requested')
    expect(await queuedEmails(payload)).toContainEqual(['practice.reviewed', submission.id, null])
    const email = await composeEmail(payload, 'practice.reviewed', submission.id)
    expect(email?.to).toBe(learner.email)
    expect(email?.text).toContain(`/dashboard/${reference}/practice/${unit.id}`)
    expect(email?.text).toContain('Add a comment explaining the second answer.')

    await savePractice(payload, learner.id, input(unit, answered(unit, 'better')), {
      submit: false,
    })
    const again = await savePractice(payload, learner.id, input(unit, answered(unit, 'better')), {
      submit: true,
    })
    expect(again.submission.status).toBe('submitted')

    const overview = await batchPractice(payload, instructor, batch)
    expect(overview?.waiting.map((w) => w.submission.id)).toEqual([submission.id])
    expect(await batchPractice(payload, outsider, batch)).toBeNull()
  })
})

describe('privacy', () => {
  it("learners can't read others' work or write submissions through the API", async () => {
    await scheduleClasses(batch.id, [-48, 24])
    const unit = await makeUnit(1)
    await savePractice(payload, learner.id, input(unit), { submit: true })

    const asOther = await payload.find({
      collection: 'practice-submissions',
      user: other,
      overrideAccess: false,
    })
    expect(asOther.docs).toHaveLength(0)
    const asOwner = await payload.find({
      collection: 'practice-submissions',
      user: learner,
      overrideAccess: false,
    })
    expect(asOwner.docs).toHaveLength(1)
    await expect(
      payload.create({
        collection: 'practice-submissions',
        data: {
          unit: unit.id,
          learner: other.id,
          batch: batch.id,
          course: course.id,
          status: 'accepted',
        },
        user: other,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
    expect(await getPracticeUnit(payload, other, reference, unit.id)).toBeNull()
    await expect(
      savePractice(payload, other.id, input(unit), { submit: true }),
    ).rejects.toMatchObject({ code: 'not_found' })
  })
})

describe('completion corrections', () => {
  it('staff correct a record with a reason (audited); instructors cannot', async () => {
    await scheduleClasses(batch.id, [-48, 24])
    const unit = await makeUnit(1)
    const instructor = await makeInstructorFor(payload, batch)
    const correction = {
      batchId: batch.id,
      unitId: unit.id,
      learnerId: learner.id,
      complete: true,
      note: 'Done on paper in class',
    }
    await expect(correctCompletion(payload, instructor.id, correction)).rejects.toMatchObject({
      code: 'not_allowed',
    })
    await expect(
      correctCompletion(payload, staff.id, { ...correction, note: 'ok' }),
    ).rejects.toMatchObject({ code: 'invalid_input' })

    const corrected = await correctCompletion(payload, staff.id, correction)
    expect(corrected.completionOverride).toBe('complete')
    expect((await practiceForEnrollment(payload, enrollment)).progress?.percent).toBe(100)
    const { docs: logs } = await payload.find({
      collection: 'audit-logs',
      where: { action: { equals: 'practice.completion_corrected' } },
      overrideAccess: true,
    })
    expect(logs).toHaveLength(1)
  })
})

describe('study streaks', () => {
  const daysOf = async (learnerId: number) =>
    (
      await payload.find({
        collection: 'study-days',
        where: { learner: { equals: learnerId } },
        sort: 'date',
        pagination: false,
        overrideAccess: true,
      })
    ).docs.map((d) => d.date)

  it('two submissions on one date earn one day; a review asking for changes keeps it', async () => {
    await scheduleClasses(batch.id, [-72, -48, 24])
    const first = await makeUnit(1)
    const second = await makeUnit(2)
    const now = new Date()
    const a = await savePractice(payload, learner.id, input(first), { submit: true, now })
    const b = await savePractice(payload, learner.id, input(second), { submit: true, now })
    expect([a.newStudyDay, b.newStudyDay]).toEqual([true, false])
    expect(await daysOf(learner.id)).toHaveLength(1)

    const instructor = await makeInstructorFor(payload, batch)
    await reviewPractice(payload, instructor.id, {
      submissionId: a.submission.id,
      decision: 'request_changes',
      feedback: 'More detail, please.',
    })
    expect(await daysOf(learner.id)).toHaveLength(1)
    expect((await learnerStreak(payload, learner, now)).current).toBe(1)
  })

  it("follows the learner's own calendar across midnight; a later timezone change rewrites no days", async () => {
    await scheduleClasses(batch.id, [-96, -72, -48])
    const units = [await makeUnit(1), await makeUnit(2), await makeUnit(3)]
    const zone = 'America/New_York'
    await payload.update({
      collection: 'users',
      id: learner.id,
      data: { timezone: zone },
      overrideAccess: true,
    })
    const day = todayIn(zone, new Date(Date.now() + 2 * 86_400_000))
    const lateEvening = zonedTimeToUtc(day, '23:30', zone)
    const afterMidnight = zonedTimeToUtc(addDays(day, 1), '00:30', zone)

    await savePractice(payload, learner.id, input(units[0]!), { submit: true, now: lateEvening })
    await savePractice(payload, learner.id, input(units[1]!), { submit: true, now: afterMidnight })
    expect(await daysOf(learner.id)).toEqual([day, addDays(day, 1)])
    const moved = { ...learner, timezone: zone }
    expect(await learnerStreak(payload, moved, afterMidnight)).toMatchObject({
      current: 2,
      today: true,
    })

    // Moving to India changes how today's date is read, never the days already earned.
    await payload.update({
      collection: 'users',
      id: learner.id,
      data: { timezone: 'Asia/Kolkata' },
      overrideAccess: true,
    })
    expect(await daysOf(learner.id)).toEqual([day, addDays(day, 1)])
  })

  it('a full day without practice resets the current streak; the longest is kept', async () => {
    const start = '2026-03-02'
    for (const offset of [0, 1, 2, 4])
      await payload.create({
        collection: 'study-days',
        data: {
          learner: learner.id,
          date: addDays(start, offset),
          timezone: 'Asia/Kolkata',
          firstActivityAt: new Date().toISOString(),
        },
        overrideAccess: true,
      })
    const at = (offset: number) => zonedTimeToUtc(addDays(start, offset), '12:00', 'Asia/Kolkata')
    const india = { ...learner, timezone: 'Asia/Kolkata' }
    expect(await learnerStreak(payload, india, at(4))).toEqual({
      current: 1,
      longest: 3,
      today: true,
    })
    // The next day is still open: the streak holds until it ends without practice.
    expect(await learnerStreak(payload, india, at(5))).toEqual({
      current: 1,
      longest: 3,
      today: false,
    })
    expect(await learnerStreak(payload, india, at(6))).toEqual({
      current: 0,
      longest: 3,
      today: false,
    })
  })

  it("shows each learner's streak in the teaching area", async () => {
    await scheduleClasses(batch.id, [-48, 24])
    const unit = await makeUnit(1)
    await savePractice(payload, learner.id, input(unit), { submit: true })
    const overview = await batchPractice(payload, staff, batch)
    expect(overview?.learners.find((l) => l.id === learner.id)?.streak).toMatchObject({
      current: 1,
      longest: 1,
    })
  })
})
