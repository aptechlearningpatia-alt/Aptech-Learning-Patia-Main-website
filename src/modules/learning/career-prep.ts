import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { txDb, withTransaction } from '@/lib/db'
import type { Batch, CareerPrepItem, Enrollment, User } from '@/payload-types'

import { audit } from '../audit/audit'
import {
  CAREER_PREP_ITEMS,
  careerPrepPercent,
  type CareerPrepState,
  careerPrepUpdate,
  nextCareerPrep,
  type PrepItem,
  type PrepStatus,
  sameCareerPrep,
} from './rules'
import { canManageBatch } from './teaching'

export type CareerPrepErrorCode = 'not_allowed' | 'not_found' | 'invalid_input'

/** A tracker update that can't go ahead. */
export class CareerPrepError extends Error {
  constructor(readonly code: CareerPrepErrorCode) {
    super(`Career preparation update refused: ${code}`)
    this.name = 'CareerPrepError'
  }
}

/** One item as learners and mentors see it: no ids of the people involved, only the writer's name. */
export type CareerPrepView = {
  item: PrepItem
  status: PrepStatus
  count: number | null
  goal: number | null
  /** 0–100, for the bar (careerPrepPercent). */
  percent: number
  note: string | null
  changedByName: string | null
  /** ISO instant; null = nobody has updated this item yet. */
  changedAt: string | null
}

/** One learner of a batch with their tracker. Name only: never contact details. */
export type LearnerCareerPrep = {
  id: number
  name: string
  items: CareerPrepView[]
  /** The latest change to any item, or null. */
  lastChangedAt: string | null
}

/** An update as it arrives (form strings are fine: the rules' schema parses them). */
export type CareerPrepChange = {
  batchId: number
  learnerId: number
  item: unknown
  status?: unknown
  count?: unknown
  goal?: unknown
  note?: unknown
}

/** Enrolments whose learners have a tracker their mentors may update. */
const IN_BATCH = ['confirmed', 'completed']

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)

/** The four items in order; an item nobody has updated reads "not started". */
function toViews(rows: CareerPrepItem[]): CareerPrepView[] {
  return CAREER_PREP_ITEMS.map((item): CareerPrepView => {
    const row = rows.find((r) => r.item === item)
    if (!row)
      return {
        item,
        status: 'not_started',
        count: null,
        goal: null,
        percent: 0,
        note: null,
        changedByName: null,
        changedAt: null,
      }
    const state = { status: row.status, count: row.count ?? null, goal: row.goal ?? null }
    return {
      item,
      ...state,
      percent: careerPrepPercent(item, state),
      note: row.note ?? null,
      changedByName: row.changedByName ?? null,
      changedAt: row.changedAt,
    }
  })
}

/** The newest change among a learner's items, or null. */
const lastChanged = (items: CareerPrepView[]): string | null =>
  items.reduce<string | null>(
    (latest, v) => (v.changedAt && (!latest || v.changedAt > latest) ? v.changedAt : latest),
    null,
  )

/**
 * The signed-in learner's own career preparation, for their dashboard. Read
 * with access control on (a learner only ever gets their own rows); never cached.
 */
export async function careerPrepFor(payload: Payload, user: User): Promise<CareerPrepView[]> {
  const { docs } = await payload.find({
    collection: 'career-prep-items',
    where: { learner: { equals: user.id } },
    depth: 0,
    pagination: false,
    user,
    overrideAccess: false,
  })
  return toViews(docs as CareerPrepItem[])
}

/**
 * Every learner of a batch (confirmed or completed enrolments) with their
 * tracker, sorted by name — or null when `user` doesn't manage the batch
 * (staff manage every batch, instructors the ones they teach).
 */
export async function careerPrepForBatch(
  payload: Payload,
  user: User,
  batch: Pick<Batch, 'id'>,
): Promise<LearnerCareerPrep[] | null> {
  if (!(await canManageBatch(payload, user, batch.id))) return null
  const { docs: enrollments } = await payload.find({
    collection: 'enrollments',
    where: { batch: { equals: batch.id }, status: { in: IN_BATCH } },
    depth: 1,
    pagination: false,
    overrideAccess: true,
  })
  const learners = new Map<number, User>()
  for (const e of enrollments as Enrollment[]) {
    const student = e.student
    if (typeof student === 'object' && student) learners.set(student.id, student)
  }
  if (!learners.size) return []
  const { docs: rows } = await payload.find({
    collection: 'career-prep-items',
    where: { learner: { in: [...learners.keys()] } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  const collator = new Intl.Collator('en')
  return [...learners.values()]
    .map((learner) => {
      const items = toViews(
        (rows as CareerPrepItem[]).filter((r) => idOf(r.learner) === learner.id),
      )
      return { id: learner.id, name: learner.name, items, lastChangedAt: lastChanged(items) }
    })
    .sort((a, b) => collator.compare(a.name, b.name))
}

/**
 * One learner's tracker for the teaching area or the admin panel — or null
 * unless `user` manages the batch and the learner has a confirmed or
 * completed enrolment in it.
 */
export async function careerPrepForLearner(
  payload: Payload,
  user: User,
  batch: Pick<Batch, 'id'>,
  learnerId: number,
): Promise<LearnerCareerPrep | null> {
  if (!Number.isInteger(learnerId)) return null
  if (!(await canManageBatch(payload, user, batch.id))) return null
  const { docs } = await payload.find({
    collection: 'enrollments',
    where: {
      batch: { equals: batch.id },
      student: { equals: learnerId },
      status: { in: IN_BATCH },
    },
    depth: 1,
    limit: 1,
    overrideAccess: true,
  })
  const student = (docs[0] as Enrollment | undefined)?.student
  if (!student || typeof student !== 'object') return null
  const { docs: rows } = await payload.find({
    collection: 'career-prep-items',
    where: { learner: { equals: learnerId } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  const items = toViews(rows as CareerPrepItem[])
  return { id: student.id, name: student.name, items, lastChangedAt: lastChanged(items) }
}

/**
 * Update one item of a learner's tracker as `actorId`: staff for a learner in
 * any batch, a mentor for learners in a batch they teach (confirmed or
 * completed enrolments only). Writes for one learner queue up on their user
 * row, so two first saves can't both create a row. Every change is audited;
 * saving without a change writes nothing.
 */
export async function updateCareerPrep(
  payload: Payload,
  actorId: number,
  change: CareerPrepChange,
  now = new Date(),
): Promise<{ doc: CareerPrepItem; changed: boolean }> {
  const parsed = careerPrepUpdate.safeParse({
    item: change.item,
    status: change.status,
    count: change.count,
    goal: change.goal,
    note: change.note,
  })
  if (!parsed.success || !Number.isInteger(change.batchId) || !Number.isInteger(change.learnerId))
    throw new CareerPrepError('invalid_input')
  const item = parsed.data.item
  const next = nextCareerPrep(parsed.data)
  return withTransaction(payload, async (req) => {
    const actor = (await payload
      .findByID({ collection: 'users', id: actorId, depth: 0, overrideAccess: true, req })
      .catch(() => null)) as User | null
    if (!actor || !(await canManageBatch(payload, actor, change.batchId)))
      throw new CareerPrepError('not_allowed')
    req.user = { ...actor, collection: 'users' }
    const { totalDocs } = await payload.count({
      collection: 'enrollments',
      where: {
        batch: { equals: change.batchId },
        student: { equals: change.learnerId },
        status: { in: IN_BATCH },
      },
      overrideAccess: true,
      req,
    })
    if (!totalDocs) throw new CareerPrepError('not_found')
    // Every tracker write for this learner waits here, so two first saves leave one row.
    await (
      await txDb(req)
    ).execute(sql`select id from users where id = ${change.learnerId} for update`)
    const { docs } = await payload.find({
      collection: 'career-prep-items',
      where: { learner: { equals: change.learnerId }, item: { equals: item } },
      depth: 0,
      limit: 1,
      overrideAccess: true,
      req,
    })
    const existing = (docs[0] as CareerPrepItem | undefined) ?? null
    const before: CareerPrepState | null = existing && {
      status: existing.status,
      count: existing.count ?? null,
      goal: existing.goal ?? null,
      note: existing.note ?? null,
    }
    if (existing && before && sameCareerPrep(before, next)) return { doc: existing, changed: false }
    const data = {
      ...next,
      changedBy: actor.id,
      changedByName: actor.name,
      changedAt: now.toISOString(),
    }
    const doc = (
      existing
        ? await payload.update({
            collection: 'career-prep-items',
            id: existing.id,
            data,
            depth: 0,
            overrideAccess: true,
            req,
          })
        : await payload.create({
            collection: 'career-prep-items',
            data: { ...data, learner: change.learnerId, item },
            depth: 0,
            overrideAccess: true,
            req,
          })
    ) as CareerPrepItem
    await audit({
      req,
      action: 'career_prep.updated',
      entity: { type: 'career-prep-items', id: doc.id },
      before: before && { item, ...before },
      after: { learner: change.learnerId, item, ...next },
    })
    return { doc, changed: true }
  })
}
