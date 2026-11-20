import 'server-only'

import type { Payload } from 'payload'

import { DEFAULT_TIMEZONE, todayIn, type Weekday } from '@/lib/time'
import type { BatchType, Level } from '@/modules/catalog/programmes'
import type { SubjectTone } from '@/modules/catalog/tones'
import { RECEIPT_STATUSES } from '@/modules/payments/receipt'
import type { Batch, Course, Enrollment, Payment, User } from '@/payload-types'

import { type PracticeOverview, practiceForEnrollment, type UnitView } from './practice'
import { getEnrollmentSpace, getMyLearning, type SessionView } from './queries'
import { boardOrder, learnerRoadmap, learningRoute, pickTasks, type Roadmap } from './rules'

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)

/** An enrolment as the dashboard shows it: no consent text, no staff details. */
export type BoardEnrolment = {
  id: number
  reference: string
  status: Enrollment['status']
  /** What the learner paid (shown only as "Paid" on the enrolment page). */
  totalPaise: number
}

/** The course side of a board. */
export type BoardCourse = {
  id: number
  title: string
  /** shortName, else title. */
  shortName: string
  /** fullName, else title. */
  fullName: string
  tone: SubjectTone | null
  subject: number | null
}

/** The batch side of a board. Never the class link, never the fee. */
export type BoardBatch = {
  id: number
  code: string
  status: Batch['status']
  level: Level | null
  batchType: BatchType | null
  timezone: string
  startDate: string
  endDate: string
  weekdays: Weekday[]
  startTime: string
  durationMinutes: number
}

/** One material on the board. */
export type ResourceView = {
  id: number
  title: string
  kind: 'file' | 'link'
  /** A file's extension ("pdf"), else null. */
  extension: string | null
  module: string | null
  createdAt: string
}

/** Materials under one syllabus module (null = general). */
export type ResourceGroup = { module: string | null; items: ResourceView[] }

/** A batch announcement on the board. */
export type AnnouncementView = {
  id: number
  title: string
  body: string
  publishedAt: string | null
}

/** Everything the board shows for one confirmed or completed enrolment. */
export type EnrolmentBoard = {
  enrolment: BoardEnrolment
  course: BoardCourse
  batch: BoardBatch
  roadmap: Roadmap
  /** Every class in order, cancelled and past ones included (the full schedule). */
  sessions: SessionView[]
  /** Classes still to come or under way (not cancelled, join window not over), in order. */
  upcoming: SessionView[]
  /** A class whose join window is open right now. */
  joinable: SessionView | null
  practice: PracticeOverview
  /** Up to three units for "Projects & assignments" (pickTasks). */
  tasks: UnitView[]
  /** Every material, newest first. */
  resources: ResourceView[]
  /** The same materials by syllabus module, in syllabus order (general last). */
  resourceGroups: ResourceGroup[]
  /** Published announcements, newest first. */
  announcements: AnnouncementView[]
  /** The receipt of the payment that bought the seat, if any. */
  receiptNumber: string | null
}

/** An enrolment page's data, or why there is no board. */
export type BoardResult =
  | { kind: 'board'; board: EnrolmentBoard }
  | { kind: 'not_in_class'; status: Enrollment['status'] }

/** One of the learner's boards in the "Your programmes" switcher. */
export type BoardChoice = {
  reference: string
  courseId: number
  shortName: string
  level: Level | null
  batchCode: string
  tone: SubjectTone | null
  subject: number | null
}

/** An unpaid enrolment. */
export type PendingView = {
  reference: string
  title: string
  batchCode: string
  level: Level | null
  batchType: BatchType | null
}

/** A finished, cancelled or withdrawn enrolment. */
export type PastView = {
  reference: string
  title: string
  batchCode: string
  status: Enrollment['status']
}

/** A payment row (real payments only). */
export type PaymentView = {
  id: number
  /** When it was paid, else when it was started (ISO). */
  at: string
  course: string
  reference: string
  amountPaise: number
  status: Payment['status']
  receiptNumber: string | null
  enrollmentId: number
  /** The instalment it paid (M26); null when it paid the whole fee. */
  instalmentId: number | null
}

/** The dashboard's data for one learner. Plain views: safe to log or serialise. */
export type LearnerBoard = {
  /** Whether the learner has any enrolment at all (the greeting). */
  returning: boolean
  /** Confirmed and completed enrolments in board order (boardOrder). */
  boards: BoardChoice[]
  /** The board shown: the one asked for if it is the learner's, else the first. */
  board: EnrolmentBoard | null
  pending: PendingView[]
  past: PastView[]
  payments: PaymentView[]
}

const LEARNING: Enrollment['status'][] = ['confirmed', 'completed']

/** Units listed on the board's "Projects & assignments" card. */
export const TASKS_ON_BOARD = 3

const toCourse = (c: Course): BoardCourse => ({
  id: c.id,
  title: c.title,
  shortName: c.shortName || c.title,
  fullName: c.fullName || c.title,
  tone: c.tone ?? null,
  subject: c.subject ? idOf(c.subject) : null,
})

const toBatch = (b: Batch): BoardBatch => ({
  id: b.id,
  code: b.code,
  status: b.status,
  level: b.level ?? null,
  batchType: b.batchType ?? null,
  timezone: b.timezone,
  startDate: b.startDate,
  endDate: b.endDate,
  weekdays: (b.weekdays ?? []) as Weekday[],
  startTime: b.startTime,
  durationMinutes: b.durationMinutes,
})

/** A file's extension ("pdf") when it is a short plain one, else null. */
function extensionOf(filename: string | null | undefined): string | null {
  if (!filename || !filename.includes('.')) return null
  const ext = filename.slice(filename.lastIndexOf('.') + 1).toLowerCase()
  return /^[a-z0-9]{1,5}$/.test(ext) ? ext : null
}

/**
 * One of the learner's enrolments as a board, by reference — null when it
 * isn't theirs (access control decides), `not_in_class` when it isn't
 * confirmed or completed. Views only: never a class link, consent text or fee.
 */
export async function getEnrolmentBoard(
  payload: Payload,
  user: User,
  reference: string,
  now = new Date(),
): Promise<BoardResult | null> {
  const space = await getEnrollmentSpace(payload, user, reference, now)
  if (!space) return null
  if (!LEARNING.includes(space.enrollment.status))
    return { kind: 'not_in_class', status: space.enrollment.status }

  const flat = space.materials.flatMap((g) => g.items)
  const fileIds = flat.flatMap((m) => (m.kind === 'file' && m.file ? [idOf(m.file)] : []))
  const [practice, files] = await Promise.all([
    practiceForEnrollment(payload, space.enrollment, now),
    // Only the file names of materials this learner was just given (access-checked above).
    fileIds.length
      ? payload.find({
          collection: 'documents',
          where: { id: { in: fileIds } },
          depth: 0,
          pagination: false,
          select: { filename: true },
          overrideAccess: true,
        })
      : { docs: [] as { id: number; filename?: string | null }[] },
  ])
  const filenames = new Map(
    (files.docs as { id: number; filename?: string | null }[]).map((d) => [d.id, d.filename]),
  )

  const route = learningRoute(space.course, space.batch.level)
  const roadmap = learnerRoadmap({
    route,
    classes: space.sessions
      .filter((s) => s.status !== 'cancelled')
      .map((s) => ({ startsAt: s.startsAt, endsAt: s.endsAt })),
    units: practice.units.map((v) => ({
      classNumber: v.unit.classNumber,
      required: v.unit.required,
      complete: v.complete,
    })),
    now,
  })

  const toResource = (m: (typeof flat)[number]): ResourceView => ({
    id: m.id,
    title: m.title,
    kind: m.kind,
    extension: m.kind === 'file' && m.file ? extensionOf(filenames.get(idOf(m.file))) : null,
    module: m.module ?? null,
    createdAt: m.createdAt,
  })
  const resources = flat.map(toResource).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const resourceGroups = space.materials.map((g) => ({
    module: g.module,
    items: g.items.map(toResource),
  }))

  const upcoming = space.sessions.filter((s) => s.status !== 'cancelled' && s.join !== 'over')
  const paid = space.payments.find((p) => RECEIPT_STATUSES.includes(p.status) && p.receiptNumber)

  return {
    kind: 'board',
    board: {
      enrolment: {
        id: space.enrollment.id,
        reference: space.enrollment.reference!,
        status: space.enrollment.status,
        totalPaise: space.enrollment.totalPaise ?? 0,
      },
      course: toCourse(space.course),
      batch: toBatch(space.batch),
      roadmap,
      sessions: space.sessions,
      upcoming,
      joinable: upcoming.find((s) => s.join === 'open') ?? null,
      practice,
      tasks: pickTasks(practice.units, TASKS_ON_BOARD),
      resources,
      resourceGroups,
      announcements: space.announcements.map((a) => ({
        id: a.id,
        title: a.title,
        body: a.body,
        publishedAt: a.publishedAt ?? null,
      })),
      receiptNumber: paid?.receiptNumber ?? null,
    },
  }
}

/**
 * The signed-in learner's dashboard: their enrolments, payments and one board —
 * the enrolment `reference` asks for when it is one of theirs, else the first
 * in board order. Access control decides everything a learner can see.
 */
export async function getLearnerBoard(
  payload: Payload,
  user: User,
  { reference = null, now = new Date() }: { reference?: string | null; now?: Date } = {},
): Promise<LearnerBoard> {
  const learning = await getMyLearning(payload, user, now)
  const ordered = boardOrder([...learning.active, ...learning.past], todayIn(DEFAULT_TIMEZONE, now))
  const chosen = ordered.find((c) => c.enrollment.reference === reference) ?? ordered[0]
  const result = chosen
    ? await getEnrolmentBoard(payload, user, chosen.enrollment.reference!, now)
    : null
  return {
    returning: learning.active.length + learning.pending.length + learning.past.length > 0,
    boards: ordered.map((c) => ({
      reference: c.enrollment.reference!,
      courseId: c.course.id,
      shortName: c.course.shortName || c.course.title,
      level: c.batch.level ?? null,
      batchCode: c.batch.code,
      tone: c.course.tone ?? null,
      subject: c.course.subject ? idOf(c.course.subject) : null,
    })),
    board: result?.kind === 'board' ? result.board : null,
    pending: learning.pending.map((c) => ({
      reference: c.enrollment.reference!,
      title: c.course.fullName || c.course.title,
      batchCode: c.batch.code,
      level: c.batch.level ?? null,
      batchType: c.batch.batchType ?? null,
    })),
    past: learning.past.map((c) => ({
      reference: c.enrollment.reference!,
      title: c.course.title,
      batchCode: c.batch.code,
      status: c.enrollment.status,
    })),
    payments: learning.payments.map((p) => ({
      id: p.id,
      at: p.paidAt ?? p.createdAt,
      course: p.course,
      reference: p.enrollmentReference,
      amountPaise: p.amountPaise,
      status: p.status,
      receiptNumber: p.receiptNumber ?? null,
      enrollmentId: idOf(p.enrollment),
      instalmentId: p.instalment ? idOf(p.instalment) : null,
    })),
  }
}
