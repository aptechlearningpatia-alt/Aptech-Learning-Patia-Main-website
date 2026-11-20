import { createLocalReq, Forbidden, type Payload } from 'payload'

import { teachingScope } from '@/access/instructor'
import { hasRole } from '@/access/roles'
import { imageRef, type ImageRef } from '@/lib/media'
import type { BatchType, Level } from '@/modules/catalog/programmes'
import { levelRoute } from '@/modules/catalog/programmes'
import { instituteToday } from '@/modules/enrollment/rules'
import type { Course, Document, Lesson, User } from '@/payload-types'

import {
  type LessonAccess,
  lessonAccess,
  type LessonChapter,
  type LessonEnrolment,
  lessonPath,
  lessonPlaybackPath,
  PLAYBACK_MINUTES,
  recordingsOpenUntil,
} from './rules'
import { type Playback, playbackFor, providerAvailable, type VideoRef } from './video/provider'

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)

/**
 * Lesson read access is `false` for a viewer with no lessons at all (no
 * enrolment, no teaching), which Payload reports as Forbidden: for the
 * service that simply means nothing is visible.
 */
const unlessForbidden = <T>(read: Promise<T>, none: T): Promise<T> =>
  read.catch((error: unknown) => {
    if (error instanceof Forbidden) return none
    throw error
  })

/** Who is looking at a lesson, which decides where their access comes from. */
export type LessonViewerRole = 'staff' | 'instructor' | 'learner'

/** A viewer's access to one course's lessons, and the enrolment a learner's access comes from. */
export type CourseLessonAccess = {
  access: LessonAccess
  role: LessonViewerRole
  enrolment:
    | (LessonEnrolment & {
        batchId: number
        level: Level | null
        batchCode: string
        startDate: string
      })
    | null
}

/**
 * What `user` may do with `courseId`'s lessons today: staff and the course's
 * instructors always watch (preview); a learner watches while one of their
 * confirmed or completed enrolments in the course is inside its recording
 * period and not paused for an overdue instalment (D91).
 */
export async function lessonAccessFor(
  payload: Payload,
  user: User,
  courseId: number,
  now: Date = new Date(),
): Promise<CourseLessonAccess> {
  if (hasRole(user, 'admin', 'staff')) return { access: 'watch', role: 'staff', enrolment: null }
  if (hasRole(user, 'instructor')) {
    const req = await createLocalReq({ user: { ...user, collection: 'users' } }, payload)
    const teaching = await teachingScope(req)
    return {
      access: teaching.courseIds.includes(courseId) ? 'watch' : 'none',
      role: 'instructor',
      enrolment: null,
    }
  }
  const { docs: enrolments } = await payload.find({
    collection: 'enrollments',
    where: {
      student: { equals: user.id },
      course: { equals: courseId },
      status: { in: ['confirmed', 'completed'] },
    },
    depth: 0,
    pagination: false,
    sort: 'createdAt',
    overrideAccess: true,
  })
  if (!enrolments.length) return { access: 'none', role: 'learner', enrolment: null }
  const [course, batches] = await Promise.all([
    payload.findByID({ collection: 'courses', id: courseId, depth: 0, overrideAccess: true }),
    payload.find({
      collection: 'batches',
      where: { id: { in: enrolments.map((e) => idOf(e.batch)) } },
      depth: 0,
      pagination: false,
      overrideAccess: true,
    }),
  ])
  const batchOf = new Map(batches.docs.map((b) => [b.id, b]))
  const rows = enrolments.flatMap((e) => {
    const batch = batchOf.get(idOf(e.batch))
    if (!batch) return []
    return [
      {
        id: e.id,
        reference: e.reference ?? '',
        status: e.status,
        paymentPlan: e.paymentPlan,
        balanceStatus: e.balanceStatus,
        feeStatus: e.feeStatus,
        feeGraceUntil: e.feeGraceUntil,
        openUntil: recordingsOpenUntil(batch.endDate, course.recordings),
        batchId: batch.id,
        level: (batch.level as Level | null | undefined) ?? null,
        batchCode: batch.code,
        startDate: batch.startDate,
      },
    ]
  })
  // The enrolment the learner is in now comes first (the batch that started last), then the
  // next to start: a learner with several enrolments in the course sees that batch's context.
  const today = instituteToday(now)
  const started = (start: string) => start.slice(0, 10) <= today
  rows.sort((a, b) =>
    started(a.startDate) !== started(b.startDate)
      ? started(a.startDate)
        ? -1
        : 1
      : started(a.startDate)
        ? b.startDate.localeCompare(a.startDate)
        : a.startDate.localeCompare(b.startDate),
  )
  const { access, enrolment } = lessonAccess(rows, today)
  return {
    access,
    role: 'learner',
    enrolment: enrolment ? rows.find((r) => r.id === enrolment.id)! : null,
  }
}

/** A lesson in a list (the phase's lessons, previous / next). */
export type LessonLink = {
  id: number
  title: string
  phase: number
  order: number
  durationSeconds: number
  href: string
}

/** Everything the lesson page shows. Never carries a playback link (see issuePlayback). */
export type LessonPage = {
  lesson: {
    id: number
    title: string
    summary: string
    outcomes: string[]
    durationSeconds: number
    chapters: LessonChapter[]
  }
  course: Pick<Course, 'id' | 'title' | 'shortName' | 'slug' | 'tone'>
  /**
   * The lesson's programme phase. `position` / `of` count the phases of the
   * learner's level (all phases for staff, instructors, or a phase outside it).
   */
  phase: {
    number: number
    title: string
    project: string | null
    position: number
    of: number
  } | null
  /** Lessons of the same phase the viewer can see, in order (this one included). */
  phaseLessons: LessonLink[]
  previous: LessonLink | null
  next: LessonLink | null
  access: LessonAccess
  role: LessonViewerRole
  /** Learners: the enrolment their access comes from (a paused one links to its instalments). */
  enrolment: {
    id: number
    reference: string
    level: Level | null
    batchId: number
    batchCode: string
  } | null
  /** For the watermark: the viewer's own name and student ID (null for staff and instructors). */
  viewer: { name: string; studentId: string | null }
  /** Learners: which of the phase's lessons they marked as complete (D94); null for staff and instructors. */
  doneIds: number[] | null
  /** GET it for a fresh playback link (JSON); the page's own one expires in minutes. */
  playbackPath: string
}

const toLink = (l: Pick<Lesson, 'id' | 'title' | 'phase' | 'order' | 'durationSeconds'>) => ({
  id: l.id,
  title: l.title,
  phase: l.phase,
  order: l.order,
  durationSeconds: l.durationSeconds,
  href: lessonPath(l.id),
})

/**
 * A course's lessons `user` can see (access control on), in teaching order:
 * by phase, then order. For the lesson page and links from the dashboard.
 */
export async function listLessons(
  payload: Payload,
  user: User,
  courseId: number,
): Promise<LessonLink[]> {
  const docs = await unlessForbidden(
    payload
      .find({
        collection: 'lessons',
        where: { course: { equals: courseId } },
        depth: 0,
        pagination: false,
        sort: ['phase', 'order', 'id'],
        select: { title: true, phase: true, order: true, durationSeconds: true },
        user,
        overrideAccess: false,
      })
      .then((r) => r.docs),
    [],
  )
  return docs.map(toLink)
}

/**
 * A lesson as `user` sees it, read with access control on (published lessons
 * of their courses for learners; drafts too for staff and the course's
 * instructors). Null when the lesson doesn't exist or isn't theirs to see.
 * Not cached: it carries the viewer's access, name and student ID.
 */
export async function getLessonPage(
  payload: Payload,
  user: User,
  lessonId: number,
  now: Date = new Date(),
): Promise<LessonPage | null> {
  if (!Number.isInteger(lessonId) || lessonId < 1) return null
  const lesson = await unlessForbidden(
    payload
      .find({
        collection: 'lessons',
        where: { id: { equals: lessonId } },
        depth: 0,
        limit: 1,
        user,
        overrideAccess: false,
      })
      .then((r) => r.docs[0]),
    undefined,
  )
  if (!lesson) return null
  const courseId = idOf(lesson.course)
  const [course, ordered, access] = await Promise.all([
    // The viewer can see this course's lessons, so its name and phases are theirs to see.
    payload.findByID({ collection: 'courses', id: courseId, depth: 0, overrideAccess: true }),
    listLessons(payload, user, courseId),
    lessonAccessFor(payload, user, courseId, now),
  ])

  const phases = course.phases ?? []
  const phaseRow = phases[lesson.phase - 1]
  const phaseLessons = ordered.filter((l) => l.phase === lesson.phase)
  const done =
    access.role === 'learner'
      ? await lessonsDone(
          payload,
          user,
          phaseLessons.map((l) => l.id),
        )
      : null
  const route = access.enrolment?.level ? levelRoute(phases, access.enrolment.level) : phases
  const inRoute = phaseRow ? route.findIndex((p) => p.id === phaseRow.id) : -1
  const at = ordered.findIndex((l) => l.id === lesson.id)

  return {
    lesson: {
      id: lesson.id,
      title: lesson.title,
      summary: lesson.summary,
      outcomes: (lesson.outcomes ?? []).map((o) => o.item),
      durationSeconds: lesson.durationSeconds,
      chapters: (lesson.chapters ?? []).map((c) => ({
        title: c.title,
        startSeconds: c.startSeconds,
      })),
    },
    course: {
      id: course.id,
      title: course.title,
      shortName: course.shortName,
      slug: course.slug,
      tone: course.tone,
    },
    phase: phaseRow
      ? {
          number: lesson.phase,
          title: phaseRow.title,
          project: phaseRow.project ?? null,
          position: inRoute >= 0 ? inRoute + 1 : lesson.phase,
          of: inRoute >= 0 ? route.length : phases.length,
        }
      : null,
    phaseLessons,
    previous: at > 0 ? ordered[at - 1] : null,
    next: at >= 0 && at < ordered.length - 1 ? ordered[at + 1] : null,
    access: access.access,
    role: access.role,
    enrolment: access.enrolment
      ? {
          id: access.enrolment.id,
          reference: access.enrolment.reference,
          level: access.enrolment.level,
          batchId: access.enrolment.batchId,
          batchCode: access.enrolment.batchCode,
        }
      : null,
    viewer: { name: user.name, studentId: user.studentId ?? null },
    doneIds: done ? [...done] : null,
    playbackPath: lessonPlaybackPath(lesson.id),
  }
}

/** Which of `lessonIds` `user` has marked as complete (their own marks, read with access control on). */
export async function lessonsDone(
  payload: Payload,
  user: User,
  lessonIds: readonly number[],
): Promise<Set<number>> {
  if (!lessonIds.length) return new Set()
  const { docs } = await payload.find({
    collection: 'lesson-progress',
    where: { learner: { equals: user.id }, lesson: { in: [...lessonIds] } },
    depth: 0,
    pagination: false,
    select: { lesson: true },
    user,
    overrideAccess: false,
  })
  return new Set(docs.map((d) => idOf(d.lesson)))
}

export type LessonDoneResult =
  | { ok: true; done: boolean }
  | { ok: false; reason: 'not_found' | 'not_allowed' }

/**
 * Marks a lesson as complete, or not, for the learner `user` (the lesson
 * page's "Mark lesson as complete", D94). Only a learner who can watch the
 * lesson may; staff and instructors preview without progress. Marking twice
 * keeps one row (unique learner + lesson, so two clicks at once can't add a
 * second); unmarking removes it.
 */
export async function setLessonDone(
  payload: Payload,
  user: User,
  lessonId: number,
  done: boolean,
  now: Date = new Date(),
): Promise<LessonDoneResult> {
  if (!Number.isInteger(lessonId) || lessonId < 1) return { ok: false, reason: 'not_found' }
  const lesson = await unlessForbidden(
    payload
      .find({
        collection: 'lessons',
        where: { id: { equals: lessonId } },
        depth: 0,
        limit: 1,
        select: { course: true },
        user,
        overrideAccess: false,
      })
      .then((r) => r.docs[0]),
    undefined,
  )
  if (!lesson) return { ok: false, reason: 'not_found' }
  const { access, role } = await lessonAccessFor(payload, user, idOf(lesson.course), now)
  if (role !== 'learner' || access !== 'watch') return { ok: false, reason: 'not_allowed' }
  const mine = { learner: { equals: user.id }, lesson: { equals: lessonId } }
  if (!done) {
    await payload.delete({ collection: 'lesson-progress', where: mine, overrideAccess: true })
    return { ok: true, done: false }
  }
  const { totalDocs } = await payload.count({
    collection: 'lesson-progress',
    where: mine,
    overrideAccess: true,
  })
  if (!totalDocs)
    await payload
      .create({
        collection: 'lesson-progress',
        data: { learner: user.id, lesson: lessonId, completedAt: now.toISOString() },
        overrideAccess: true,
      })
      .catch(async (error: unknown) => {
        // A second click got there first (unique learner + lesson): the lesson is marked either way.
        const { totalDocs: marked } = await payload.count({
          collection: 'lesson-progress',
          where: mine,
          overrideAccess: true,
        })
        if (!marked) throw error
      })
  return { ok: true, done: true }
}

/**
 * The programme (course id) of a lesson `user` can see, read with access
 * control on (published lessons of their courses for learners; drafts too for
 * staff and the course's instructors), or null when it isn't theirs to see.
 */
export async function visibleLessonCourse(
  payload: Payload,
  user: User,
  lessonId: number,
): Promise<number | null> {
  if (!Number.isInteger(lessonId) || lessonId < 1) return null
  const lesson = await unlessForbidden(
    payload
      .find({
        collection: 'lessons',
        where: { id: { equals: lessonId } },
        depth: 0,
        limit: 1,
        select: { course: true },
        user,
        overrideAccess: false,
      })
      .then((r) => r.docs[0]),
    undefined,
  )
  return lesson ? idOf(lesson.course) : null
}

/** Why no playback link was issued. */
export type PlaybackRefusal = 'not_found' | 'none' | 'paused' | 'expired' | 'unavailable'

export type PlaybackResult =
  | { ok: true; playback: Playback }
  | { ok: false; reason: PlaybackRefusal }

/** The lesson's video as its provider knows it; null when it has none (or its file is gone). */
async function videoRefOf(payload: Payload, lessonId: number): Promise<VideoRef | null> {
  // Staff-only fields: read only after the access check.
  const lesson = await payload.findByID({
    collection: 'lessons',
    id: lessonId,
    depth: 0,
    overrideAccess: true,
  })
  if (lesson.provider === 'bunny')
    return lesson.bunnyVideoId ? { provider: 'bunny', videoId: lesson.bunnyVideoId.trim() } : null
  if (!lesson.video) return null
  const file: Document | null = await payload
    .findByID({ collection: 'documents', id: idOf(lesson.video), depth: 0, overrideAccess: true })
    .catch(() => null)
  if (!file?.filename || !file.mimeType) return null
  return {
    provider: 'local',
    key: [file.prefix, file.filename].filter(Boolean).join('/'),
    mimeType: file.mimeType,
  }
}

/**
 * A playback link for one lesson, issued per request and only after the
 * access check: the lesson must be visible to `user` (access control on) and
 * their access must be "watch" — paused (overdue instalment) and expired
 * (recording period over) get none. The link is signed and expires
 * PLAYBACK_MINUTES after `now`; nothing permanent or public is handed out.
 */
export async function issuePlayback(
  payload: Payload,
  user: User,
  lessonId: number,
  now: Date = new Date(),
): Promise<PlaybackResult> {
  if (!Number.isInteger(lessonId) || lessonId < 1) return { ok: false, reason: 'not_found' }
  const lesson = await unlessForbidden(
    payload
      .find({
        collection: 'lessons',
        where: { id: { equals: lessonId } },
        depth: 0,
        limit: 1,
        select: { course: true },
        user,
        overrideAccess: false,
      })
      .then((r) => r.docs[0]),
    undefined,
  )
  if (!lesson) return { ok: false, reason: 'not_found' }
  const { access } = await lessonAccessFor(payload, user, idOf(lesson.course), now)
  if (access !== 'watch') return { ok: false, reason: access }
  const ref = await videoRefOf(payload, lessonId)
  if (!ref || !providerAvailable(ref.provider)) return { ok: false, reason: 'unavailable' }
  const playback = await playbackFor(ref, { now, expiresSeconds: PLAYBACK_MINUTES * 60 })
  return { ok: true, playback }
}

/** The learner's mentor, as the lesson page's "your mentor" card shows them. */
export type LessonMentor = {
  name: string
  headline: string | null
  experienceYears: number | null
  photo: ImageRef | null
}

/** The next live class of the learner's batch (never its class link). */
export type LessonNextClass = {
  title: string
  topic: string | null
  startsAt: string
  endsAt: string
}

/** The lesson page's batch context: the batch type, its first published mentor and its next class. */
export type LessonBatchContext = {
  batchType: BatchType | null
  timezone: string
  mentor: LessonMentor | null
  nextClass: LessonNextClass | null
}

/**
 * The batch side of a learner's lesson page (the enrolment's batch, read with
 * access control on): the batch type, its first published mentor and the next
 * class that hasn't ended or been cancelled. Null when the batch isn't theirs
 * to read. Not cached: it depends on the viewer and the clock.
 */
export async function lessonBatchContext(
  payload: Payload,
  user: User,
  batchId: number,
  now: Date = new Date(),
): Promise<LessonBatchContext | null> {
  const batch = await payload
    .find({
      collection: 'batches',
      where: { id: { equals: batchId } },
      depth: 0,
      limit: 1,
      select: { batchType: true, timezone: true, instructors: true },
      user,
      overrideAccess: false,
    })
    .then((r) => r.docs[0])
  if (!batch) return null
  const mentorIds = (batch.instructors ?? []).map(idOf)
  const [mentors, sessions] = await Promise.all([
    mentorIds.length
      ? payload.find({
          collection: 'instructors',
          where: { id: { in: mentorIds } },
          depth: 1,
          pagination: false,
          select: { name: true, headline: true, experienceYears: true, photo: true },
          user,
          overrideAccess: false,
        })
      : null,
    payload.find({
      collection: 'class-sessions',
      where: {
        batch: { equals: batchId },
        endsAt: { greater_than: now.toISOString() },
        status: { not_equals: 'cancelled' },
      },
      sort: 'startsAt',
      depth: 0,
      limit: 1,
      select: { title: true, topic: true, startsAt: true, endsAt: true },
      user,
      overrideAccess: false,
    }),
  ])
  // The batch's order of mentors, first published one.
  const mentor = mentorIds
    .map((id) => mentors?.docs.find((m) => m.id === id))
    .find((m) => m !== undefined)
  const next = sessions.docs[0]
  return {
    batchType: (batch.batchType as BatchType | null | undefined) ?? null,
    timezone: batch.timezone,
    mentor: mentor
      ? {
          name: mentor.name,
          headline: mentor.headline ?? null,
          experienceYears: mentor.experienceYears ?? null,
          photo: imageRef(mentor.photo),
        }
      : null,
    nextClass: next
      ? {
          title: next.title,
          topic: next.topic ?? null,
          startsAt: next.startsAt,
          endsAt: next.endsAt,
        }
      : null,
  }
}
