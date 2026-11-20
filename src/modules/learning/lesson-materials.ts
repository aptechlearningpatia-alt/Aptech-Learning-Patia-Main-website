import type { Payload } from 'payload'
import { Forbidden } from 'payload'

import { env } from '@/lib/env'
import { signValue, verifyValue } from '@/lib/signed-token'
import { readPrivateFile } from '@/lib/storage'
import type { ClassUnit, Document, User } from '@/payload-types'

import { lessonAccessFor, visibleLessonCourse } from './lessons'
import { practiceForEnrollment, type UnitState } from './practice'
import {
  lessonAssignment,
  lessonNotePagePath,
  lessonNotesPath,
  type MaterialFormat,
  NOTE_LINK_SECONDS,
  NOTE_PAGE_TYPES,
} from './rules'

/**
 * A recorded lesson's other tabs (M30, "Lesson" board): protected notes, the
 * lesson's files and links, and its assignment. Notes pages are private
 * images: a learner gets one page at a time, through a link issued after the
 * access check that expires within minutes, and the page route stamps the
 * viewer's name, student ID and the date on it (D95). No file is handed out.
 */

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)

/** Keeps note-page tokens from being usable as any other signed value. */
const NOTE_PURPOSE = 'lesson-note-page'

/** What a notes page token carries: lesson, page and the viewer it was issued to. */
type NoteToken = { l: number; p: number; u: number }

/** One stored notes page, as the service reads it (staff-only field, read after the access check). */
type StoredPage = { image: number | Document; text?: string | null }

/** The lesson's notes pages in order (empty when it has none). The caller has checked access. */
async function storedPages(payload: Payload, lessonId: number): Promise<StoredPage[]> {
  const lesson = await payload.findByID({
    collection: 'lessons',
    id: lessonId,
    depth: 0,
    select: { notes: true },
    overrideAccess: true,
  })
  return (lesson.notes ?? []) as StoredPage[]
}

/** A notes page link the viewer may load now. */
export type NotePageLink = {
  number: number
  of: number
  /** The watermarked image, valid until `expiresAt` and only for this viewer. */
  src: string
  expiresAt: string
  width: number | null
  height: number | null
  /** What the page says (screen readers), when staff added it. */
  text: string | null
}

/** Why no notes page link was issued. */
export type NoteRefusal = 'not_found' | 'none' | 'paused' | 'expired' | 'no_page'

export type NotePageResult = { ok: true; page: NotePageLink } | { ok: false; reason: NoteRefusal }

/**
 * A link to one page of a lesson's notes, issued per page and only after the
 * access check: the lesson must be visible to `user` (access control on) and
 * their lesson access must be "watch" — paused (overdue instalment, D91) and
 * expired (recording period over) get none, like the video. The link is
 * signed for this viewer and expires NOTE_LINK_SECONDS after `now`.
 */
export async function issueNotePage(
  payload: Payload,
  user: User,
  lessonId: number,
  pageNumber: number,
  now: Date = new Date(),
): Promise<NotePageResult> {
  const courseId = await visibleLessonCourse(payload, user, lessonId)
  if (!courseId) return { ok: false, reason: 'not_found' }
  const { access } = await lessonAccessFor(payload, user, courseId, now)
  if (access !== 'watch') return { ok: false, reason: access }
  const pages = await storedPages(payload, lessonId)
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pages.length)
    return { ok: false, reason: 'no_page' }
  const row = pages[pageNumber - 1]
  const file = await payload
    .findByID({ collection: 'documents', id: idOf(row.image), depth: 0, overrideAccess: true })
    .catch(() => null)
  if (!file?.filename) return { ok: false, reason: 'no_page' }
  const token = signValue(
    { l: lessonId, p: pageNumber, u: user.id } satisfies NoteToken,
    NOTE_PURPOSE,
    env.PAYLOAD_SECRET,
    NOTE_LINK_SECONDS,
    now,
  )
  return {
    ok: true,
    page: {
      number: pageNumber,
      of: pages.length,
      src: `${lessonNotePagePath(lessonId, pageNumber)}?t=${encodeURIComponent(token)}`,
      expiresAt: new Date(now.getTime() + NOTE_LINK_SECONDS * 1000).toISOString(),
      width: file.width ?? null,
      height: file.height ?? null,
      text: row.text?.trim() || null,
    },
  }
}

export type NotePageImage =
  | { ok: true; bytes: Buffer; mimeType: string }
  | { ok: false; reason: 'invalid' | 'no_page' }

/**
 * The stored image of a notes page, for the page route to watermark — only
 * with a valid, unexpired token issued by `issueNotePage` for this very
 * lesson, page and viewer (a link copied to someone else, or kept, fails).
 */
export async function openNotePage(
  payload: Payload,
  user: User,
  lessonId: number,
  pageNumber: number,
  token: string | null,
  now: Date = new Date(),
): Promise<NotePageImage> {
  const claim = token ? verifyValue<NoteToken>(token, NOTE_PURPOSE, env.PAYLOAD_SECRET, now) : null
  if (!claim || claim.l !== lessonId || claim.p !== pageNumber || claim.u !== user.id)
    return { ok: false, reason: 'invalid' }
  const row = (await storedPages(payload, lessonId).catch(() => []))[pageNumber - 1]
  if (!row) return { ok: false, reason: 'no_page' }
  const file = await payload
    .findByID({ collection: 'documents', id: idOf(row.image), depth: 0, overrideAccess: true })
    .catch(() => null)
  if (
    !file?.filename ||
    !file.mimeType ||
    !(NOTE_PAGE_TYPES as readonly string[]).includes(file.mimeType)
  )
    return { ok: false, reason: 'no_page' }
  const key = [file.prefix, file.filename].filter(Boolean).join('/')
  return { ok: true, bytes: await readPrivateFile(key), mimeType: file.mimeType }
}

/** A file or link of the lesson (Resources tab), opened through the materials route. */
export type LessonResource = {
  id: number
  title: string
  kind: 'file' | 'link'
  format: MaterialFormat | null
  /** A file's extension ("csv"), else null. */
  extension: string | null
  summary: string | null
  href: string
}

/** The learner's assignment for the lesson: the practice unit their batch has. */
export type LessonAssignmentView = {
  unitId: number
  title: string
  classNumber: number
  state: UnitState
  opensAt: string
  dueAt: string
  answerFormat: ClassUnit['answerFormat']
  completion: ClassUnit['completion']
  /** Withheld until the unit opens. */
  notes: ClassUnit['notes'] | null
  questions: string[]
  href: string
}

/** What the lesson's Notes, Resources and Assignment tabs show. */
export type LessonMaterials = {
  notes: { pages: number; path: string }
  resources: LessonResource[]
  /**
   * Learners: their unit (null when none of the lesson's units reaches their
   * batch). Staff and mentors: the linked units' titles (preview).
   */
  assignment:
    | { kind: 'learner'; view: LessonAssignmentView | null }
    | { kind: 'preview'; units: { id: number; title: string; classNumber: number }[] }
}

/**
 * The tabs' content for a lesson `user` can see (the caller has loaded it
 * with getLessonPage). Resources are read with access control on (the
 * learner's batch and course-wide materials, published only); the assignment
 * comes from the practice service for the learner's enrolment. Not cached.
 */
export async function getLessonMaterials(
  payload: Payload,
  user: User,
  lessonId: number,
  enrolmentId: number | null,
  now: Date = new Date(),
): Promise<LessonMaterials> {
  const [lesson, materials] = await Promise.all([
    payload.findByID({
      collection: 'lessons',
      id: lessonId,
      depth: 0,
      select: { notes: true, practiceUnits: true },
      overrideAccess: true,
    }),
    payload
      .find({
        collection: 'materials',
        where: { lesson: { equals: lessonId } },
        sort: ['sortOrder', 'id'],
        depth: 0,
        pagination: false,
        user,
        overrideAccess: false,
      })
      .then((r) => r.docs)
      .catch((error: unknown) => {
        if (error instanceof Forbidden) return []
        throw error
      }),
  ])
  const fileIds = materials.flatMap((m) => (m.kind === 'file' && m.file ? [idOf(m.file)] : []))
  const unitIds = (lesson.practiceUnits ?? []).map(idOf)
  const [files, assignment] = await Promise.all([
    fileIds.length
      ? payload
          .find({
            collection: 'documents',
            where: { id: { in: fileIds } },
            depth: 0,
            pagination: false,
            select: { filename: true },
            overrideAccess: true,
          })
          .then((r) => new Map(r.docs.map((d) => [d.id, d.filename ?? null])))
      : new Map<number, string | null>(),
    assignmentFor(payload, unitIds, enrolmentId, now),
  ])
  return {
    notes: { pages: (lesson.notes ?? []).length, path: lessonNotesPath(lessonId) },
    resources: materials.map((m) => {
      const filename = m.kind === 'file' && m.file ? files.get(idOf(m.file)) : null
      const extension = filename?.includes('.') ? filename.split('.').pop()!.toLowerCase() : null
      return {
        id: m.id,
        title: m.title,
        kind: m.kind,
        format: (m.format as MaterialFormat | null | undefined) ?? null,
        extension,
        summary: m.summary?.trim() || null,
        href: `/dashboard/materials/${m.id}`,
      }
    }),
    assignment,
  }
}

async function assignmentFor(
  payload: Payload,
  unitIds: number[],
  enrolmentId: number | null,
  now: Date,
): Promise<LessonMaterials['assignment']> {
  if (!enrolmentId) {
    if (!unitIds.length) return { kind: 'preview', units: [] }
    const { docs } = await payload.find({
      collection: 'class-units',
      where: { id: { in: unitIds } },
      depth: 0,
      pagination: false,
      select: { title: true, classNumber: true },
      overrideAccess: true,
    })
    return {
      kind: 'preview',
      units: unitIds.flatMap((id) => {
        const unit = docs.find((d) => d.id === id)
        return unit ? [{ id, title: unit.title, classNumber: unit.classNumber }] : []
      }),
    }
  }
  if (!unitIds.length) return { kind: 'learner', view: null }
  // The learner's own enrolment (it gave them access to the lesson).
  const enrollment = await payload.findByID({
    collection: 'enrollments',
    id: enrolmentId,
    depth: 0,
    overrideAccess: true,
  })
  const practice = await practiceForEnrollment(payload, enrollment, now)
  const found = lessonAssignment(unitIds, practice.units)
  if (!found) return { kind: 'learner', view: null }
  const open = found.state !== 'locked'
  return {
    kind: 'learner',
    view: {
      unitId: found.unit.id,
      title: found.unit.title,
      classNumber: found.unit.classNumber,
      state: found.state,
      opensAt: found.opensAt,
      dueAt: found.dueAt,
      answerFormat: found.unit.answerFormat,
      completion: found.unit.completion,
      notes: open ? (found.unit.notes ?? null) : null,
      questions: open ? (found.unit.questions ?? []).map((q) => q.prompt) : [],
      href: `/dashboard/${enrollment.reference}/practice/${found.unit.id}`,
    },
  }
}
