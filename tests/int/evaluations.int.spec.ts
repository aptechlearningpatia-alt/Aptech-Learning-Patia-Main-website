import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { GRACE_SECONDS, MIN_FOR_RANK } from '@/modules/evaluations/rules'
import {
  type AnswerInput,
  closeExpiredAttempts,
  decideAttempt,
  getAttemptView,
  markAttempt,
  saveAnswers,
  startAttempt,
  type Viewer,
} from '@/modules/evaluations/service'
import { composeEmail } from '@/modules/notifications/compose'
import type { CareerTest, CareerTestAttempt, Course, User } from '@/payload-types'

import { makeCourse, makeUser, queuedEmails, resetWorld } from '../helpers/fixtures'
import { clearCollections } from '../helpers/test-db'

/** M35 acceptance: career evaluation (D105–D107). */
let payload: Payload
let course: Course
let staff: User
let instructor: User
let asha: User
let bilal: User
let counter = 0

const IP = 'ip-hash-a'
const MINUTE = 60_000

/** A published test: two multiple-choice questions (1 mark each) and, optionally, one written (5 marks). */
const makeTest = async (extra: Partial<CareerTest> = {}, written = true) =>
  (await payload.create({
    collection: 'career-tests',
    data: {
      title: `ML check ${++counter}`,
      programme: course.id,
      role: 'Junior ML engineer',
      summary: 'Python and ML basics.',
      durationMinutes: 20,
      status: 'published',
      bands: [
        { fromPercent: 0, level: 'beginner' },
        { fromPercent: 41, level: 'intermediate' },
        { fromPercent: 71, level: 'advanced' },
      ],
      questions: [
        {
          kind: 'mcq',
          points: 1,
          prompt: 'len([1, 2])?',
          options: [
            { text: '1', correct: false },
            { text: '2', correct: true },
          ],
        },
        {
          kind: 'mcq',
          points: 1,
          prompt: 'Regression predicts…',
          options: [
            { text: 'a number', correct: true },
            { text: 'a class', correct: false },
          ],
        },
        ...(written
          ? [{ kind: 'written' as const, points: 5, prompt: 'Explain overfitting.', guidance: 'g' }]
          : []),
      ],
      ...extra,
    },
    overrideAccess: true,
  })) as CareerTest

/** Answers: `right` multiple-choice answers correct (0–2), and optionally written text. */
const answersFor = (test: CareerTest, right: number, text?: string): AnswerInput => {
  const out: AnswerInput = {}
  const mcq = (test.questions ?? []).filter((q) => q.kind === 'mcq')
  mcq.forEach((q, i) => {
    const option = (q.options ?? []).find((o) => !!o.correct === i < right)!
    out[q.id!] = { choice: option.id! }
  })
  const writtenQ = (test.questions ?? []).find((q) => q.kind === 'written')
  if (writtenQ && text !== undefined) out[writtenQ.id!] = { text }
  return out
}

const writtenId = (test: CareerTest) =>
  (test.questions ?? []).find((q) => q.kind === 'written')!.id!
const asUser = (user: User): Viewer => ({ user, claimToken: null })
const refusal = (code: string) => expect.objectContaining({ name: 'EvaluationError', code })

/** A student's finished attempt with `right` correct answers (no written question on the test). */
const finishAs = async (test: CareerTest, user: User, right: number) => {
  const { attempt } = await startAttempt(payload, { slug: test.slug!, user, ipHash: IP })
  return saveAnswers(payload, {
    reference: attempt.reference,
    viewer: asUser(user),
    answers: answersFor(test, right),
    submit: true,
  })
}

const attemptById = async (id: number) =>
  (await payload.findByID({
    collection: 'career-test-attempts',
    id,
    depth: 0,
    overrideAccess: true,
  })) as CareerTestAttempt

beforeAll(async () => {
  payload = await getPayload({ config })
})

beforeEach(async () => {
  await clearCollections(payload, ['career-test-attempts', 'career-tests', 'opportunities'])
  await resetWorld(payload)
  course = await makeCourse(payload, 'AI and ML')
  staff = await makeUser(payload, 'staff', 'desk')
  instructor = await makeUser(payload, 'instructor', 'mentor')
  asha = await makeUser(payload, 'student', 'asha', { name: 'Asha Rao' })
  bilal = await makeUser(payload, 'student', 'bilal', { name: 'Bilal Khan' })
})

describe('taking a test', () => {
  it('marks multiple choice at once, and waits for staff when there are written answers', async () => {
    const plain = await makeTest({}, false)
    const done = await finishAs(plain, asha, 1)
    expect(done).toMatchObject({
      status: 'scored',
      mcqScore: 1,
      totalScore: 1,
      maxScore: 2,
      percent: 50,
    })
    expect(done.recommendedLevel).toBe('intermediate')

    const withWritten = await makeTest()
    const { attempt } = await startAttempt(payload, {
      slug: withWritten.slug!,
      user: bilal,
      ipHash: IP,
    })
    const waiting = await saveAnswers(payload, {
      reference: attempt.reference,
      viewer: asUser(bilal),
      answers: answersFor(withWritten, 2, 'It memorises the training data.'),
      submit: true,
    })
    expect(waiting).toMatchObject({ status: 'awaiting_review', mcqScore: 2 })
    expect(waiting.totalScore ?? null).toBeNull()
  })

  it('scores a blank written answer as 0 without review', async () => {
    const test = await makeTest()
    const { attempt } = await startAttempt(payload, { slug: test.slug!, user: asha, ipHash: IP })
    const done = await saveAnswers(payload, {
      reference: attempt.reference,
      viewer: asUser(asha),
      answers: answersFor(test, 2, '   '),
      submit: true,
    })
    expect(done).toMatchObject({ status: 'scored', totalScore: 2, maxScore: 7 })
  })

  it('autosaves answers one at a time and keeps the earlier ones', async () => {
    const test = await makeTest()
    const { attempt } = await startAttempt(payload, { slug: test.slug!, user: asha, ipHash: IP })
    const all = answersFor(test, 2, 'draft')
    for (const [question, answer] of Object.entries(all))
      await saveAnswers(payload, {
        reference: attempt.reference,
        viewer: asUser(asha),
        answers: { [question]: answer },
        submit: false,
      })
    const saved = await attemptById(attempt.id)
    expect(saved.status).toBe('in_progress')
    expect(saved.answers).toHaveLength(3)
  })

  it('refuses options that belong to another question', async () => {
    const test = await makeTest({}, false)
    const [first, second] = test.questions!
    const { attempt } = await startAttempt(payload, { slug: test.slug!, user: asha, ipHash: IP })
    await expect(
      saveAnswers(payload, {
        reference: attempt.reference,
        viewer: asUser(asha),
        answers: { [first!.id!]: { choice: second!.options![0]!.id! } },
        submit: false,
      }),
    ).rejects.toEqual(refusal('invalid_input'))
  })

  it('cannot start a draft or closed test, or as staff or an instructor', async () => {
    const draft = await makeTest({ status: 'draft' })
    const closed = await makeTest({ status: 'closed' })
    const open = await makeTest()
    await expect(
      startAttempt(payload, { slug: draft.slug!, user: asha, ipHash: IP }),
    ).rejects.toEqual(refusal('not_found'))
    await expect(
      startAttempt(payload, { slug: closed.slug!, user: asha, ipHash: IP }),
    ).rejects.toEqual(refusal('closed'))
    for (const user of [staff, instructor])
      await expect(startAttempt(payload, { slug: open.slug!, user, ipHash: IP })).rejects.toEqual(
        refusal('not_student'),
      )
  })

  it('gives a student one attempt per test, even when started twice at once', async () => {
    const test = await makeTest()
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        startAttempt(payload, { slug: test.slug!, user: asha, ipHash: IP }),
      ),
    )
    expect(new Set(results.map((r) => r.attempt.id)).size).toBe(1)
    expect(results.filter((r) => !r.existing)).toHaveLength(1)
  })

  it('refuses to start without an account (D136)', async () => {
    const test = await makeTest()
    await expect(
      startAttempt(payload, { slug: test.slug!, user: null, ipHash: IP }),
    ).rejects.toEqual(refusal('sign_in'))
    const { claimToken } = await startAttempt(payload, { slug: test.slug!, user: asha, ipHash: IP })
    expect(claimToken).toBeNull()
  })
})

describe('the time limit', () => {
  it('accepts saves within the grace period and refuses them after; a late submit uses the saved answers', async () => {
    const test = await makeTest({ durationMinutes: 10 }, false)
    const start = new Date()
    const { attempt } = await startAttempt(
      payload,
      { slug: test.slug!, user: asha, ipHash: IP },
      start,
    )
    const deadline = start.getTime() + 10 * MINUTE
    const [first, second] = test.questions!
    const right = (q: typeof first) => q!.options!.find((o) => o.correct)!.id!
    await saveAnswers(
      payload,
      {
        reference: attempt.reference,
        viewer: asUser(asha),
        answers: { [first!.id!]: { choice: right(first) } },
        submit: false,
      },
      new Date(deadline + (GRACE_SECONDS - 5) * 1000),
    )
    const late = new Date(deadline + (GRACE_SECONDS + 5) * 1000)
    await expect(
      saveAnswers(
        payload,
        {
          reference: attempt.reference,
          viewer: asUser(asha),
          answers: { [second!.id!]: { choice: right(second) } },
          submit: false,
        },
        late,
      ),
    ).rejects.toEqual(refusal('locked'))
    const done = await saveAnswers(
      payload,
      {
        reference: attempt.reference,
        viewer: asUser(asha),
        answers: { [second!.id!]: { choice: right(second) } },
        submit: true,
      },
      late,
    )
    expect(done).toMatchObject({ status: 'scored', totalScore: 1 })
    expect(new Date(done.submittedAt!).getTime()).toBe(deadline)
  })

  it('finishes attempts whose time ran out without a submit', async () => {
    const test = await makeTest({ durationMinutes: 5 }, false)
    const start = new Date(Date.now() - 30 * MINUTE)
    const { attempt } = await startAttempt(
      payload,
      { slug: test.slug!, user: asha, ipHash: IP },
      start,
    )
    await saveAnswers(
      payload,
      {
        reference: attempt.reference,
        viewer: asUser(asha),
        answers: answersFor(test, 2),
        submit: false,
      },
      new Date(start.getTime() + MINUTE),
    )
    await closeExpiredAttempts(payload, test.id)
    expect(await attemptById(attempt.id)).toMatchObject({ status: 'scored', totalScore: 2 })
  })
})

describe('an account from the start (D136)', () => {
  it('shows an attempt only to the student who started it', async () => {
    const test = await makeTest({}, false)
    const { attempt } = await startAttempt(payload, { slug: test.slug!, user: asha, ipHash: IP })
    expect((await attemptById(attempt.id)).user).toBe(asha.id)
    const ref = { slug: test.slug!, reference: attempt.reference }
    const visitor: Viewer = { user: null, claimToken: null }

    expect((await getAttemptView(payload, { ...ref, viewer: asUser(asha) }))?.state).toBe('taking')
    expect(await getAttemptView(payload, { ...ref, viewer: asUser(bilal) })).toBeNull()
    expect(await getAttemptView(payload, { ...ref, viewer: visitor })).toBeNull()
    await expect(
      saveAnswers(payload, {
        reference: attempt.reference,
        viewer: asUser(bilal),
        answers: {},
        submit: true,
      }),
    ).rejects.toEqual(refusal('not_found'))

    await saveAnswers(payload, {
      reference: attempt.reference,
      viewer: asUser(asha),
      answers: answersFor(test, 2),
      submit: true,
    })
    expect((await getAttemptView(payload, { ...ref, viewer: asUser(asha) }))?.state).toBe('result')
  })

  it('never hands out the correct options or marking guides with the questions', async () => {
    const test = await makeTest()
    const { attempt } = await startAttempt(payload, { slug: test.slug!, user: asha, ipHash: IP })
    const view = await getAttemptView(payload, {
      slug: test.slug!,
      reference: attempt.reference,
      viewer: asUser(asha),
    })
    const json = JSON.stringify(view)
    expect(json).not.toContain('"correct"')
    expect(json).not.toContain('guidance')
    expect(json).not.toContain('claimTokenHash')
  })
})

describe('rank and chart', () => {
  it('ranks among signed-in final scores, ties sharing a rank, once enough people finish', async () => {
    const test = await makeTest({}, false)
    const students = [asha, bilal]
    for (let i = 0; i < 4; i++) students.push(await makeUser(payload, 'student', `s${i}`))
    const scores = [2, 2, 1, 1, 0]
    const attempts: CareerTestAttempt[] = []
    for (const [i, right] of scores.entries())
      attempts.push(await finishAs(test, students[i]!, right))
    expect(MIN_FOR_RANK).toBe(5)
    const view = async (i: number) =>
      getAttemptView(payload, {
        slug: test.slug!,
        reference: attempts[i]!.reference,
        viewer: asUser(students[i]!),
      })
    const top = await view(0)
    const middle = await view(2)
    const last = await view(4)
    if (top?.state !== 'result' || middle?.state !== 'result' || last?.state !== 'result')
      throw new Error('no result')
    expect(top.standing).toMatchObject({ rank: 1, total: 5 })
    expect(middle.standing).toMatchObject({ rank: 3, total: 5 })
    expect(last.standing).toMatchObject({ rank: 5, total: 5, mine: 0 })
    expect(top.standing!.buckets).toEqual([1, 0, 0, 0, 0, 2, 0, 0, 0, 2])
  })

  it('shows no rank below the minimum', async () => {
    const test = await makeTest({}, false)
    const mine = await finishAs(test, asha, 2)
    const view = await getAttemptView(payload, {
      slug: test.slug!,
      reference: mine.reference,
      viewer: asUser(asha),
    })
    expect(view?.state === 'result' && view.standing).toMatchObject({ total: 1, rank: 0 })
  })
})

describe('staff marking and decisions', () => {
  const awaiting = async () => {
    const test = await makeTest()
    const { attempt } = await startAttempt(payload, { slug: test.slug!, user: asha, ipHash: IP })
    await saveAnswers(payload, {
      reference: attempt.reference,
      viewer: asUser(asha),
      answers: answersFor(test, 1, 'A model that fits noise.'),
      submit: true,
    })
    return { test, reference: attempt.reference, id: attempt.id }
  }

  it('marks written answers, finishes the review, emails the candidate and audits it', async () => {
    const { test, reference, id } = await awaiting()
    const { attempt, jobIds } = await markAttempt(payload, staff.id, {
      reference,
      marks: { [writtenId(test)]: 4 },
    })
    expect(attempt).toMatchObject({
      status: 'scored',
      totalScore: 5,
      percent: 71,
      recommendedLevel: 'advanced',
    })
    expect(jobIds).toHaveLength(1)
    expect(await queuedEmails(payload)).toContainEqual(['evaluation.result', id, asha.id])
    const email = await composeEmail(payload, 'evaluation.result', id)
    expect(email?.to).toBe(asha.email)
    expect(email?.text).toContain('5 of 7')
    const { docs } = await payload.find({
      collection: 'audit-logs',
      where: { action: { equals: 'evaluation.marked' } },
      overrideAccess: true,
    })
    expect(docs).toHaveLength(1)
    // A correction re-scores without a second "result ready" email.
    const again = await markAttempt(payload, staff.id, {
      reference,
      marks: { [writtenId(test)]: 2 },
    })
    expect(again.attempt.totalScore).toBe(3)
    expect(again.jobIds).toHaveLength(0)
  })

  it('cannot be marked by a student or an instructor, or out of range', async () => {
    const { test, reference } = await awaiting()
    for (const user of [asha, instructor])
      await expect(
        markAttempt(payload, user.id, { reference, marks: { [writtenId(test)]: 3 } }),
      ).rejects.toEqual(refusal('not_allowed'))
    await expect(
      markAttempt(payload, staff.id, { reference, marks: { [writtenId(test)]: 6 } }),
    ).rejects.toEqual(refusal('invalid_input'))
    await expect(markAttempt(payload, staff.id, { reference, marks: {} })).rejects.toEqual(
      refusal('invalid_input'),
    )
  })

  it('decides readiness and level, shortlists only for a linked opening, and emails the candidate', async () => {
    const plainTest = await makeTest({}, false)
    const plain = await finishAs(plainTest, asha, 2)
    const decision = {
      reference: plain.reference,
      readiness: 'ready' as const,
      note: 'Strong basics.',
      level: 'auto' as const,
      shortlisted: false,
      staffNote: '',
    }
    await expect(
      decideAttempt(payload, staff.id, { ...decision, shortlisted: true }),
    ).rejects.toEqual(refusal('invalid_input'))
    const first = await decideAttempt(payload, staff.id, { ...decision, level: 'intermediate' })
    expect(first.attempt).toMatchObject({
      readiness: 'ready',
      recommendedLevel: 'intermediate',
      levelSetBy: 'staff',
    })
    expect(first.jobIds).toHaveLength(1)
    await expect(decideAttempt(payload, asha.id, decision)).rejects.toEqual(refusal('not_allowed'))

    const opening = await payload.create({
      collection: 'opportunities',
      data: {
        title: 'ML intern',
        organisation: 'Sample Labs',
        kind: 'internship',
        summary: 'Work on models.',
        applyUrl: 'https://example.com/apply',
      },
      overrideAccess: true,
    })
    const linked = await makeTest({ opportunity: opening.id }, false)
    const ready = await finishAs(linked, bilal, 2)
    const base = { ...decision, reference: ready.reference }
    await expect(
      decideAttempt(payload, staff.id, { ...base, readiness: 'not_yet', shortlisted: true }),
    ).rejects.toEqual(refusal('invalid_input'))
    const shortlisted = await decideAttempt(payload, staff.id, { ...base, shortlisted: true })
    expect(shortlisted.attempt.shortlisted).toBe(true)
    expect(shortlisted.jobIds).toHaveLength(2)
    expect(await queuedEmails(payload)).toContainEqual([
      'evaluation.shortlisted',
      ready.id,
      bilal.id,
    ])
    const email = await composeEmail(payload, 'evaluation.shortlisted', ready.id)
    expect(email?.text).toContain('ML intern at Sample Labs')
    // Saving the same decision again emails nobody.
    expect(
      (await decideAttempt(payload, staff.id, { ...base, shortlisted: true })).jobIds,
    ).toHaveLength(0)
  })

  it('cannot decide before the written answers are marked', async () => {
    const { reference } = await awaiting()
    await expect(
      decideAttempt(payload, staff.id, {
        reference,
        readiness: 'ready',
        note: '',
        level: 'auto',
        shortlisted: false,
        staffNote: '',
      }),
    ).rejects.toEqual(refusal('not_ready'))
  })
})

describe('access through the API', () => {
  it('lets a candidate read only their own attempt, never staff fields, and never write', async () => {
    const test = await makeTest({}, false)
    const mine = await finishAs(test, asha, 2)
    const theirs = await finishAs(test, bilal, 1)
    const { docs } = await payload.find({
      collection: 'career-test-attempts',
      overrideAccess: false,
      user: asha,
    })
    expect(docs.map((d) => d.id)).toEqual([mine.id])
    expect(docs[0]).not.toHaveProperty('staffNote')
    expect(docs[0]).not.toHaveProperty('claimTokenHash')
    await expect(
      payload.findByID({
        collection: 'career-test-attempts',
        id: theirs.id,
        overrideAccess: false,
        user: asha,
      }),
    ).rejects.toThrow()
    await expect(
      payload.update({
        collection: 'career-test-attempts',
        id: mine.id,
        data: { totalScore: 99 },
        overrideAccess: false,
        user: asha,
      }),
    ).rejects.toThrow()
    await expect(
      payload.create({
        collection: 'career-test-attempts',
        data: {
          reference: 'EV-AAAAAAAA',
          test: test.id,
          status: 'scored',
          startedAt: new Date().toISOString(),
          deadline: new Date().toISOString(),
          maxScore: 2,
        },
        overrideAccess: false,
        user: asha,
      }),
    ).rejects.toThrow()
    await expect(
      payload.find({ collection: 'career-test-attempts', overrideAccess: false }),
    ).rejects.toMatchObject({ status: 403 })
  })

  it('never shows questions or drafts to students or visitors, and only staff edit tests', async () => {
    const open = await makeTest()
    await makeTest({ status: 'draft' })
    for (const user of [asha, undefined]) {
      const { docs } = await payload.find({
        collection: 'career-tests',
        overrideAccess: false,
        user,
      })
      expect(docs.map((d) => d.id)).toEqual([open.id])
      expect(docs[0]!.questions ?? []).toEqual([])
    }
    await expect(
      payload.update({
        collection: 'career-tests',
        id: open.id,
        data: { title: 'x' },
        overrideAccess: false,
        user: asha,
      }),
    ).rejects.toThrow()
    await expect(
      payload.update({
        collection: 'career-tests',
        id: open.id,
        data: { title: 'x' },
        overrideAccess: false,
        user: instructor,
      }),
    ).rejects.toThrow()
  })

  it('locks the questions once someone has started the test', async () => {
    const test = await makeTest({}, false)
    await payload.update({
      collection: 'career-tests',
      id: test.id,
      data: { questions: [...test.questions!, { kind: 'written', points: 2, prompt: 'Added.' }] },
      overrideAccess: false,
      user: staff,
    })
    const fresh = (await payload.findByID({
      collection: 'career-tests',
      id: test.id,
      overrideAccess: true,
    })) as CareerTest
    await startAttempt(payload, { slug: fresh.slug!, user: asha, ipHash: IP })
    await expect(
      payload.update({
        collection: 'career-tests',
        id: test.id,
        data: { questions: fresh.questions!.slice(0, 1) },
        overrideAccess: false,
        user: staff,
      }),
    ).rejects.toThrow(/locked/)
    // Other fields can still change.
    await payload.update({
      collection: 'career-tests',
      id: test.id,
      data: { summary: 'Updated summary.' },
      overrideAccess: false,
      user: staff,
    })
  })
})
