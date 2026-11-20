import { createHash, randomInt } from 'node:crypto'

import { sql } from '@payloadcms/db-postgres'
import { APIError, type Payload, type PayloadRequest, type Where } from 'payload'

import { hasRole } from '@/access/roles'
import { txDb, withTransaction } from '@/lib/db'
import type { Level } from '@/modules/catalog/programmes'
import type { CareerTest, CareerTestAttempt, Course, Opportunity, User } from '@/payload-types'

import { audit } from '../audit/audit'
import { queueEmail } from '../notifications/queue'
import {
  type AttemptStatus,
  bandLevel,
  bucketOf,
  canSave,
  deadlineFor,
  GRACE_SECONDS,
  makeReference,
  MAX_WRITTEN_ANSWER,
  maxScore,
  mcqScore,
  MIN_FOR_RANK,
  nextAttemptStatus,
  percentOf,
  rankFrom,
  type Readiness,
  READINESS,
  REFERENCE_PATTERN,
  type SavedAnswer,
  type ScoreBand,
  type TestQuestion,
  writtenScore,
  writtenToMark,
} from './rules'

export type EvaluationErrorCode =
  | 'not_found'
  | 'closed'
  | 'not_student'
  | 'rate_limited'
  | 'locked'
  | 'invalid_input'
  | 'not_allowed'
  | 'not_ready'
  | 'sign_in'

/** An evaluation action that can't go ahead. */
export class EvaluationError extends Error {
  constructor(readonly code: EvaluationErrorCode) {
    super(`Evaluation action refused: ${code}`)
    this.name = 'EvaluationError'
  }
}

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')
const isStaff = (user: User | null | undefined) => hasRole(user, 'admin', 'staff')

/** Who is looking: the signed-in user and, for attempts started without an account, the browser's claim token. */
export type Viewer = { user: User | null; claimToken: string | null }

/* ---------- Questions ---------- */

type QuestionRow = NonNullable<CareerTest['questions']>[number]

const toRuleQuestion = (q: QuestionRow): TestQuestion => ({
  id: q.id!,
  kind: q.kind,
  points: q.points,
  options: (q.options ?? []).map((o) => ({ id: o.id!, correct: o.correct })),
})
const ruleQuestions = (test: CareerTest) => (test.questions ?? []).map(toRuleQuestion)
const bandsOf = (test: CareerTest): ScoreBand[] =>
  (test.bands ?? []).map((b) => ({ fromPercent: b.fromPercent, level: b.level }))

/** A question as a candidate sees it: no correct options, no marking guide. */
export type PublicQuestion = {
  id: string
  n: number
  kind: QuestionRow['kind']
  prompt: string
  points: number
  options: { id: string; text: string }[]
}

function publicQuestions(test: CareerTest): PublicQuestion[] {
  return (test.questions ?? []).map((q, i) => ({
    id: q.id!,
    n: i + 1,
    kind: q.kind,
    prompt: q.prompt,
    points: q.points,
    options: q.kind === 'mcq' ? (q.options ?? []).map((o) => ({ id: o.id!, text: o.text })) : [],
  }))
}

/** A test as anyone but staff may hold it: without its questions. */
export type PublicTest = Omit<CareerTest, 'questions'>

/** The test without its questions (and so without the answers and marking guides). */
function stripQuestions(test: CareerTest): PublicTest {
  const { questions: _questions, ...rest } = test
  return rest
}

/** A test without its questions, plus the counts a visitor may see. */
export type TestSummary = {
  test: PublicTest
  questionCount: number
  writtenCount: number
  maxScore: number
}

function summarise(test: CareerTest): TestSummary {
  const questions = ruleQuestions(test)
  return {
    test: stripQuestions(test),
    questionCount: questions.length,
    writtenCount: questions.filter((q) => q.kind === 'written').length,
    maxScore: maxScore(questions),
  }
}

const questionKey = (questions: CareerTest['questions'] | null | undefined) =>
  JSON.stringify(
    (questions ?? []).map((q) => [
      q.kind,
      q.points,
      q.prompt ?? '',
      (q.options ?? []).map((o) => [o.text, !!o.correct]),
    ]),
  )

/**
 * Before saving a test: once anyone has started it, the questions (and their
 * correct options and points) are fixed, so every score and rank compares like
 * with like. Staff duplicate the test to change them.
 */
export async function guardQuestionChanges({
  data,
  originalDoc,
  operation,
  req,
}: {
  data: Partial<CareerTest>
  originalDoc?: CareerTest
  operation: string
  req: PayloadRequest
}): Promise<Partial<CareerTest>> {
  if (operation !== 'update' || !originalDoc || data.questions === undefined) return data
  if (questionKey(data.questions) === questionKey(originalDoc.questions)) return data
  const { totalDocs } = await req.payload.count({
    collection: 'career-test-attempts',
    where: { test: { equals: originalDoc.id } },
    overrideAccess: true,
    req,
  })
  if (totalDocs)
    throw new APIError(
      'People have already taken this test, so its questions are locked. Duplicate the test to change them.',
      400,
      undefined,
      true,
    )
  return data
}

/* ---------- Loading ---------- */

async function testBySlug(payload: Payload, slug: string, req?: PayloadRequest, depth = 0) {
  const { docs } = await payload.find({
    collection: 'career-tests',
    where: { slug: { equals: slug } },
    depth,
    limit: 1,
    overrideAccess: true,
    req,
  })
  return (docs[0] as CareerTest | undefined) ?? null
}

async function attemptByReference(payload: Payload, reference: string, req?: PayloadRequest) {
  if (!REFERENCE_PATTERN.test(reference)) return null
  const { docs } = await payload.find({
    collection: 'career-test-attempts',
    where: { reference: { equals: reference } },
    depth: 0,
    limit: 1,
    overrideAccess: true,
    req,
  })
  return (docs[0] as CareerTestAttempt | undefined) ?? null
}

async function attemptOf(payload: Payload, testId: number, userId: number, req?: PayloadRequest) {
  const { docs } = await payload.find({
    collection: 'career-test-attempts',
    where: { test: { equals: testId }, user: { equals: userId } },
    depth: 0,
    limit: 1,
    overrideAccess: true,
    req,
  })
  return (docs[0] as CareerTestAttempt | undefined) ?? null
}

/** Lock an attempt row and read it fresh inside the transaction. */
async function lockAttempt(req: PayloadRequest, id: number) {
  await (
    await txDb(req)
  ).execute(sql`select id from career_test_attempts where id = ${id} for update`)
  return (await req.payload.findByID({
    collection: 'career-test-attempts',
    id,
    depth: 0,
    overrideAccess: true,
    req,
  })) as CareerTestAttempt
}

const ownsAttempt = (attempt: CareerTestAttempt, viewer: Viewer) =>
  attempt.user
    ? !!viewer.user && viewer.user.id === idOf(attempt.user as number | User)
    : !!viewer.claimToken &&
      !!attempt.claimTokenHash &&
      hashToken(viewer.claimToken) === attempt.claimTokenHash

/* ---------- Public pages ---------- */

/** Published and closed tests for the index page, newest first, with their programme. */
export async function listTests(payload: Payload): Promise<TestSummary[]> {
  const { docs } = await payload.find({
    collection: 'career-tests',
    where: { status: { in: ['published', 'closed'] } },
    sort: '-updatedAt',
    depth: 1,
    pagination: false,
    overrideAccess: true,
  })
  return (docs as CareerTest[]).map(summarise)
}

/** A signed-in person's attempts, newest first, with their tests. */
export async function attemptsOfUser(payload: Payload, userId: number) {
  const { docs } = await payload.find({
    collection: 'career-test-attempts',
    where: { user: { equals: userId } },
    sort: '-startedAt',
    depth: 1,
    pagination: false,
    overrideAccess: true,
  })
  return docs as CareerTestAttempt[]
}

/** A test's introduction page; staff may preview drafts. `own` is a signed-in student's attempt. */
export async function getTestIntro(
  payload: Payload,
  slug: string,
  user: User | null,
): Promise<(TestSummary & { own: CareerTestAttempt | null; preview: boolean }) | null> {
  const test = await testBySlug(payload, slug, undefined, 1)
  if (!test || (test.status === 'draft' && !isStaff(user))) return null
  return {
    ...summarise(test),
    own: user ? await attemptOf(payload, test.id, user.id) : null,
    preview: test.status === 'draft',
  }
}

/* ---------- Taking a test ---------- */

export type Started = {
  attempt: CareerTestAttempt
  /** Only for an attempt started without an account: the browser keeps it to prove ownership. */
  claimToken: string | null
  /** A signed-in student who had already taken the test gets that attempt back. */
  existing: boolean
}

/**
 * Start a skill check. Only signed-in students can (D136): one attempt per
 * test, and a second start returns the first. (Attempts started without an
 * account before D136 can still be claimed with their token.)
 */
export async function startAttempt(
  payload: Payload,
  { slug, user, ipHash }: { slug: string; user: User | null; ipHash: string },
  now = new Date(),
): Promise<Started> {
  return withTransaction(payload, async (req) => {
    const test = await testBySlug(payload, slug, req)
    if (!test || test.status === 'draft') throw new EvaluationError('not_found')
    if (test.status !== 'published') throw new EvaluationError('closed')
    if (!user) throw new EvaluationError('sign_in')
    if (user.role !== 'student') throw new EvaluationError('not_student')
    await (await txDb(req)).execute(sql`select id from users where id = ${user.id} for update`)
    const existing = await attemptOf(payload, test.id, user.id, req)
    if (existing) return { attempt: existing, claimToken: null, existing: true }
    let reference = makeReference(randomInt)
    while (await attemptByReference(payload, reference, req)) reference = makeReference(randomInt)
    const attempt = (await payload.create({
      collection: 'career-test-attempts',
      data: {
        reference,
        test: test.id,
        user: user.id,
        status: 'in_progress',
        startedAt: now.toISOString(),
        deadline: deadlineFor(now, test.durationMinutes).toISOString(),
        answers: [],
        maxScore: maxScore(ruleQuestions(test)),
        claimTokenHash: null,
        claimedAt: now.toISOString(),
        ipHash,
      },
      depth: 0,
      overrideAccess: true,
      req,
    })) as CareerTestAttempt
    return { attempt, claimToken: null, existing: false }
  })
}

/** Answers from a form: per question id, the chosen option and/or written text. */
export type AnswerInput = Record<string, { choice?: string; text?: string }>

/** Merge new answers into the saved ones, keeping only real questions and real options. */
function mergeAnswers(test: CareerTest, saved: SavedAnswer[], input: AnswerInput): SavedAnswer[] {
  const byId = new Map(saved.map((a) => [a.question, { ...a }]))
  for (const q of test.questions ?? []) {
    const given = input[q.id!]
    if (!given) continue
    if (q.kind === 'mcq' && given.choice !== undefined) {
      const choice = given.choice.trim()
      if (choice && !(q.options ?? []).some((o) => o.id === choice))
        throw new EvaluationError('invalid_input')
      byId.set(q.id!, { question: q.id!, choice: choice || null, text: null })
    }
    if (q.kind === 'written' && given.text !== undefined) {
      const text = given.text.trim()
      if (text.length > MAX_WRITTEN_ANSWER) throw new EvaluationError('invalid_input')
      byId.set(q.id!, { question: q.id!, choice: null, text: text || null })
    }
  }
  return [...byId.values()]
}

const savedAnswers = (attempt: CareerTestAttempt): SavedAnswer[] =>
  (attempt.answers ?? []).map((a) => ({ question: a.question, choice: a.choice, text: a.text }))

/** End taking: mark the multiple choice, then either finish or wait for staff to mark written answers. */
async function finalise(
  req: PayloadRequest,
  attempt: CareerTestAttempt,
  test: CareerTest,
  now: Date,
): Promise<CareerTestAttempt> {
  const questions = ruleQuestions(test)
  const answers = savedAnswers(attempt)
  const mcq = mcqScore(questions, answers)
  const needsReview = writtenToMark(questions, answers).length > 0
  const status = nextAttemptStatus(attempt.status as AttemptStatus, 'submit', needsReview)
  if (!status) return attempt
  const max = maxScore(questions)
  const percent = percentOf(mcq, max)
  const deadline = new Date(attempt.deadline)
  return (await req.payload.update({
    collection: 'career-test-attempts',
    id: attempt.id,
    data: {
      status,
      submittedAt: (now < deadline ? now : deadline).toISOString(),
      mcqScore: mcq,
      maxScore: max,
      ...(status === 'scored'
        ? {
            totalScore: mcq,
            percent,
            recommendedLevel: bandLevel(bandsOf(test), percent),
            levelSetBy: 'auto' as const,
          }
        : {}),
    },
    depth: 0,
    overrideAccess: true,
    req,
  })) as CareerTestAttempt
}

/**
 * Save answers while the test runs (autosave and the "Save" button), or submit
 * them. The time limit is checked now, at saving time, with a short grace
 * period; after it, a submit ends the attempt with what was saved before.
 */
export async function saveAnswers(
  payload: Payload,
  {
    reference,
    viewer,
    answers,
    submit,
  }: { reference: string; viewer: Viewer; answers: AnswerInput; submit: boolean },
  now = new Date(),
): Promise<CareerTestAttempt> {
  return withTransaction(payload, async (req) => {
    const found = await attemptByReference(payload, reference, req)
    if (!found || !ownsAttempt(found, viewer)) throw new EvaluationError('not_found')
    let attempt = await lockAttempt(req, found.id)
    if (attempt.status !== 'in_progress') throw new EvaluationError('locked')
    const test = (await payload.findByID({
      collection: 'career-tests',
      id: idOf(attempt.test as number | CareerTest),
      depth: 0,
      overrideAccess: true,
      req,
    })) as CareerTest
    if (canSave(attempt.deadline, now)) {
      attempt = (await payload.update({
        collection: 'career-test-attempts',
        id: attempt.id,
        data: { answers: mergeAnswers(test, savedAnswers(attempt), answers) },
        depth: 0,
        overrideAccess: true,
        req,
      })) as CareerTestAttempt
    } else if (!submit) throw new EvaluationError('locked')
    return submit || !canSave(attempt.deadline, now) ? finalise(req, attempt, test, now) : attempt
  })
}

/** Finish every attempt on a test whose time (plus grace) ran out without a submit. */
export async function closeExpiredAttempts(payload: Payload, testId: number, now = new Date()) {
  const cutoff = new Date(now.getTime() - GRACE_SECONDS * 1000)
  const { docs } = await payload.find({
    collection: 'career-test-attempts',
    where: {
      test: { equals: testId },
      status: { equals: 'in_progress' },
      deadline: { less_than: cutoff.toISOString() },
    },
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  for (const stale of docs as CareerTestAttempt[])
    await withTransaction(payload, async (req) => {
      const attempt = await lockAttempt(req, stale.id)
      if (attempt.status !== 'in_progress' || canSave(attempt.deadline, now)) return
      const test = (await payload.findByID({
        collection: 'career-tests',
        id: testId,
        depth: 0,
        overrideAccess: true,
        req,
      })) as CareerTest
      await finalise(req, attempt, test, now)
    })
}

/* ---------- Results ---------- */

/** Where a final score stands among everyone (signed in) with a final score on the same test. */
export type Standing = {
  rank: number
  total: number
  /** Counts per 10-point band of percentage, 0–9 … 90–100. */
  buckets: number[]
  mine: number
}

async function standingOf(payload: Payload, attempt: CareerTestAttempt): Promise<Standing | null> {
  if (attempt.status !== 'scored' || attempt.totalScore == null || attempt.percent == null)
    return null
  const testId = idOf(attempt.test as number | CareerTest)
  const base: Where = {
    test: { equals: testId },
    status: { equals: 'scored' },
    user: { exists: true },
  }
  const count = async (extra: Where) =>
    (
      await payload.count({
        collection: 'career-test-attempts',
        where: { and: [base, extra] },
        overrideAccess: true,
      })
    ).totalDocs
  const total = await count({})
  if (total < MIN_FOR_RANK) return { rank: 0, total, buckets: [], mine: bucketOf(attempt.percent) }
  const higher = await count({ totalScore: { greater_than: attempt.totalScore } })
  const buckets = await Promise.all(
    Array.from({ length: 10 }, (_, b) =>
      count(
        b === 9
          ? { percent: { greater_than_equal: 90 } }
          : {
              and: [
                { percent: { greater_than_equal: b * 10 } },
                { percent: { less_than: b * 10 + 10 } },
              ],
            },
      ),
    ),
  )
  return { rank: rankFrom(higher), total, buckets, mine: bucketOf(attempt.percent) }
}

/** An attempt as its owner may hold it: no claim token hash, network hash or staff-only fields. */
export type OwnAttempt = Omit<
  CareerTestAttempt,
  'claimTokenHash' | 'ipHash' | 'staffNote' | 'writtenMarks' | 'reviewedBy'
>

function ownAttempt(attempt: CareerTestAttempt): OwnAttempt {
  const {
    claimTokenHash: _token,
    ipHash: _ip,
    staffNote: _note,
    writtenMarks: _marks,
    reviewedBy: _by,
    ...rest
  } = attempt
  return rest
}

/** Before sign-in: only what identifies the attempt, never its score or the decision. */
export type BareAttempt = Pick<CareerTestAttempt, 'id' | 'reference' | 'status' | 'submittedAt'>

const bareAttempt = (attempt: CareerTestAttempt): BareAttempt => ({
  id: attempt.id,
  reference: attempt.reference,
  status: attempt.status,
  submittedAt: attempt.submittedAt,
})

export type AttemptView =
  | { state: 'taking'; test: PublicTest; attempt: OwnAttempt; questions: PublicQuestion[] }
  | { state: 'sign_in'; test: PublicTest; attempt: BareAttempt }
  | { state: 'wrong_account'; test: PublicTest; attempt: BareAttempt }
  | { state: 'already_taken'; test: PublicTest; attempt: BareAttempt; existing: string }
  | {
      state: 'result'
      test: PublicTest
      attempt: OwnAttempt
      standing: Standing | null
      programme: Course | null
      opportunity: Opportunity | null
    }

/**
 * An attempt's page for its owner (null for anyone else): the test while it
 * runs, then — only once signed in — the result. A finished attempt started
 * without an account joins the student account that opens it with the claim
 * token; a student who already has an attempt on the test keeps that one.
 */
export async function getAttemptView(
  payload: Payload,
  { slug, reference, viewer }: { slug: string; reference: string; viewer: Viewer },
  now = new Date(),
): Promise<AttemptView | null> {
  let attempt = await attemptByReference(payload, reference)
  if (!attempt || !ownsAttempt(attempt, viewer)) return null
  const test = (await payload.findByID({
    collection: 'career-tests',
    id: idOf(attempt.test as number | CareerTest),
    depth: 1,
    overrideAccess: true,
  })) as CareerTest
  if (test.slug !== slug) return null

  if (attempt.status === 'in_progress' && !canSave(attempt.deadline, now)) {
    await closeExpiredAttempts(payload, test.id, now)
    attempt = (await attemptByReference(payload, reference))!
  }

  const user = viewer.user
  if (!attempt.user && user) {
    if (user.role !== 'student')
      return { state: 'wrong_account', test: stripQuestions(test), attempt: bareAttempt(attempt) }
    const claimed = await withTransaction(payload, async (req) => {
      await (await txDb(req)).execute(sql`select id from users where id = ${user.id} for update`)
      const locked = await lockAttempt(req, attempt!.id)
      if (locked.user) return { attempt: locked, existing: null }
      const existing = await attemptOf(payload, test.id, user.id, req)
      if (existing) return { attempt: locked, existing: existing.reference }
      const updated = (await payload.update({
        collection: 'career-test-attempts',
        id: locked.id,
        data: { user: user.id, claimedAt: now.toISOString() },
        depth: 0,
        overrideAccess: true,
        req,
      })) as CareerTestAttempt
      return { attempt: updated, existing: null }
    })
    if (claimed.existing)
      return {
        state: 'already_taken',
        test: stripQuestions(test),
        attempt: bareAttempt(claimed.attempt),
        existing: claimed.existing,
      }
    attempt = claimed.attempt
  }

  if (attempt.status === 'in_progress')
    return {
      state: 'taking',
      test: stripQuestions(test),
      attempt: ownAttempt(attempt),
      questions: publicQuestions(test),
    }
  if (!user) return { state: 'sign_in', test: stripQuestions(test), attempt: bareAttempt(attempt) }
  return {
    state: 'result',
    test: stripQuestions(test),
    attempt: ownAttempt(attempt),
    standing: await standingOf(payload, attempt),
    programme: typeof test.programme === 'object' ? test.programme : null,
    opportunity: typeof test.opportunity === 'object' ? (test.opportunity ?? null) : null,
  }
}

/* ---------- Staff: marking and decisions ---------- */

async function staffActor(payload: Payload, actorId: number, req: PayloadRequest): Promise<User> {
  const user = (await payload.findByID({
    collection: 'users',
    id: actorId,
    depth: 0,
    overrideAccess: true,
    req,
  })) as User
  if (!isStaff(user)) throw new EvaluationError('not_allowed')
  req.user = { ...user, collection: 'users' }
  return user
}

/** Every test with its attempt counts, for the teaching area. */
export async function testsForStaff(payload: Payload) {
  const { docs } = await payload.find({
    collection: 'career-tests',
    sort: '-updatedAt',
    depth: 1,
    pagination: false,
    overrideAccess: true,
  })
  return Promise.all(
    (docs as CareerTest[]).map(async (test) => {
      const count = async (status: AttemptStatus) =>
        (
          await payload.count({
            collection: 'career-test-attempts',
            where: { test: { equals: test.id }, status: { equals: status } },
            overrideAccess: true,
          })
        ).totalDocs
      return {
        ...summarise(test),
        awaiting: await count('awaiting_review'),
        scored: await count('scored'),
        taking: await count('in_progress'),
      }
    }),
  )
}

/** One test's attempts for staff: waiting for marks first, then highest score first. */
export async function attemptsForStaff(payload: Payload, slug: string, now = new Date()) {
  const test = await testBySlug(payload, slug, undefined, 1)
  if (!test) return null
  await closeExpiredAttempts(payload, test.id, now)
  const { docs } = await payload.find({
    collection: 'career-test-attempts',
    where: { test: { equals: test.id }, status: { not_equals: 'in_progress' } },
    sort: '-totalScore',
    depth: 1,
    pagination: false,
    overrideAccess: true,
  })
  const attempts = docs as CareerTestAttempt[]
  const ranked = attempts.filter((a) => a.status === 'scored' && a.user)
  const rankOf = (a: CareerTestAttempt) =>
    a.status === 'scored' && a.user
      ? rankFrom(ranked.filter((b) => (b.totalScore ?? 0) > (a.totalScore ?? 0)).length)
      : null
  return {
    ...summarise(test),
    attempts: [
      ...attempts.filter((a) => a.status === 'awaiting_review'),
      ...attempts.filter((a) => a.status === 'scored'),
    ].map((attempt) => ({ attempt, rank: rankOf(attempt) })),
  }
}

/** One attempt for marking: the full questions (with answers and guides) and the candidate. */
export async function attemptForStaff(payload: Payload, slug: string, reference: string) {
  const attempt = await attemptByReference(payload, reference)
  if (!attempt) return null
  const full = (await payload.findByID({
    collection: 'career-test-attempts',
    id: attempt.id,
    depth: 1,
    overrideAccess: true,
  })) as CareerTestAttempt
  const test = (await payload.findByID({
    collection: 'career-tests',
    id: idOf(attempt.test as number | CareerTest),
    depth: 1,
    overrideAccess: true,
  })) as CareerTest
  if (test.slug !== slug) return null
  return {
    test,
    attempt: full,
    candidate: typeof full.user === 'object' ? (full.user ?? null) : null,
    toMark: writtenToMark(ruleQuestions(test), savedAnswers(full)).map((q) => q.id),
  }
}

/**
 * Staff mark the written answers (each 0 to its points; blank answers score 0).
 * That finishes a review — the candidate is emailed — or corrects a finished
 * one. The recommended level follows the new score unless staff set it.
 */
export async function markAttempt(
  payload: Payload,
  actorId: number,
  { reference, marks }: { reference: string; marks: Record<string, number> },
  now = new Date(),
): Promise<{ attempt: CareerTestAttempt; jobIds: (number | string)[] }> {
  return withTransaction(payload, async (req) => {
    const actor = await staffActor(payload, actorId, req)
    const found = await attemptByReference(payload, reference, req)
    if (!found) throw new EvaluationError('not_found')
    const attempt = await lockAttempt(req, found.id)
    const status = nextAttemptStatus(attempt.status as AttemptStatus, 'mark', true)
    if (!status) throw new EvaluationError('not_ready')
    const test = (await payload.findByID({
      collection: 'career-tests',
      id: idOf(attempt.test as number | CareerTest),
      depth: 0,
      overrideAccess: true,
      req,
    })) as CareerTest
    const questions = ruleQuestions(test)
    const toMark = writtenToMark(questions, savedAnswers(attempt))
    const written = toMark.map((q) => {
      const value = marks[q.id]
      if (!Number.isInteger(value) || value! < 0 || value! > q.points)
        throw new EvaluationError('invalid_input')
      return { question: q.id, marks: value! }
    })
    const total = (attempt.mcqScore ?? 0) + writtenScore(questions, written)
    const percent = percentOf(total, maxScore(questions))
    const before = { status: attempt.status, totalScore: attempt.totalScore ?? null }
    const updated = (await payload.update({
      collection: 'career-test-attempts',
      id: attempt.id,
      data: {
        status,
        writtenMarks: written,
        totalScore: total,
        percent,
        reviewedBy: actor.id,
        reviewedAt: now.toISOString(),
        ...(attempt.levelSetBy === 'staff'
          ? {}
          : { recommendedLevel: bandLevel(bandsOf(test), percent), levelSetBy: 'auto' as const }),
      },
      depth: 0,
      overrideAccess: true,
      req,
    })) as CareerTestAttempt
    await audit({
      req,
      action: 'evaluation.marked',
      entity: { type: 'career-test-attempts', id: attempt.id },
      before,
      after: { status, totalScore: total },
    })
    const jobIds: (number | string)[] = []
    if (attempt.status === 'awaiting_review' && attempt.user)
      jobIds.push(
        await queueEmail(
          req,
          'evaluation.result',
          attempt.id,
          undefined,
          idOf(attempt.user as number),
        ),
      )
    return { attempt: updated, jobIds }
  })
}

export type Decision = {
  reference: string
  readiness: Readiness | null
  note: string
  /** A level, or 'auto' to follow the score bands. */
  level: Level | 'auto'
  shortlisted: boolean
  staffNote: string
}

/**
 * Staff decide on a scored attempt: ready for the role or not yet (with a note
 * the candidate reads), the recommended level, and — only when the test is
 * linked to a real opening and the candidate is ready — the shortlist. Each
 * change is audited; the candidate is emailed when the decision or level
 * changes, and separately when shortlisted.
 */
export async function decideAttempt(
  payload: Payload,
  actorId: number,
  input: Decision,
  now = new Date(),
): Promise<{ attempt: CareerTestAttempt; jobIds: (number | string)[] }> {
  const note = input.note.trim()
  const staffNote = input.staffNote.trim()
  if (note.length > 600 || staffNote.length > 2000) throw new EvaluationError('invalid_input')
  if (input.readiness && !READINESS.includes(input.readiness))
    throw new EvaluationError('invalid_input')
  return withTransaction(payload, async (req) => {
    const actor = await staffActor(payload, actorId, req)
    const found = await attemptByReference(payload, input.reference, req)
    if (!found) throw new EvaluationError('not_found')
    const attempt = await lockAttempt(req, found.id)
    if (attempt.status !== 'scored') throw new EvaluationError('not_ready')
    const test = (await payload.findByID({
      collection: 'career-tests',
      id: idOf(attempt.test as number | CareerTest),
      depth: 0,
      overrideAccess: true,
      req,
    })) as CareerTest
    if (input.shortlisted && (!test.opportunity || input.readiness !== 'ready'))
      throw new EvaluationError('invalid_input')
    const level =
      input.level === 'auto' ? bandLevel(bandsOf(test), attempt.percent ?? 0) : input.level
    const before = {
      readiness: attempt.readiness ?? null,
      recommendedLevel: attempt.recommendedLevel ?? null,
      shortlisted: !!attempt.shortlisted,
    }
    const after = {
      readiness: input.readiness,
      recommendedLevel: level,
      shortlisted: input.shortlisted,
    }
    const updated = (await payload.update({
      collection: 'career-test-attempts',
      id: attempt.id,
      data: {
        readiness: input.readiness,
        readinessNote: note || null,
        recommendedLevel: level,
        levelSetBy: input.level === 'auto' ? 'auto' : 'staff',
        shortlisted: input.shortlisted,
        shortlistedAt: input.shortlisted ? (attempt.shortlistedAt ?? now.toISOString()) : null,
        staffNote: staffNote || null,
        reviewedBy: actor.id,
        reviewedAt: now.toISOString(),
      },
      depth: 0,
      overrideAccess: true,
      req,
    })) as CareerTestAttempt
    const changed =
      before.readiness !== after.readiness ||
      before.recommendedLevel !== after.recommendedLevel ||
      (attempt.readinessNote ?? '') !== note
    if (changed || before.shortlisted !== after.shortlisted)
      await audit({
        req,
        action: 'evaluation.decided',
        entity: { type: 'career-test-attempts', id: attempt.id },
        before,
        after,
      })
    const jobIds: (number | string)[] = []
    const userId = attempt.user ? idOf(attempt.user as number) : null
    if (userId && changed && input.readiness)
      jobIds.push(await queueEmail(req, 'evaluation.result', attempt.id, undefined, userId))
    if (userId && input.shortlisted && !before.shortlisted)
      jobIds.push(await queueEmail(req, 'evaluation.shortlisted', attempt.id, undefined, userId))
    return { attempt: updated, jobIds }
  })
}

/** The page of a programme's open career test (the newest published one), else the list of tests. */
export async function testHrefForProgramme(payload: Payload, courseId: number): Promise<string> {
  const { docs } = await payload.find({
    collection: 'career-tests',
    where: { programme: { equals: courseId }, status: { equals: 'published' } },
    sort: '-updatedAt',
    depth: 0,
    limit: 1,
    overrideAccess: true,
  })
  const test = docs[0] as CareerTest | undefined
  return test?.slug ? `/career-evaluation/${test.slug}` : '/career-evaluation'
}
