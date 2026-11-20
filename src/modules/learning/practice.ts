import { sql } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'

import { hasRole } from '@/access/roles'
import { txDb, withTransaction } from '@/lib/db'
import { DEFAULT_TIMEZONE, todayIn } from '@/lib/time'
import type {
  Batch,
  ClassSession,
  ClassUnit,
  Course,
  Enrollment,
  PracticeSubmission,
  User,
} from '@/payload-types'

import { audit } from '../audit/audit'
import { queueEmail } from '../notifications/queue'
import {
  type CourseProgress,
  courseProgress,
  nextPracticeStatus,
  type PracticeStatus,
  type Streak,
  studyStreak,
  unitComplete,
  unitWindow,
} from './rules'
import { canManageBatch } from './teaching'

export type PracticeErrorCode =
  | 'not_found'
  | 'not_allowed'
  | 'not_open'
  | 'locked'
  | 'incomplete'
  | 'invalid_input'

/** A practice action that can't go ahead. */
export class PracticeError extends Error {
  constructor(readonly code: PracticeErrorCode) {
    super(`Practice action refused: ${code}`)
    this.name = 'PracticeError'
  }
}

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)
const LEARNING = ['confirmed', 'completed']
const MAX_ANSWER = 10_000
const MAX_FEEDBACK = 5000

/** Where a learner stands on one unit. `locked` = not open yet. */
export type UnitState =
  | 'locked'
  | 'not_started'
  | 'draft'
  | 'submitted'
  | 'accepted'
  | 'changes_requested'

/** A unit as one learner sees it in one batch. */
export type UnitView = {
  unit: ClassUnit
  opensAt: string
  dueAt: string
  state: UnitState
  complete: boolean
  submission: PracticeSubmission | null
}

export type PracticeOverview = {
  units: UnitView[]
  progress: CourseProgress | null
  /** The first open unit that still needs the learner, else the next one to open. */
  next: UnitView | null
}

/** Starts of a batch's classes in order, cancelled ones left out. */
async function classStarts(payload: Payload, batchId: number, req?: PayloadRequest) {
  const { docs } = await payload.find({
    collection: 'class-sessions',
    where: { batch: { equals: batchId }, status: { not_equals: 'cancelled' } },
    sort: 'startsAt',
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return (docs as ClassSession[]).map((s) => s.startsAt)
}

/** Published units of a course that a batch's schedule reaches, with when each opens and is due. */
async function batchUnits(
  payload: Payload,
  courseId: number,
  batchId: number,
  req?: PayloadRequest,
) {
  const [{ docs }, starts, batch] = await Promise.all([
    payload.find({
      collection: 'class-units',
      where: { course: { equals: courseId }, status: { equals: 'published' } },
      sort: 'classNumber',
      depth: 0,
      pagination: false,
      overrideAccess: true,
      req,
    }),
    classStarts(payload, batchId, req),
    payload.findByID({
      collection: 'batches',
      id: batchId,
      depth: 0,
      select: { level: true },
      overrideAccess: true,
      req,
    }),
  ])
  const level = (batch as Pick<Batch, 'level'>).level ?? null
  return (
    (docs as ClassUnit[])
      // A unit for one level reaches only that level's batches (M27); one without a level reaches every batch.
      .filter((unit) => !unit.level || unit.level === level)
      .map((unit) => ({ unit, window: unitWindow(unit, starts) }))
      .filter(
        (u): u is { unit: ClassUnit; window: { opensAt: string; dueAt: string } } => !!u.window,
      )
      // Class order; within a class, required units first, then staff's own order.
      .sort(
        (a, b) =>
          a.unit.classNumber - b.unit.classNumber ||
          Number(a.unit.required === false) - Number(b.unit.required === false) ||
          (a.unit.sortOrder ?? 0) - (b.unit.sortOrder ?? 0) ||
          a.unit.id - b.unit.id,
      )
  )
}

function stateOf(opensAt: string, submission: PracticeSubmission | null, now: Date): UnitState {
  if (new Date(opensAt) > now) return 'locked'
  if (!submission) return 'not_started'
  return submission.status as PracticeStatus
}

const NEEDS_LEARNER: UnitState[] = ['not_started', 'draft', 'changes_requested']

function overview(
  units: { unit: ClassUnit; window: { opensAt: string; dueAt: string } }[],
  submissions: PracticeSubmission[],
  now: Date,
): PracticeOverview {
  const byUnit = new Map(submissions.map((s) => [idOf(s.unit), s]))
  const views = units.map(({ unit, window }): UnitView => {
    const submission = byUnit.get(unit.id) ?? null
    return {
      unit,
      ...window,
      state: stateOf(window.opensAt, submission, now),
      complete: unitComplete(unit, submission),
      submission,
    }
  })
  const done = new Set(views.filter((v) => v.complete).map((v) => v.unit.id))
  return {
    units: views,
    progress: courseProgress(
      views.map((v) => v.unit),
      done,
    ),
    next:
      views.find((v) => NEEDS_LEARNER.includes(v.state) && !v.complete) ??
      views.find((v) => v.state === 'locked') ??
      null,
  }
}

/** A learner's practice in one of their batches. The caller has checked the enrollment is theirs. */
export async function practiceForEnrollment(
  payload: Payload,
  enrollment: Enrollment,
  now = new Date(),
): Promise<PracticeOverview> {
  const batchId = idOf(enrollment.batch)
  const [units, { docs: submissions }] = await Promise.all([
    batchUnits(payload, idOf(enrollment.course), batchId),
    payload.find({
      collection: 'practice-submissions',
      where: { learner: { equals: idOf(enrollment.student) }, batch: { equals: batchId } },
      depth: 0,
      pagination: false,
      overrideAccess: true,
    }),
  ])
  return overview(units, submissions as PracticeSubmission[], now)
}

/** The learner's own enrollment by reference, if it opens the classroom. */
async function ownEnrollment(
  payload: Payload,
  userId: number,
  reference: string,
  req?: PayloadRequest,
): Promise<Enrollment | null> {
  if (!/^LH-\d{4}-\d{6}$/.test(reference)) return null
  const { docs } = await payload.find({
    collection: 'enrollments',
    where: {
      reference: { equals: reference },
      student: { equals: userId },
      status: { in: LEARNING },
    },
    depth: 0,
    limit: 1,
    overrideAccess: true,
    req,
  })
  return (docs[0] as Enrollment | undefined) ?? null
}

/** One unit for its learner: closed (`view.state === 'locked'`, content withheld) or open. */
export type PracticeUnitPage = {
  enrollment: Enrollment
  batch: Batch
  course: Course
  view: UnitView
}

/**
 * A unit page for the signed-in learner, or null when the enrollment or unit
 * isn't theirs. Before the unit opens, its notes and questions are withheld.
 */
export async function getPracticeUnit(
  payload: Payload,
  user: User,
  reference: string,
  unitId: number,
  now = new Date(),
): Promise<PracticeUnitPage | null> {
  const enrollment = await ownEnrollment(payload, user.id, reference)
  if (!enrollment || !Number.isInteger(unitId)) return null
  const practice = await practiceForEnrollment(payload, enrollment, now)
  const view = practice.units.find((v) => v.unit.id === unitId)
  if (!view) return null
  const [batch, course] = await Promise.all([
    payload.findByID({
      collection: 'batches',
      id: idOf(enrollment.batch),
      depth: 0,
      overrideAccess: true,
    }),
    payload.findByID({
      collection: 'courses',
      id: idOf(enrollment.course),
      depth: 0,
      overrideAccess: true,
    }),
  ])
  const withheld: UnitView =
    view.state === 'locked' ? { ...view, unit: { ...view.unit, notes: null, questions: [] } } : view
  return { enrollment, batch: batch as Batch, course: course as Course, view: withheld }
}

export type PracticeInput = {
  reference: string
  unitId: number
  /** Answer text by question id. */
  answers: Record<string, string>
  link?: string
}

const validLink = (link: string) => /^https:\/\/\S+$/.test(link) && link.length <= 2000

/** Clean answers against the unit's questions; on submit, everything the format asks for must be there. */
function cleanInput(unit: ClassUnit, input: PracticeInput, submit: boolean) {
  const questionIds = (unit.questions ?? []).map((q) => q.id!).filter(Boolean)
  const answers = questionIds.map((id) => ({
    question: id,
    answer: (input.answers[id] ?? '').trim(),
  }))
  if (answers.some((a) => a.answer.length > MAX_ANSWER)) throw new PracticeError('invalid_input')
  const link = (input.link ?? '').trim()
  if (link && !validLink(link)) throw new PracticeError('invalid_input')
  if (submit) {
    const wantsText = unit.answerFormat !== 'link'
    const wantsLink = unit.answerFormat !== 'text'
    if (wantsText && answers.some((a) => !a.answer)) throw new PracticeError('incomplete')
    if (wantsLink && !link) throw new PracticeError('incomplete')
  }
  return { answers, link: link || null }
}

export type PracticeSaved = {
  submission: PracticeSubmission
  /** True when it had already been submitted (a repeated click): nothing changed. */
  alreadySubmitted: boolean
  /** True when this submit started a new study day (the first practice of the date). */
  newStudyDay: boolean
}

/**
 * Record today as a study day for the learner (their profile timezone, else the
 * batch's), once per date. Their user row is locked, so simultaneous submits in
 * different batches can't both create it. Returns whether a new day was added.
 */
async function recordStudyDay(
  req: PayloadRequest,
  learnerId: number,
  batchId: number,
  submissionId: number,
  now: Date,
): Promise<boolean> {
  await (await txDb(req)).execute(sql`select id from users where id = ${learnerId} for update`)
  const [learner, batch] = await Promise.all([
    req.payload.findByID({
      collection: 'users',
      id: learnerId,
      depth: 0,
      overrideAccess: true,
      req,
    }),
    req.payload.findByID({
      collection: 'batches',
      id: batchId,
      depth: 0,
      overrideAccess: true,
      req,
    }),
  ])
  const timezone = (learner as User).timezone || (batch as Batch).timezone || DEFAULT_TIMEZONE
  const date = todayIn(timezone, now)
  const { totalDocs } = await req.payload.count({
    collection: 'study-days',
    where: { learner: { equals: learnerId }, date: { equals: date } },
    overrideAccess: true,
    req,
  })
  if (totalDocs) return false
  await req.payload.create({
    collection: 'study-days',
    data: {
      learner: learnerId,
      date,
      timezone,
      firstActivityAt: now.toISOString(),
      submission: submissionId,
    },
    overrideAccess: true,
    req,
  })
  return true
}

/** A learner's study streak, with "today" in their profile timezone (else the given one). */
export async function learnerStreak(
  payload: Payload,
  learner: Pick<User, 'id' | 'timezone'>,
  now = new Date(),
  fallbackZone = DEFAULT_TIMEZONE,
): Promise<Streak> {
  const { docs } = await payload.find({
    collection: 'study-days',
    where: { learner: { equals: learner.id } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  return studyStreak(
    docs.map((d) => d.date),
    todayIn(learner.timezone || fallbackZone, now),
  )
}

/**
 * Save a draft or submit a unit. All of one learner's practice in a batch is
 * serialized on their enrollment row, so repeated or simultaneous submits
 * leave exactly one submission; a repeat of an accepted submit changes nothing.
 */
export async function savePractice(
  payload: Payload,
  userId: number,
  input: PracticeInput,
  { submit, now = new Date() }: { submit: boolean; now?: Date },
): Promise<PracticeSaved> {
  return withTransaction(payload, async (req) => {
    const enrollment = await ownEnrollment(payload, userId, input.reference, req)
    if (!enrollment) throw new PracticeError('not_found')
    await (
      await txDb(req)
    ).execute(sql`select id from enrollments where id = ${enrollment.id} for update`)
    const batchId = idOf(enrollment.batch)
    const units = await batchUnits(payload, idOf(enrollment.course), batchId, req)
    const found = units.find((u) => u.unit.id === input.unitId)
    if (!found) throw new PracticeError('not_found')
    if (new Date(found.window.opensAt) > now) throw new PracticeError('not_open')

    const { docs } = await payload.find({
      collection: 'practice-submissions',
      where: {
        unit: { equals: found.unit.id },
        learner: { equals: userId },
        batch: { equals: batchId },
      },
      depth: 0,
      limit: 1,
      overrideAccess: true,
      req,
    })
    const existing = (docs[0] as PracticeSubmission | undefined) ?? null
    if (submit && existing && ['submitted', 'accepted'].includes(existing.status))
      return { submission: existing, alreadySubmitted: true, newStudyDay: false }

    const status = nextPracticeStatus(
      (existing?.status as PracticeStatus | undefined) ?? 'draft',
      submit ? 'submit' : 'save',
    )
    if (!status) throw new PracticeError('locked')
    const { answers, link } = cleanInput(found.unit, input, submit)
    const at = now.toISOString()
    const data = {
      answers,
      link,
      status,
      ...(submit && {
        submittedAt: at,
        firstSubmittedAt: existing?.firstSubmittedAt ?? at,
        late: now > new Date(found.window.dueAt),
      }),
    }
    const submission = (
      existing
        ? await payload.update({
            collection: 'practice-submissions',
            id: existing.id,
            data,
            depth: 0,
            overrideAccess: true,
            req,
          })
        : await payload.create({
            collection: 'practice-submissions',
            data: {
              ...data,
              unit: found.unit.id,
              learner: userId,
              batch: batchId,
              course: idOf(enrollment.course),
            },
            depth: 0,
            overrideAccess: true,
            req,
          })
    ) as PracticeSubmission
    const newStudyDay = submit
      ? await recordStudyDay(req, userId, batchId, submission.id, now)
      : false
    return { submission, alreadySubmitted: false, newStudyDay }
  })
}

async function actorUser(payload: Payload, actorId: number, req?: PayloadRequest): Promise<User> {
  return (await payload.findByID({
    collection: 'users',
    id: actorId,
    depth: 0,
    overrideAccess: true,
    req,
  })) as User
}

/**
 * Review a submitted unit: accept it, or ask for changes (feedback required).
 * Only the batch's instructors and staff. The learner is emailed.
 */
export async function reviewPractice(
  payload: Payload,
  actorId: number,
  input: { submissionId: number; decision: 'accept' | 'request_changes'; feedback: string },
  now = new Date(),
): Promise<{ submission: PracticeSubmission; jobIds: (number | string)[] }> {
  const feedback = input.feedback.trim()
  if (feedback.length > MAX_FEEDBACK || (input.decision === 'request_changes' && !feedback))
    throw new PracticeError('invalid_input')
  return withTransaction(payload, async (req) => {
    const actor = await actorUser(payload, actorId, req)
    req.user = { ...actor, collection: 'users' }
    await (
      await txDb(req)
    ).execute(sql`select id from practice_submissions where id = ${input.submissionId} for update`)
    const current = (await payload
      .findByID({
        collection: 'practice-submissions',
        id: input.submissionId,
        depth: 0,
        overrideAccess: true,
        req,
      })
      .catch(() => null)) as PracticeSubmission | null
    if (!current) throw new PracticeError('not_found')
    if (!(await canManageBatch(payload, actor, idOf(current.batch))))
      throw new PracticeError('not_allowed')
    const status = nextPracticeStatus(current.status as PracticeStatus, input.decision)
    if (!status) throw new PracticeError('locked')
    const submission = (await payload.update({
      collection: 'practice-submissions',
      id: current.id,
      data: {
        status,
        reviewer: actor.id,
        reviewedAt: now.toISOString(),
        feedback: feedback || null,
      },
      depth: 0,
      overrideAccess: true,
      req,
    })) as PracticeSubmission
    const jobIds = [await queueEmail(req, 'practice.reviewed', submission.id)]
    return { submission, jobIds }
  })
}

/**
 * Staff correct a completion record (e.g. work done in class, or counted by
 * mistake), with an explanation. Recorded in the audit log.
 */
export async function correctCompletion(
  payload: Payload,
  actorId: number,
  input: { batchId: number; unitId: number; learnerId: number; complete: boolean; note: string },
  now = new Date(),
): Promise<PracticeSubmission> {
  const note = input.note.trim()
  if (note.length < 5 || note.length > 1000) throw new PracticeError('invalid_input')
  return withTransaction(payload, async (req) => {
    const actor = await actorUser(payload, actorId, req)
    if (!hasRole(actor, 'admin', 'staff')) throw new PracticeError('not_allowed')
    req.user = { ...actor, collection: 'users' }
    const { docs: enrollments } = await payload.find({
      collection: 'enrollments',
      where: {
        batch: { equals: input.batchId },
        student: { equals: input.learnerId },
        status: { in: LEARNING },
      },
      depth: 0,
      limit: 1,
      overrideAccess: true,
      req,
    })
    const enrollment = enrollments[0] as Enrollment | undefined
    if (!enrollment) throw new PracticeError('not_found')
    await (
      await txDb(req)
    ).execute(sql`select id from enrollments where id = ${enrollment.id} for update`)
    const units = await batchUnits(payload, idOf(enrollment.course), input.batchId, req)
    if (!units.some((u) => u.unit.id === input.unitId)) throw new PracticeError('not_found')
    const { docs } = await payload.find({
      collection: 'practice-submissions',
      where: {
        unit: { equals: input.unitId },
        learner: { equals: input.learnerId },
        batch: { equals: input.batchId },
      },
      depth: 0,
      limit: 1,
      overrideAccess: true,
      req,
    })
    const existing = docs[0] as PracticeSubmission | undefined
    const correction = {
      completionOverride: input.complete ? ('complete' as const) : ('incomplete' as const),
      completionNote: note,
      correctedBy: actor.id,
      correctedAt: now.toISOString(),
    }
    const submission = (
      existing
        ? await payload.update({
            collection: 'practice-submissions',
            id: existing.id,
            data: correction,
            depth: 0,
            overrideAccess: true,
            req,
          })
        : await payload.create({
            collection: 'practice-submissions',
            data: {
              ...correction,
              unit: input.unitId,
              learner: input.learnerId,
              batch: input.batchId,
              course: idOf(enrollment.course),
              status: 'draft',
            },
            depth: 0,
            overrideAccess: true,
            req,
          })
    ) as PracticeSubmission
    await audit({
      req,
      action: 'practice.completion_corrected',
      entity: { type: 'practice-submissions', id: submission.id },
      before: { completionOverride: existing?.completionOverride ?? null },
      after: { completionOverride: correction.completionOverride, note },
    })
    return submission
  })
}

/** One learner's practice in a batch, for the teaching area. */
export type LearnerPractice = {
  id: number
  name: string
  progress: CourseProgress | null
  /** Submitted work waiting for review. */
  pending: number
  /** When they last submitted anything. */
  lastActivity: string | null
  streak: Streak
  units: UnitView[]
}

/** Submitted work waiting for review, oldest first. */
export type WaitingReview = {
  submission: PracticeSubmission
  learner: string
  unit: ClassUnit
}

export type BatchPractice = {
  units: { unit: ClassUnit; opensAt: string; dueAt: string }[]
  learners: LearnerPractice[]
  waiting: WaitingReview[]
}

/** Practice across a batch, for its instructors and staff; null when they can't manage it. */
export async function batchPractice(
  payload: Payload,
  user: User,
  batch: Batch,
  now = new Date(),
): Promise<BatchPractice | null> {
  if (!(await canManageBatch(payload, user, batch.id))) return null
  const [units, enrollments, submissions] = await Promise.all([
    batchUnits(payload, idOf(batch.course), batch.id),
    payload.find({
      collection: 'enrollments',
      where: { batch: { equals: batch.id }, status: { in: LEARNING } },
      depth: 1,
      pagination: false,
      overrideAccess: true,
    }),
    payload.find({
      collection: 'practice-submissions',
      where: { batch: { equals: batch.id } },
      depth: 0,
      pagination: false,
      overrideAccess: true,
    }),
  ])
  const all = submissions.docs as PracticeSubmission[]
  const learnerIds = (enrollments.docs as Enrollment[]).map((e) => idOf(e.student))
  const { docs: days } = learnerIds.length
    ? await payload.find({
        collection: 'study-days',
        where: { learner: { in: learnerIds } },
        depth: 0,
        pagination: false,
        overrideAccess: true,
      })
    : { docs: [] }
  const collator = new Intl.Collator('en')
  const learners = (enrollments.docs as Enrollment[])
    .map((e) => e.student as User)
    .map((student): LearnerPractice => {
      const theirs = all.filter((s) => idOf(s.learner) === student.id)
      const view = overview(units, theirs, now)
      const submitted = theirs.map((s) => s.submittedAt).filter((d): d is string => !!d)
      return {
        id: student.id,
        name: student.name,
        progress: view.progress,
        pending: theirs.filter((s) => s.status === 'submitted').length,
        lastActivity: submitted.sort().at(-1) ?? null,
        streak: studyStreak(
          days.filter((d) => idOf(d.learner) === student.id).map((d) => d.date),
          todayIn(student.timezone || batch.timezone, now),
        ),
        units: view.units,
      }
    })
    .sort((a, b) => collator.compare(a.name, b.name))
  const names = new Map(learners.map((l) => [l.id, l.name]))
  const unitById = new Map(units.map((u) => [u.unit.id, u.unit]))
  const waiting = all
    .filter((s) => s.status === 'submitted' && unitById.has(idOf(s.unit)))
    .sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''))
    .map((s) => ({
      submission: s,
      learner: names.get(idOf(s.learner)) ?? '',
      unit: unitById.get(idOf(s.unit))!,
    }))
  return {
    units: units.map(({ unit, window }) => ({ unit, ...window })),
    learners,
    waiting,
  }
}

/** One submission for review, with its unit and learner; null when the user can't manage its batch. */
export async function submissionForReview(
  payload: Payload,
  user: User,
  submissionId: number,
): Promise<{
  submission: PracticeSubmission
  unit: ClassUnit
  learner: User
  batch: Batch
} | null> {
  if (!Number.isInteger(submissionId)) return null
  const submission = (await payload
    .findByID({
      collection: 'practice-submissions',
      id: submissionId,
      depth: 1,
      overrideAccess: true,
    })
    .catch(() => null)) as PracticeSubmission | null
  if (!submission) return null
  const batch = submission.batch as Batch
  if (!(await canManageBatch(payload, user, batch.id))) return null
  return {
    submission,
    unit: submission.unit as ClassUnit,
    learner: submission.learner as User,
    batch,
  }
}
