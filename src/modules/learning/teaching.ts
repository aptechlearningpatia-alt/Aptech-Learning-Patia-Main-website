import {
  createLocalReq,
  type File as PayloadFile,
  type Payload,
  type PayloadRequest,
} from 'payload'

import { teachingScope } from '@/access/instructor'
import { hasRole } from '@/access/roles'
import { withTransaction } from '@/lib/db'
import { isISODate, isTimeOfDay, zonedTimeToUtc } from '@/lib/time'
import type { CareerAim } from '@/modules/accounts/profile-rules'
import type { Announcement, Batch, ClassSession, Course, Material, User } from '@/payload-types'

import { classNumbers, joinWindow } from './rules'

export type TeachingErrorCode = 'not_allowed' | 'not_found' | 'invalid_input' | 'in_past'

/** A teaching action that can't go ahead. */
export class TeachingError extends Error {
  constructor(readonly code: TeachingErrorCode) {
    super(`Teaching action refused: ${code}`)
    this.name = 'TeachingError'
  }
}

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)
const isStaff = (user: PayloadRequest['user']) => hasRole(user, 'admin', 'staff')

/** Batches this user manages: every current batch for staff, assigned ones for instructors. */
async function manageableBatchIds(req: PayloadRequest): Promise<number[] | 'all'> {
  if (isStaff(req.user)) return 'all'
  return (await teachingScope(req)).batchIds
}

/** A request acting as `user`, for reading their teaching scope. */
const readerReq = (payload: Payload, user: User) =>
  createLocalReq({ user: { ...user, collection: 'users' } }, payload)

/** Whether `user` may manage a batch: staff any batch, instructors the ones they teach. */
export async function canManageBatch(
  payload: Payload,
  user: User,
  batchId: number,
): Promise<boolean> {
  const allowed = await manageableBatchIds(await readerReq(payload, user))
  return allowed === 'all' || allowed.includes(batchId)
}

/** Run a write as `actorId`, after checking they may manage the batch. */
async function asTeacher<T>(
  payload: Payload,
  actorId: number,
  batchId: number,
  work: (req: PayloadRequest) => Promise<T>,
): Promise<T> {
  return withTransaction(payload, async (req) => {
    const actor = await payload.findByID({
      collection: 'users',
      id: actorId,
      overrideAccess: true,
      req,
    })
    req.user = { ...actor, collection: 'users' }
    const allowed = await manageableBatchIds(req)
    if (allowed !== 'all' && !allowed.includes(batchId)) throw new TeachingError('not_allowed')
    return work(req)
  })
}

/** One batch on the instructor's list. */
export type TeachingCard = {
  batch: Batch
  course: Course
  students: number
  next: ClassSession | null
}

/** The batches a user teaches (staff: every batch that is running or about to). */
export async function teachingBatches(payload: Payload, user: User): Promise<TeachingCard[]> {
  const req = await readerReq(payload, user)
  const allowed = await manageableBatchIds(req)
  if (allowed !== 'all' && !allowed.length) return []
  const { docs: batches } = await payload.find({
    collection: 'batches',
    where: {
      ...(allowed === 'all' ? {} : { id: { in: allowed } }),
      status: { in: ['scheduled', 'open', 'closed', 'in_progress', 'completed'] },
    },
    sort: 'startDate',
    depth: 1,
    pagination: false,
    overrideAccess: true,
  })
  const now = new Date().toISOString()
  return Promise.all(
    batches.map(async (batch) => {
      const [students, next] = await Promise.all([
        payload.count({
          collection: 'enrollments',
          where: { batch: { equals: batch.id }, status: { in: ['confirmed', 'completed'] } },
          overrideAccess: true,
        }),
        payload.find({
          collection: 'class-sessions',
          where: {
            batch: { equals: batch.id },
            status: { not_equals: 'cancelled' },
            endsAt: { greater_than: now },
          },
          sort: 'startsAt',
          limit: 1,
          depth: 0,
          overrideAccess: true,
        }),
      ])
      return {
        batch: batch as Batch,
        course: batch.course as Course,
        students: students.totalDocs,
        next: (next.docs[0] as ClassSession | undefined) ?? null,
      }
    }),
  )
}

/** What an instructor may know about a learner: enough to pitch the class, no contact details. */
export type StudentSummary = {
  id: number
  name: string
  /** How they like to be addressed (M28 profile). */
  preferredName: string | null
  timezone: string | null
  currentWork: string | null
  aim: CareerAim | null
  roles: string[]
  goals: string | null
  skills: string | null
}

export type TeachingSpace = {
  batch: Batch
  course: Course
  sessions: (ClassSession & { join: ReturnType<typeof joinWindow>; number: number | null })[]
  students: StudentSummary[]
  announcements: Announcement[]
  materials: Material[]
}

/** One batch the user teaches, by code — or null when it isn't theirs. */
export async function teachingBatch(
  payload: Payload,
  user: User,
  code: string,
  now = new Date(),
): Promise<TeachingSpace | null> {
  const { docs } = await payload.find({
    collection: 'batches',
    where: { code: { equals: code.toUpperCase() } },
    depth: 1,
    limit: 1,
    overrideAccess: true,
  })
  const batch = docs[0] as Batch | undefined
  if (!batch) return null
  const req = await readerReq(payload, user)
  const allowed = await manageableBatchIds(req)
  if (allowed !== 'all' && !allowed.includes(batch.id)) return null

  const [sessions, enrollments, announcements, materials] = await Promise.all([
    payload.find({
      collection: 'class-sessions',
      where: { batch: { equals: batch.id } },
      sort: 'startsAt',
      depth: 0,
      pagination: false,
      overrideAccess: true,
    }),
    payload.find({
      collection: 'enrollments',
      where: { batch: { equals: batch.id }, status: { in: ['confirmed', 'completed'] } },
      depth: 1,
      pagination: false,
      overrideAccess: true,
    }),
    payload.find({
      collection: 'announcements',
      where: { batch: { equals: batch.id } },
      sort: '-createdAt',
      depth: 0,
      limit: 50,
      overrideAccess: true,
    }),
    payload.find({
      collection: 'materials',
      where: {
        or: [
          { batch: { equals: batch.id } },
          { and: [{ course: { equals: idOf(batch.course) } }, { batch: { exists: false } }] },
        ],
      },
      sort: 'sortOrder',
      depth: 0,
      pagination: false,
      overrideAccess: true,
    }),
  ])
  const numbers = classNumbers(sessions.docs)
  const collator = new Intl.Collator('en')
  return {
    batch,
    course: batch.course as Course,
    sessions: sessions.docs.map((s) => ({
      ...s,
      join: joinWindow(s, now),
      number: numbers.get(s.id) ?? null,
    })),
    students: enrollments.docs
      .map((e) => e.student as User)
      .map((s) => ({
        id: s.id,
        name: s.name,
        preferredName: s.preferredName?.trim() || null,
        timezone: s.timezone ?? null,
        currentWork: s.background?.currentWork ?? null,
        aim: s.careerGoal?.aim ?? null,
        roles: s.careerGoal?.roles ?? [],
        goals: s.background?.goals ?? null,
        skills: s.background?.skills ?? null,
      }))
      .sort((a, b) => collator.compare(a.name, b.name)),
    announcements: announcements.docs,
    materials: materials.docs,
  }
}

/** Post an announcement to a batch; it's emailed to the learners right away. */
export async function postAnnouncement(
  payload: Payload,
  actorId: number,
  input: { batchId: number; title: string; body: string },
): Promise<Announcement> {
  const title = input.title.trim()
  const body = input.body.trim()
  if (!title || title.length > 140 || !body || body.length > 5000)
    throw new TeachingError('invalid_input')
  return asTeacher(payload, actorId, input.batchId, (req) =>
    payload.create({
      collection: 'announcements',
      data: { batch: input.batchId, title, body, status: 'published' },
      overrideAccess: true,
      req,
    }),
  )
}

/** Share a file or a link with one batch, under a syllabus module. */
export async function addMaterial(
  payload: Payload,
  actorId: number,
  input: {
    batchId: number
    title: string
    module?: string
    kind: 'file' | 'link'
    url?: string
    file?: PayloadFile
  },
): Promise<Material> {
  const title = input.title.trim()
  const url = input.url?.trim()
  if (!title || title.length > 140) throw new TeachingError('invalid_input')
  if (input.kind === 'link' && !(url && /^https:\/\/\S+$/.test(url)))
    throw new TeachingError('invalid_input')
  if (input.kind === 'file' && !input.file) throw new TeachingError('invalid_input')
  return asTeacher(payload, actorId, input.batchId, async (req) => {
    const batch = await payload.findByID({
      collection: 'batches',
      id: input.batchId,
      depth: 0,
      overrideAccess: true,
      req,
    })
    const document =
      input.kind === 'file'
        ? await payload.create({
            collection: 'documents',
            data: { description: `Material for ${batch.code}: ${title}` },
            file: input.file,
            overrideAccess: true,
            req,
          })
        : null
    return payload.create({
      collection: 'materials',
      data: {
        course: idOf(batch.course),
        batch: batch.id,
        title,
        module: input.module?.trim() || null,
        kind: input.kind,
        file: document?.id,
        url: input.kind === 'link' ? url : null,
        status: 'published',
      },
      overrideAccess: true,
      req,
    })
  })
}

async function sessionFor(payload: Payload, sessionId: number): Promise<ClassSession> {
  const session = (await payload
    .findByID({ collection: 'class-sessions', id: sessionId, depth: 0, overrideAccess: true })
    .catch(() => null)) as ClassSession | null
  if (!session) throw new TeachingError('not_found')
  return session
}

/** Move a class to a new date and time (batch timezone), keeping its length. Learners are emailed. */
export async function rescheduleSession(
  payload: Payload,
  actorId: number,
  input: { sessionId: number; date: string; time: string; reason?: string; now?: Date },
): Promise<ClassSession> {
  const session = await sessionFor(payload, input.sessionId)
  if (!isISODate(input.date) || !isTimeOfDay(input.time)) throw new TeachingError('invalid_input')
  const batchId = idOf(session.batch)
  return asTeacher(payload, actorId, batchId, async (req) => {
    const batch = await payload.findByID({
      collection: 'batches',
      id: batchId,
      depth: 0,
      overrideAccess: true,
      req,
    })
    const start = zonedTimeToUtc(input.date, input.time, batch.timezone)
    if (start <= (input.now ?? new Date())) throw new TeachingError('in_past')
    const length = new Date(session.endsAt).getTime() - new Date(session.startsAt).getTime()
    return payload.update({
      collection: 'class-sessions',
      id: session.id,
      data: {
        startsAt: start.toISOString(),
        endsAt: new Date(start.getTime() + length).toISOString(),
        changeReason: input.reason?.trim().slice(0, 300) || null,
        ...(session.status === 'cancelled' && { status: 'rescheduled' as const }),
      },
      overrideAccess: true,
      req,
    })
  })
}

/** Cancel an upcoming class. Learners are emailed with the reason. */
export async function cancelSession(
  payload: Payload,
  actorId: number,
  input: { sessionId: number; reason: string; now?: Date },
): Promise<ClassSession> {
  const session = await sessionFor(payload, input.sessionId)
  const reason = input.reason.trim()
  if (!reason) throw new TeachingError('invalid_input')
  if (new Date(session.startsAt) <= (input.now ?? new Date())) throw new TeachingError('in_past')
  return asTeacher(payload, actorId, idOf(session.batch), (req) =>
    payload.update({
      collection: 'class-sessions',
      id: session.id,
      data: { status: 'cancelled', changeReason: reason.slice(0, 300) },
      overrideAccess: true,
      req,
    }),
  )
}

/** Set what a class will cover; shown to learners in their schedule. */
export async function setSessionTopic(
  payload: Payload,
  actorId: number,
  input: { sessionId: number; topic: string },
): Promise<ClassSession> {
  const session = await sessionFor(payload, input.sessionId)
  const topic = input.topic.trim()
  if (topic.length > 200) throw new TeachingError('invalid_input')
  return asTeacher(payload, actorId, idOf(session.batch), (req) =>
    payload.update({
      collection: 'class-sessions',
      id: session.id,
      data: { topic: topic || null },
      overrideAccess: true,
      req,
    }),
  )
}
