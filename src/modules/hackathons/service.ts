import { sql } from '@payloadcms/db-postgres'
import { APIError, type Payload, type PayloadRequest } from 'payload'

import { hasRole } from '@/access/roles'
import { txDb, withTransaction } from '@/lib/db'
import { sendSoon } from '@/lib/jobs'
import type { Course, Enrollment, Hackathon, HackathonEntry, User } from '@/payload-types'

import { audit } from '../audit/audit'
import { queueEmail } from '../notifications/queue'
import {
  ENTRY_STATUSES,
  type EntryStatus,
  type HackathonPhase,
  hackathonPhase,
  isEligible,
  MAX_SCORE,
  nextEntryStatus,
  weightedTotal,
} from './rules'

export type HackathonErrorCode =
  | 'not_found'
  | 'not_eligible'
  | 'not_open'
  | 'closed'
  | 'locked'
  | 'incomplete'
  | 'invalid_input'
  | 'not_allowed'
  | 'not_ready'

/** A hackathon action that can't go ahead. */
export class HackathonError extends Error {
  constructor(readonly code: HackathonErrorCode) {
    super(`Hackathon action refused: ${code}`)
    this.name = 'HackathonError'
  }
}

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)
const ids = (values: (number | { id: number })[] | null | undefined) => (values ?? []).map(idOf)
const MAX_ANSWER = 20_000
const validLink = (link: string) => /^https:\/\/\S+$/.test(link) && link.length <= 2000

/* ---------- Question changes after entries begin (collection hooks) ---------- */

type QuestionLike = {
  prompt?: string | null
  example?: string | null
  deliverable?: string | null
  referenceUrl?: string | null
}
const questionKey = (questions: QuestionLike[] | null | undefined) =>
  JSON.stringify(
    (questions ?? []).map((q) => [
      q.prompt ?? '',
      q.example ?? '',
      q.deliverable ?? '',
      q.referenceUrl ?? '',
    ]),
  )

async function entryCount(req: PayloadRequest, hackathonId: number) {
  const { totalDocs } = await req.payload.count({
    collection: 'hackathon-entries',
    where: { hackathon: { equals: hackathonId } },
    overrideAccess: true,
    req,
  })
  return totalDocs
}

/**
 * Before saving an event: once learners have joined, changing the questions
 * needs a new "what changed" note, which is emailed to them.
 */
export async function guardQuestionChanges({
  data,
  originalDoc,
  operation,
  req,
}: {
  data: Partial<Hackathon>
  originalDoc?: Hackathon
  operation: string
  req: PayloadRequest
}): Promise<Partial<Hackathon>> {
  if (operation !== 'update' || !originalDoc || data.questions === undefined) return data
  if (questionKey(data.questions) === questionKey(originalDoc.questions)) return data
  if (!(await entryCount(req, originalDoc.id))) return data
  const note = (data.questionsNote ?? '').trim()
  if (!note || note === (originalDoc.questionsNote ?? '').trim())
    throw new APIError(
      'Learners have already joined: explain what changed in "What changed" before saving new questions. They are emailed the note.',
      400,
      undefined,
      true,
    )
  return data
}

/** After saving an event whose questions changed: audit it and email everyone who joined. */
export async function notifyQuestionChanges({
  doc,
  previousDoc,
  operation,
  req,
}: {
  doc: Hackathon
  previousDoc?: Hackathon
  operation: string
  req: PayloadRequest
}): Promise<Hackathon> {
  if (operation !== 'update' || questionKey(doc.questions) === questionKey(previousDoc?.questions))
    return doc
  const { docs } = await req.payload.find({
    collection: 'hackathon-entries',
    where: { hackathon: { equals: doc.id } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  if (!docs.length) return doc
  await audit({
    req,
    action: 'hackathon.questions_changed',
    entity: { type: 'hackathons', id: doc.id },
    after: { note: doc.questionsNote ?? null },
  })
  const jobIds: (number | string)[] = []
  for (const entry of docs as HackathonEntry[])
    jobIds.push(
      await queueEmail(req, 'hackathon.corrected', doc.id, undefined, idOf(entry.learner)),
    )
  sendSoon(req.payload, jobIds)
  return doc
}

/* ---------- Learners ---------- */

/** The courses and batches a learner studies in (confirmed or completed enrollments). */
async function studiesIn(payload: Payload, userId: number, req?: PayloadRequest) {
  const { docs } = await payload.find({
    collection: 'enrollments',
    where: { student: { equals: userId }, status: { in: ['confirmed', 'completed'] } },
    sort: '-createdAt',
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const enrollments = docs as Enrollment[]
  return {
    enrollments,
    courseIds: enrollments.map((e) => idOf(e.course)),
    batchIds: enrollments.map((e) => idOf(e.batch)),
  }
}

const eligibilityOf = (event: Hackathon) => ({
  eligibility: event.eligibility,
  eligibleCourses: ids(event.eligibleCourses as (number | Course)[]),
  eligibleBatches: ids(event.eligibleBatches as (number | { id: number })[]),
})

/** Whether `user` may take part: a student whose enrollments meet the event's rule. */
export async function canTakePart(payload: Payload, user: User | null, event: Hackathon) {
  if (!user || user.role !== 'student') return false
  return isEligible(eligibilityOf(event), await studiesIn(payload, user.id))
}

/** The course a learner joined through: an eligible one, else their most recent. */
function joinedThrough(event: Hackathon, scope: Awaited<ReturnType<typeof studiesIn>>) {
  const rule = eligibilityOf(event)
  const match = scope.enrollments.find((e) =>
    rule.eligibility === 'courses'
      ? rule.eligibleCourses.includes(idOf(e.course))
      : rule.eligibility === 'batches'
        ? rule.eligibleBatches.includes(idOf(e.batch))
        : true,
  )
  return match ? idOf(match.course) : null
}

async function eventBySlug(payload: Payload, slug: string, req?: PayloadRequest) {
  const { docs } = await payload.find({
    collection: 'hackathons',
    where: { slug: { equals: slug }, status: { not_equals: 'draft' } },
    depth: 0,
    limit: 1,
    overrideAccess: true,
    req,
  })
  return (docs[0] as Hackathon | undefined) ?? null
}

async function entryOf(payload: Payload, eventId: number, userId: number, req?: PayloadRequest) {
  const { docs } = await payload.find({
    collection: 'hackathon-entries',
    where: { hackathon: { equals: eventId }, learner: { equals: userId } },
    depth: 0,
    limit: 1,
    overrideAccess: true,
    req,
  })
  return (docs[0] as HackathonEntry | undefined) ?? null
}

/**
 * Join an event (eligible students, before it closes). Joining twice returns
 * the same entry. The event's row is locked so simultaneous joins can't race.
 */
export async function joinHackathon(
  payload: Payload,
  userId: number,
  slug: string,
  now = new Date(),
): Promise<HackathonEntry> {
  return withTransaction(payload, async (req) => {
    const event = await eventBySlug(payload, slug, req)
    if (!event) throw new HackathonError('not_found')
    const phase = hackathonPhase(event, now)
    if (phase !== 'upcoming' && phase !== 'active') throw new HackathonError('closed')
    const user = (await payload.findByID({
      collection: 'users',
      id: userId,
      depth: 0,
      overrideAccess: true,
      req,
    })) as User
    if (user.role !== 'student') throw new HackathonError('not_eligible')
    const scope = await studiesIn(payload, userId, req)
    if (!isEligible(eligibilityOf(event), scope)) throw new HackathonError('not_eligible')
    await (
      await txDb(req)
    ).execute(sql`select id from hackathons where id = ${event.id} for update`)
    const existing = await entryOf(payload, event.id, userId, req)
    if (existing) return existing
    return (await payload.create({
      collection: 'hackathon-entries',
      data: {
        hackathon: event.id,
        learner: userId,
        course: joinedThrough(event, scope),
        status: 'joined',
        joinedAt: now.toISOString(),
      },
      depth: 0,
      overrideAccess: true,
      req,
    })) as HackathonEntry
  })
}

export type EntryInput = {
  slug: string
  /** Answer text by question id. */
  answers: Record<string, string>
  link?: string
  showName: boolean
}

export type EntrySaved = { entry: HackathonEntry; alreadySubmitted: boolean }

const sameWork = (
  entry: HackathonEntry,
  answers: { question: string; answer: string }[],
  link: string | null,
) =>
  JSON.stringify((entry.answers ?? []).map((a) => [a.question, a.answer ?? ''])) ===
    JSON.stringify(answers.map((a) => [a.question, a.answer])) && (entry.link ?? null) === link

/**
 * Save a draft or submit. The deadline is checked now, at saving time (a form
 * opened before closing can't submit after it). The entry row is locked, so
 * repeated clicks leave one entry; submitting the same work again changes nothing.
 */
export async function saveEntry(
  payload: Payload,
  userId: number,
  input: EntryInput,
  { submit, now = new Date() }: { submit: boolean; now?: Date },
): Promise<EntrySaved> {
  return withTransaction(payload, async (req) => {
    const event = await eventBySlug(payload, input.slug, req)
    if (!event) throw new HackathonError('not_found')
    const found = await entryOf(payload, event.id, userId, req)
    if (!found) throw new HackathonError('not_open')
    await (
      await txDb(req)
    ).execute(sql`select id from hackathon_entries where id = ${found.id} for update`)
    const entry = (await payload.findByID({
      collection: 'hackathon-entries',
      id: found.id,
      depth: 0,
      overrideAccess: true,
      req,
    })) as HackathonEntry
    const phase = hackathonPhase(event, now)
    if (phase === 'upcoming') throw new HackathonError('not_open')
    if (phase !== 'active') throw new HackathonError('closed')

    const questionIds = (event.questions ?? []).map((q) => q.id!).filter(Boolean)
    const answers = questionIds.map((id) => ({
      question: id,
      answer: (input.answers[id] ?? '').trim(),
    }))
    if (answers.some((a) => a.answer.length > MAX_ANSWER)) throw new HackathonError('invalid_input')
    const link = (input.link ?? '').trim() || null
    if (link && !validLink(link)) throw new HackathonError('invalid_input')

    const from = entry.status as EntryStatus
    if (submit && from === 'submitted' && sameWork(entry, answers, link))
      return { entry, alreadySubmitted: true }
    const status = nextEntryStatus(from, submit ? 'submit' : 'save', !!event.allowResubmission)
    if (!status) throw new HackathonError('locked')
    if (submit) {
      if (event.answerFormat !== 'link' && answers.some((a) => !a.answer))
        throw new HackathonError('incomplete')
      if (event.answerFormat !== 'text' && !link) throw new HackathonError('incomplete')
    }
    const at = now.toISOString()
    const saved = (await payload.update({
      collection: 'hackathon-entries',
      id: entry.id,
      data: {
        answers,
        link,
        status,
        showName: input.showName,
        ...(submit && {
          submittedAt: at,
          firstSubmittedAt: entry.firstSubmittedAt ?? at,
          submissionCount: (entry.submissionCount ?? 0) + 1,
        }),
      },
      depth: 0,
      overrideAccess: true,
      req,
    })) as HackathonEntry
    return { entry: saved, alreadySubmitted: false }
  })
}

/** Everything the event page needs for one visitor. */
export type HackathonPage = {
  event: Hackathon
  phase: HackathonPhase
  /** Signed-in student who meets the eligibility rule. */
  eligible: boolean
  entry: HackathonEntry | null
  /** Only for learners who joined, once the event is open (and for staff previewing). */
  questions: Hackathon['questions'] | null
  /** The learner's own review, once results are published. */
  ownResult: {
    feedback: string | null
    total: number | null
    rank: number | null
    award: string | null
  } | null
  preview: boolean
}

/**
 * An event page for a visitor (`user` may be null). Staff may preview drafts.
 * Questions stay hidden until the learner has joined and the event is open.
 */
export async function getHackathonPage(
  payload: Payload,
  slug: string,
  user: User | null,
  now = new Date(),
): Promise<HackathonPage | null> {
  const staff = hasRole(user, 'admin', 'staff')
  const { docs } = await payload.find({
    collection: 'hackathons',
    where: staff
      ? { slug: { equals: slug } }
      : { slug: { equals: slug }, status: { not_equals: 'draft' } },
    depth: 1,
    limit: 1,
    overrideAccess: true,
  })
  const event = docs[0] as Hackathon | undefined
  if (!event) return null
  const phase = hackathonPhase(event, now)
  const entry = user ? await entryOf(payload, event.id, user.id) : null
  const eligible = await canTakePart(payload, user, event)
  const showQuestions = staff || (!!entry && phase !== 'upcoming')
  return {
    event: { ...event, questions: null, questionsNote: null, reviewers: null },
    phase,
    eligible,
    entry,
    questions: showQuestions ? (event.questions ?? []) : null,
    ownResult:
      entry && event.resultsPublishedAt
        ? {
            feedback: entry.feedback ?? null,
            total: entry.totalScore ?? null,
            rank: entry.rank ?? null,
            award: entry.award ?? null,
          }
        : null,
    preview: event.status === 'draft',
  }
}

/* ---------- Reviewers and staff ---------- */

const isStaff = (user: User) => hasRole(user, 'admin', 'staff')
const reviews = (event: Hackathon, user: User) =>
  isStaff(user) || ids(event.reviewers as (number | User)[]).includes(user.id)

/** Events a user judges (staff: every published event). */
export async function reviewableHackathons(payload: Payload, user: User, now = new Date()) {
  const { docs } = await payload.find({
    collection: 'hackathons',
    where: isStaff(user)
      ? { status: { not_equals: 'draft' } }
      : { status: { not_equals: 'draft' }, reviewers: { equals: user.id } },
    sort: '-closesAt',
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  return (docs as Hackathon[]).map((event) => ({ event, phase: hackathonPhase(event, now) }))
}

export type EntryRow = {
  entry: HackathonEntry
  learner: { id: number; name: string }
}

/** One event's entries for its reviewers and staff, searchable by learner name and filterable by status. */
export async function hackathonForReview(
  payload: Payload,
  user: User,
  slug: string,
  filters: { q?: string; status?: string } = {},
  now = new Date(),
): Promise<{ event: Hackathon; phase: HackathonPhase; entries: EntryRow[] } | null> {
  const event = await eventBySlug(payload, slug)
  if (!event || !reviews(event, user)) return null
  const { docs } = await payload.find({
    collection: 'hackathon-entries',
    where: {
      hackathon: { equals: event.id },
      ...(ENTRY_STATUSES.includes(filters.status as EntryStatus) && {
        status: { equals: filters.status },
      }),
    },
    depth: 1,
    pagination: false,
    overrideAccess: true,
  })
  const q = (filters.q ?? '').trim().toLowerCase()
  const collator = new Intl.Collator('en')
  const entries = (docs as HackathonEntry[])
    .map((entry) => ({
      entry,
      learner: { id: (entry.learner as User).id, name: (entry.learner as User).name },
    }))
    .filter((row) => !q || row.learner.name.toLowerCase().includes(q))
    .sort(
      (a, b) =>
        (a.entry.rank ?? Infinity) - (b.entry.rank ?? Infinity) ||
        (b.entry.totalScore ?? -1) - (a.entry.totalScore ?? -1) ||
        collator.compare(a.learner.name, b.learner.name),
    )
  return { event, phase: hackathonPhase(event, now), entries }
}

/** One entry for review, or null when the user doesn't judge its event. */
export async function entryForReview(
  payload: Payload,
  user: User,
  entryId: number,
  now = new Date(),
): Promise<{
  event: Hackathon
  phase: HackathonPhase
  entry: HackathonEntry
  learner: User
} | null> {
  if (!Number.isInteger(entryId)) return null
  const entry = (await payload
    .findByID({ collection: 'hackathon-entries', id: entryId, depth: 1, overrideAccess: true })
    .catch(() => null)) as HackathonEntry | null
  if (!entry) return null
  const event = (await payload.findByID({
    collection: 'hackathons',
    id: idOf(entry.hackathon),
    depth: 0,
    overrideAccess: true,
  })) as Hackathon
  if (!reviews(event, user)) return null
  return { event, phase: hackathonPhase(event, now), entry, learner: entry.learner as User }
}

async function actorUser(payload: Payload, actorId: number, req: PayloadRequest): Promise<User> {
  const user = (await payload.findByID({
    collection: 'users',
    id: actorId,
    depth: 0,
    overrideAccess: true,
    req,
  })) as User
  req.user = { ...user, collection: 'users' }
  return user
}

/** Lock an entry and load it with its event. */
async function lockedEntry(req: PayloadRequest, entryId: number) {
  await (
    await txDb(req)
  ).execute(sql`select id from hackathon_entries where id = ${entryId} for update`)
  const entry = (await req.payload
    .findByID({ collection: 'hackathon-entries', id: entryId, depth: 0, overrideAccess: true, req })
    .catch(() => null)) as HackathonEntry | null
  if (!entry) throw new HackathonError('not_found')
  const event = (await req.payload.findByID({
    collection: 'hackathons',
    id: idOf(entry.hackathon),
    depth: 0,
    overrideAccess: true,
    req,
  })) as Hackathon
  return { entry, event }
}

/**
 * Score a submitted entry on every published criterion (0–10) with feedback,
 * after the deadline. Assigned reviewers and staff only; re-scoring is allowed
 * until results are published.
 */
export async function scoreEntry(
  payload: Payload,
  actorId: number,
  input: { entryId: number; scores: Record<string, number>; feedback: string },
  now = new Date(),
): Promise<HackathonEntry> {
  const feedback = input.feedback.trim()
  if (feedback.length > 5000) throw new HackathonError('invalid_input')
  return withTransaction(payload, async (req) => {
    const actor = await actorUser(payload, actorId, req)
    const { entry, event } = await lockedEntry(req, input.entryId)
    if (!reviews(event, actor)) throw new HackathonError('not_allowed')
    if (hackathonPhase(event, now) !== 'review') throw new HackathonError('not_ready')
    const status = nextEntryStatus(entry.status as EntryStatus, 'review', false)
    if (!status) throw new HackathonError('not_ready')
    const criteria = (event.criteria ?? []).map((c) => ({ name: c.name, weight: c.weight }))
    const scores = criteria.map((c) => ({ criterion: c.name, score: input.scores[c.name] }))
    if (scores.some((s) => !Number.isInteger(s.score) || s.score! < 0 || s.score! > MAX_SCORE))
      throw new HackathonError('invalid_input')
    return (await payload.update({
      collection: 'hackathon-entries',
      id: entry.id,
      data: {
        status,
        scores: scores as { criterion: string; score: number }[],
        totalScore: weightedTotal(criteria, input.scores),
        feedback: feedback || null,
        reviewer: actor.id,
        reviewedAt: now.toISOString(),
      },
      depth: 0,
      overrideAccess: true,
      req,
    })) as HackathonEntry
  })
}

/**
 * Staff: set (or clear) an entry's rank, award and published summary. Before
 * results are out this is a draft of the results; afterwards it's a correction,
 * which needs a note, is audited and emails the learner.
 */
export async function setResult(
  payload: Payload,
  actorId: number,
  input: { entryId: number; rank: number | null; award: string; summary: string; note: string },
): Promise<{ entry: HackathonEntry; jobIds: (number | string)[] }> {
  const award = input.award.trim()
  const summary = input.summary.trim()
  const note = input.note.trim()
  if (
    (input.rank !== null && (!Number.isInteger(input.rank) || input.rank < 1)) ||
    award.length > 60 ||
    summary.length > 600
  )
    throw new HackathonError('invalid_input')
  return withTransaction(payload, async (req) => {
    const actor = await actorUser(payload, actorId, req)
    if (!isStaff(actor)) throw new HackathonError('not_allowed')
    const { entry, event } = await lockedEntry(req, input.entryId)
    if (input.rank !== null && entry.status !== 'reviewed') throw new HackathonError('not_ready')
    const correction = !!event.resultsPublishedAt
    if (correction && note.length < 5) throw new HackathonError('invalid_input')
    const updated = (await payload.update({
      collection: 'hackathon-entries',
      id: entry.id,
      data: {
        rank: input.rank,
        award: award || null,
        publicSummary: summary || null,
        ...(correction && { resultCorrectionNote: note }),
      },
      depth: 0,
      overrideAccess: true,
      req,
    })) as HackathonEntry
    const jobIds: (number | string)[] = []
    if (correction) {
      await audit({
        req,
        action: 'hackathon.result_corrected',
        entity: { type: 'hackathon-entries', id: entry.id },
        before: { rank: entry.rank ?? null, award: entry.award ?? null },
        after: { rank: updated.rank ?? null, award: updated.award ?? null, note },
      })
      jobIds.push(await queueEmail(req, 'hackathon.resultCorrected', entry.id))
    }
    return { entry: updated, jobIds }
  })
}

/**
 * Staff: publish an event's results once it has closed. Every ranked entry
 * must be reviewed and have a summary. Everyone who submitted is emailed.
 */
export async function publishResults(
  payload: Payload,
  actorId: number,
  hackathonId: number,
  now = new Date(),
): Promise<{ event: Hackathon; jobIds: (number | string)[] }> {
  return withTransaction(payload, async (req) => {
    const actor = await actorUser(payload, actorId, req)
    if (!isStaff(actor)) throw new HackathonError('not_allowed')
    await (
      await txDb(req)
    ).execute(sql`select id from hackathons where id = ${hackathonId} for update`)
    const event = (await payload
      .findByID({ collection: 'hackathons', id: hackathonId, depth: 0, overrideAccess: true, req })
      .catch(() => null)) as Hackathon | null
    if (!event) throw new HackathonError('not_found')
    if (hackathonPhase(event, now) !== 'review') throw new HackathonError('not_ready')
    const { docs } = await payload.find({
      collection: 'hackathon-entries',
      where: { hackathon: { equals: hackathonId } },
      depth: 0,
      pagination: false,
      overrideAccess: true,
      req,
    })
    const entries = docs as HackathonEntry[]
    const ranked = entries.filter((e) => e.rank)
    if (!ranked.length || ranked.some((e) => e.status !== 'reviewed' || !e.publicSummary))
      throw new HackathonError('not_ready')
    const published = (await payload.update({
      collection: 'hackathons',
      id: hackathonId,
      data: { resultsPublishedAt: now.toISOString() },
      depth: 0,
      overrideAccess: true,
      req,
    })) as Hackathon
    await audit({
      req,
      action: 'hackathon.results_published',
      entity: { type: 'hackathons', id: hackathonId },
      after: { winners: ranked.length },
    })
    const jobIds: (number | string)[] = []
    for (const entry of entries.filter((e) => e.firstSubmittedAt))
      jobIds.push(await queueEmail(req, 'hackathon.results', entry.id))
    return { event: published, jobIds }
  })
}

/** Upcoming and open events a learner can take part in (or already joined), with their entry status. */
export async function hackathonsFor(
  payload: Payload,
  user: User,
  now = new Date(),
): Promise<{ event: Hackathon; phase: HackathonPhase; status: EntryStatus | null }[]> {
  if (user.role !== 'student') return []
  const { docs } = await payload.find({
    collection: 'hackathons',
    where: { status: { equals: 'published' }, closesAt: { greater_than: now.toISOString() } },
    sort: 'closesAt',
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  const events = docs as Hackathon[]
  if (!events.length) return []
  const [scope, { docs: entries }] = await Promise.all([
    studiesIn(payload, user.id),
    payload.find({
      collection: 'hackathon-entries',
      where: { learner: { equals: user.id }, hackathon: { in: events.map((e) => e.id) } },
      depth: 0,
      pagination: false,
      overrideAccess: true,
    }),
  ])
  const statusOf = new Map(
    (entries as HackathonEntry[]).map((e) => [idOf(e.hackathon), e.status as EntryStatus]),
  )
  return events
    .filter((event) => statusOf.has(event.id) || isEligible(eligibilityOf(event), scope))
    .map((event) => ({
      event,
      phase: hackathonPhase(event, now),
      status: statusOf.get(event.id) ?? null,
    }))
}
