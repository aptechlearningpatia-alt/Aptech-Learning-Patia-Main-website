import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { txDb, withTransaction } from '@/lib/db'
import { imageRef, type ImageRef } from '@/lib/media'
import { queueEmail } from '@/modules/notifications/queue'
import type { Batch, Course, LessonDoubt, User } from '@/payload-types'

import { lessonAccessFor, visibleLessonCourse } from './lessons'
import {
  DOUBT_RATE_LIMIT,
  doubtAnswer,
  doubtAuthorName,
  doubtQuestion,
  doubtRateLimited,
  type DoubtStatus,
  lessonPath,
  mayAskDoubt,
  nextDoubtStatus,
  teachDoubtsPath,
} from './rules'
import { canManageBatch } from './teaching'

export type DoubtErrorCode = 'invalid_input' | 'not_found' | 'not_allowed' | 'rate_limited'

/** A doubt that can't be asked or answered. */
export class DoubtError extends Error {
  constructor(readonly code: DoubtErrorCode) {
    super(`Doubt refused: ${code}`)
    this.name = 'DoubtError'
  }
}

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)

/** The mentor who answered, as learners see them (stored name, public profile photo). */
export type DoubtMentor = { name: string; photo: ImageRef | null }

/** One doubt on the lesson page. Never carries another learner's account or contact details. */
export type DoubtView = {
  id: number
  /** The viewer asked it. */
  mine: boolean
  /** First name and last initial (shown as "You" on the viewer's own). */
  askedBy: string
  askedAt: string
  atSeconds: number | null
  question: string
  status: DoubtStatus
  /** The mentor shared it with the programme. */
  public: boolean
  answer: string | null
  answeredAt: string | null
  mentor: DoubtMentor | null
  /** Staff and mentors: where they answer it (the batch's doubts page). */
  answerHref: string | null
}

/** Answering mentors' public profiles (published ones only, as `user` may read them). */
async function mentorProfiles(
  payload: Payload,
  user: User,
  docs: readonly LessonDoubt[],
): Promise<Map<number, DoubtMentor>> {
  const ids = [
    ...new Set(docs.flatMap((d) => (d.answeredByProfile ? [idOf(d.answeredByProfile)] : []))),
  ]
  if (!ids.length) return new Map()
  const { docs: profiles } = await payload.find({
    collection: 'instructors',
    where: { id: { in: ids } },
    depth: 1,
    pagination: false,
    select: { name: true, photo: true },
    user,
    overrideAccess: false,
  })
  return new Map(profiles.map((p) => [p.id, { name: p.name, photo: imageRef(p.photo) }]))
}

/**
 * The doubts on one lesson that `user` may read (access control on): a
 * learner's own plus answered ones a mentor shared with the programme;
 * a mentor's batches; every one for staff. Newest first.
 */
export async function lessonDoubts(
  payload: Payload,
  user: User,
  lessonId: number,
): Promise<DoubtView[]> {
  if (!Number.isInteger(lessonId) || lessonId < 1) return []
  const { docs } = await payload.find({
    collection: 'lesson-doubts',
    where: { lesson: { equals: lessonId } },
    sort: '-createdAt',
    depth: 0,
    limit: 100,
    user,
    overrideAccess: false,
  })
  const teaching = user.role !== 'student'
  const [mentors, batches] = await Promise.all([
    mentorProfiles(payload, user, docs),
    teaching && docs.length
      ? payload
          .find({
            collection: 'batches',
            where: { id: { in: [...new Set(docs.map((d) => idOf(d.batch)))] } },
            depth: 0,
            pagination: false,
            select: { code: true },
            overrideAccess: true,
          })
          .then((r) => new Map(r.docs.map((b) => [b.id, b.code])))
      : new Map<number, string>(),
  ])
  return docs.map((d) => {
    const profile = d.answeredByProfile ? mentors.get(idOf(d.answeredByProfile)) : undefined
    const code = batches.get(idOf(d.batch))
    return {
      id: d.id,
      // The learner field is readable only on the viewer's own doubts (and by staff).
      mine: !!d.learner && idOf(d.learner) === user.id,
      askedBy: d.askedBy,
      askedAt: d.createdAt,
      atSeconds: d.atSeconds ?? null,
      question: d.question,
      status: d.status as DoubtStatus,
      public: !!d.public,
      answer: d.status === 'answered' ? (d.answer ?? null) : null,
      answeredAt: d.answeredAt ?? null,
      mentor:
        d.status === 'answered'
          ? { name: profile?.name ?? d.answeredByName ?? '', photo: profile?.photo ?? null }
          : null,
      answerHref: code ? `${teachDoubtsPath(code)}#doubt-${d.id}` : null,
    }
  })
}

/**
 * A learner asks a doubt about a lesson (the lesson page's "Ask a doubt").
 * The lesson must be visible to them (access control on) and their access
 * must allow asking (watch, or paused — not expired); the doubt goes to the
 * batch their access comes from. At most DOUBT_RATE_LIMIT doubts per window
 * (the learner's row is locked while counting, so two posts at once can't
 * both slip under the limit). `input` is the raw form; parsed here.
 */
export async function askDoubt(
  payload: Payload,
  user: User,
  input: unknown,
  now: Date = new Date(),
): Promise<LessonDoubt> {
  const parsed = doubtQuestion.safeParse(input)
  if (!parsed.success) throw new DoubtError('invalid_input')
  const { lesson: lessonId, question, at } = parsed.data
  const courseId = await visibleLessonCourse(payload, user, lessonId)
  if (!courseId) throw new DoubtError('not_found')
  const { access, role, enrolment } = await lessonAccessFor(payload, user, courseId, now)
  if (role !== 'learner' || !enrolment || !mayAskDoubt(access)) throw new DoubtError('not_allowed')
  const lesson = await payload.findByID({
    collection: 'lessons',
    id: lessonId,
    depth: 0,
    select: { durationSeconds: true },
    overrideAccess: true,
  })
  const atSeconds = at !== null && at <= (lesson.durationSeconds ?? 0) ? at : null

  return withTransaction(payload, async (req) => {
    await (await txDb(req)).execute(sql`select id from users where id = ${user.id} for update`)
    const since = new Date(now.getTime() - DOUBT_RATE_LIMIT.windowMinutes * 60_000)
    const { totalDocs } = await payload.count({
      collection: 'lesson-doubts',
      where: { learner: { equals: user.id }, createdAt: { greater_than: since.toISOString() } },
      overrideAccess: true,
      req,
    })
    if (doubtRateLimited(totalDocs)) throw new DoubtError('rate_limited')
    return (await payload.create({
      collection: 'lesson-doubts',
      data: {
        lesson: lessonId,
        course: courseId,
        batch: enrolment.batchId,
        learner: user.id,
        askedBy: doubtAuthorName(user.name),
        question,
        atSeconds,
        status: 'open',
        public: false,
      },
      depth: 0,
      overrideAccess: true,
      req,
    })) as LessonDoubt
  })
}

/** One doubt in the teaching area. */
export type TeachDoubt = {
  id: number
  lesson: { id: number; title: string; href: string }
  learner: string
  askedAt: string
  atSeconds: number | null
  question: string
  status: DoubtStatus
  public: boolean
  answer: string | null
  answeredBy: string | null
  answeredAt: string | null
}

/** A batch's doubts for its mentors: waiting ones oldest first, then answered ones newest first. */
export type BatchDoubts = {
  batch: Batch
  course: Course
  open: TeachDoubt[]
  answered: TeachDoubt[]
}

/**
 * The doubts of the batch `code` for its mentors and staff; null when the
 * batch doesn't exist or `user` may not manage it.
 */
export async function batchDoubts(
  payload: Payload,
  user: User,
  code: string,
): Promise<BatchDoubts | null> {
  const { docs: found } = await payload.find({
    collection: 'batches',
    where: { code: { equals: code.toUpperCase() } },
    depth: 1,
    limit: 1,
    overrideAccess: true,
  })
  const batch = found[0] as Batch | undefined
  if (!batch || !(await canManageBatch(payload, user, batch.id))) return null
  const { docs } = await payload.find({
    collection: 'lesson-doubts',
    where: { batch: { equals: batch.id } },
    sort: 'createdAt',
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  const lessonIds = [...new Set(docs.map((d) => idOf(d.lesson)))]
  const learnerIds = [...new Set(docs.map((d) => idOf(d.learner)))]
  const [lessons, learners] = await Promise.all([
    lessonIds.length
      ? payload.find({
          collection: 'lessons',
          where: { id: { in: lessonIds } },
          depth: 0,
          pagination: false,
          select: { title: true },
          overrideAccess: true,
        })
      : null,
    learnerIds.length
      ? payload.find({
          collection: 'users',
          where: { id: { in: learnerIds } },
          depth: 0,
          pagination: false,
          select: { name: true },
          overrideAccess: true,
        })
      : null,
  ])
  const titleOf = new Map(lessons?.docs.map((l) => [l.id, l.title]))
  const nameOf = new Map(learners?.docs.map((u) => [u.id, u.name]))
  const views = docs.map((d): TeachDoubt => {
    const lessonId = idOf(d.lesson)
    return {
      id: d.id,
      lesson: { id: lessonId, title: titleOf.get(lessonId) ?? '', href: lessonPath(lessonId) },
      learner: nameOf.get(idOf(d.learner)) ?? d.askedBy,
      askedAt: d.createdAt,
      atSeconds: d.atSeconds ?? null,
      question: d.question,
      status: d.status as DoubtStatus,
      public: !!d.public,
      answer: d.answer ?? null,
      answeredBy: d.answeredByName ?? null,
      answeredAt: d.answeredAt ?? null,
    }
  })
  return {
    batch,
    course: batch.course as Course,
    open: views.filter((d) => d.status === 'open'),
    answered: views.filter((d) => d.status === 'answered').reverse(),
  }
}

/** How many of a batch's doubts wait for an answer (the teaching page's link). */
export async function openDoubtCount(payload: Payload, batchId: number): Promise<number> {
  const { totalDocs } = await payload.count({
    collection: 'lesson-doubts',
    where: { batch: { equals: batchId }, status: { equals: 'open' } },
    overrideAccess: true,
  })
  return totalDocs
}

/**
 * A batch's mentor (or staff) answers a doubt, or edits their answer, and
 * decides whether the programme's other learners may see it (public). The
 * first answer emails the learner (doubt.answered); edits don't. `input` is
 * parsed here ({ doubt, answer, public }).
 */
export async function answerDoubt(
  payload: Payload,
  actorId: number,
  input: unknown,
  now: Date = new Date(),
): Promise<{ doubt: LessonDoubt; first: boolean; jobIds: (number | string)[] }> {
  const parsed = doubtAnswer.safeParse(input)
  if (!parsed.success) throw new DoubtError('invalid_input')
  const { doubt: doubtId, answer, public: shared } = parsed.data
  return withTransaction(payload, async (req) => {
    const actor = await payload.findByID({
      collection: 'users',
      id: actorId,
      depth: 0,
      overrideAccess: true,
      req,
    })
    await (
      await txDb(req)
    ).execute(sql`select id from lesson_doubts where id = ${doubtId} for update`)
    const current = (await payload
      .findByID({ collection: 'lesson-doubts', id: doubtId, depth: 0, overrideAccess: true, req })
      .catch(() => null)) as LessonDoubt | null
    if (!current) throw new DoubtError('not_found')
    if (!(await canManageBatch(payload, actor, idOf(current.batch))))
      throw new DoubtError('not_allowed')
    const status = nextDoubtStatus(current.status as DoubtStatus, 'answer')
    if (!status) throw new DoubtError('invalid_input')
    const { docs: profiles } = await payload.find({
      collection: 'instructors',
      where: { user: { equals: actor.id } },
      depth: 0,
      limit: 1,
      select: { name: true },
      overrideAccess: true,
      req,
    })
    const profile = profiles[0]
    const first = current.status === 'open'
    const doubt = (await payload.update({
      collection: 'lesson-doubts',
      id: current.id,
      data: {
        status,
        answer,
        public: shared,
        answeredBy: actor.id,
        answeredByName: profile?.name ?? actor.name,
        answeredByProfile: profile?.id ?? null,
        answeredAt: first ? now.toISOString() : (current.answeredAt ?? now.toISOString()),
      },
      depth: 0,
      overrideAccess: true,
      req,
    })) as LessonDoubt
    const jobIds = first ? [await queueEmail(req, 'doubt.answered', doubt.id)] : []
    return { doubt, first, jobIds }
  })
}
