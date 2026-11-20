import 'server-only'

import type { Payload } from 'payload'

import type {
  Announcement,
  Batch,
  ClassSession,
  Course,
  Enrollment,
  Material,
  Payment,
  User,
} from '@/payload-types'

import type { Weekday } from '@/lib/time'
import type { BatchType, Level } from '@/modules/catalog/programmes'
import type { SubjectTone } from '@/modules/catalog/tones'
import { RECEIPT_STATUSES } from '@/modules/payments/receipt'

import { classNumbers, joinWindow, type JoinWindow } from './rules'

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)

/** Payments worth showing: not orders that were opened and then voided unpaid. */
const isRealPayment = (p: Payment) =>
  p.status !== 'created' && !(p.status === 'failed' && !p.providerPaymentId)

/** Enrollments that open the classroom (sessions, announcements, materials). */
const LEARNING = ['confirmed', 'completed']
const none = { docs: [] as never[] }

/** A class as the learner sees it. Never includes the meeting link. */
export type SessionView = {
  id: number
  /** Position in the batch's schedule ("Class 7"); null for cancelled classes. */
  number: number | null
  title: string
  topic: string | null
  startsAt: string
  endsAt: string
  status: ClassSession['status']
  timezone: string
  join: JoinWindow
  course: string
  batchCode: string
  reference: string
}

/** One of the learner's enrollments with its batch and course. */
export type EnrollmentCard = {
  enrollment: Enrollment
  batch: Batch
  course: Course
  classesDone: number
  totalClasses: number
}

export type PaymentRow = Payment & { enrollmentReference: string; course: string }

/** Everything on the learner's dashboard. */
export type MyLearning = {
  active: EnrollmentCard[]
  pending: EnrollmentCard[]
  past: EnrollmentCard[]
  upcoming: SessionView[]
  payments: PaymentRow[]
}

async function cards(payload: Payload, enrollments: Enrollment[], sessions: ClassSession[]) {
  const batchIds = [...new Set(enrollments.map((e) => idOf(e.batch)))]
  const courseIds = [...new Set(enrollments.map((e) => idOf(e.course)))]
  // The learner owns these enrollments, so their batch and course are theirs to see even if later unpublished.
  const [batches, courses] = await Promise.all([
    payload.find({
      collection: 'batches',
      where: { id: { in: batchIds } },
      depth: 0,
      pagination: false,
      overrideAccess: true,
    }),
    payload.find({
      collection: 'courses',
      where: { id: { in: courseIds } },
      depth: 0,
      pagination: false,
      overrideAccess: true,
    }),
  ])
  const batchById = new Map(batches.docs.map((b) => [b.id, b as Batch]))
  const courseById = new Map(courses.docs.map((c) => [c.id, c as Course]))
  return enrollments.map((enrollment): EnrollmentCard => {
    const batchSessions = sessions.filter(
      (s) => idOf(s.batch) === idOf(enrollment.batch) && s.status !== 'cancelled',
    )
    return {
      enrollment,
      batch: batchById.get(idOf(enrollment.batch))!,
      course: courseById.get(idOf(enrollment.course))!,
      classesDone: batchSessions.filter((s) => new Date(s.endsAt) < new Date()).length,
      totalClasses: batchSessions.length,
    }
  })
}

function toSessionView(
  session: ClassSession,
  card: EnrollmentCard,
  now: Date,
  numbers: Map<number, number>,
): SessionView {
  return {
    id: session.id,
    number: numbers.get(session.id) ?? null,
    title: session.title,
    topic: session.topic ?? null,
    startsAt: session.startsAt,
    endsAt: session.endsAt,
    status: session.status,
    timezone: card.batch.timezone,
    join: joinWindow(session, now),
    course: card.course.title,
    batchCode: card.batch.code,
    reference: card.enrollment.reference!,
  }
}

/** The signed-in learner's batches, next classes and payments. Access control decides what's visible. */
export async function getMyLearning(
  payload: Payload,
  user: User,
  now = new Date(),
): Promise<MyLearning> {
  const { docs: enrollments } = await payload.find({
    collection: 'enrollments',
    where: { student: { equals: user.id } },
    sort: '-createdAt',
    depth: 0,
    pagination: false,
    user,
    overrideAccess: false,
  })
  if (!enrollments.length) return { active: [], pending: [], past: [], upcoming: [], payments: [] }

  const learning = enrollments.filter((e) => LEARNING.includes(e.status))
  const [{ docs: sessions }, { docs: payments }] = await Promise.all([
    learning.length
      ? payload.find({
          collection: 'class-sessions',
          where: { batch: { in: learning.map((e) => idOf(e.batch)) } },
          sort: 'startsAt',
          depth: 0,
          pagination: false,
          user,
          overrideAccess: false,
        })
      : none,
    payload.find({
      collection: 'payments',
      where: { enrollment: { in: enrollments.map((e) => e.id) } },
      sort: '-createdAt',
      depth: 0,
      pagination: false,
      user,
      overrideAccess: false,
    }),
  ])
  const all = await cards(payload, enrollments, sessions)
  const active = all.filter((c) => c.enrollment.status === 'confirmed')
  const activeByBatch = new Map(active.map((c) => [c.batch.id, c]))
  const numbers = classNumbers(sessions)
  const upcoming = sessions
    .filter((s) => activeByBatch.has(idOf(s.batch)) && s.status !== 'cancelled')
    .map((s) => toSessionView(s, activeByBatch.get(idOf(s.batch))!, now, numbers))
    .filter((s) => s.join !== 'over')
    .slice(0, 6)
  const cardById = new Map(all.map((c) => [c.enrollment.id, c]))
  return {
    active,
    pending: all.filter((c) => c.enrollment.status === 'pending_payment'),
    past: all.filter((c) => ['completed', 'cancelled', 'withdrawn'].includes(c.enrollment.status)),
    upcoming,
    payments: payments.filter(isRealPayment).map((p) => {
      const card = cardById.get(idOf(p.enrollment))!
      return { ...p, enrollmentReference: card.enrollment.reference!, course: card.course.title }
    }),
  }
}

/** Materials of one module heading (null = general). */
export type MaterialGroup = { module: string | null; items: Material[] }

/** A learner's space for one enrollment: schedule, announcements, materials and payments. */
export type EnrollmentSpace = EnrollmentCard & {
  sessions: SessionView[]
  announcements: Announcement[]
  materials: MaterialGroup[]
  payments: Payment[]
}

/** One of the learner's enrollments by reference, or null when it isn't theirs. */
export async function getEnrollmentSpace(
  payload: Payload,
  user: User,
  reference: string,
  now = new Date(),
): Promise<EnrollmentSpace | null> {
  if (!/^LH-\d{4}-\d{6}$/.test(reference)) return null
  const { docs } = await payload.find({
    collection: 'enrollments',
    where: { reference: { equals: reference } },
    depth: 0,
    limit: 1,
    user,
    overrideAccess: false,
  })
  const enrollment = docs[0]
  if (!enrollment) return null
  const batchId = idOf(enrollment.batch)
  const inClass = LEARNING.includes(enrollment.status)
  const [{ docs: sessions }, { docs: announcements }, { docs: materials }, { docs: payments }] =
    await Promise.all([
      !inClass
        ? none
        : payload.find({
            collection: 'class-sessions',
            where: { batch: { equals: batchId } },
            sort: 'startsAt',
            depth: 0,
            pagination: false,
            user,
            overrideAccess: false,
          }),
      !inClass
        ? none
        : payload.find({
            collection: 'announcements',
            where: { batch: { equals: batchId } },
            sort: '-publishedAt',
            depth: 0,
            limit: 50,
            user,
            overrideAccess: false,
          }),
      !inClass
        ? none
        : payload.find({
            collection: 'materials',
            where: {
              or: [
                { batch: { equals: batchId } },
                {
                  and: [
                    { course: { equals: idOf(enrollment.course) } },
                    { batch: { exists: false } },
                  ],
                },
              ],
            },
            sort: 'sortOrder',
            depth: 0,
            pagination: false,
            user,
            overrideAccess: false,
          }),
      payload.find({
        collection: 'payments',
        where: { enrollment: { equals: enrollment.id } },
        sort: '-createdAt',
        depth: 0,
        pagination: false,
        user,
        overrideAccess: false,
      }),
    ])
  const [card] = await cards(payload, [enrollment], sessions)
  const moduleOrder = (card!.course.modules ?? []).map((m) => m.title)
  const groups = new Map<string | null, Material[]>()
  for (const material of materials) {
    const key = material.module && moduleOrder.includes(material.module) ? material.module : null
    groups.set(key, [...(groups.get(key) ?? []), material])
  }
  const ordered: MaterialGroup[] = [
    ...moduleOrder.filter((m) => groups.has(m)).map((m) => ({ module: m, items: groups.get(m)! })),
    ...(groups.has(null) ? [{ module: null, items: groups.get(null)! }] : []),
  ]
  return {
    ...card!,
    sessions: sessions.map((s) => toSessionView(s, card!, now, classNumbers(sessions))),
    announcements,
    materials: ordered,
    payments: payments.filter(isRealPayment),
  }
}

/** One payment as the learner's profile lists it. */
export type PaymentRecord = {
  id: number
  /** Only when a receipt exists for it (paid, `RECEIPT_STATUSES`, `paidAt` set): RC-YYYY-NNNNNN. */
  receiptNumber: string | null
  /** When it was paid, else when it was started (ISO instant). */
  at: string
  method: Payment['method']
  amountPaise: number
  refundedPaise: number
  status: Payment['status']
  /** The instalment it paid (M26); null when it paid the whole fee. */
  instalmentId: number | null
}

/** One of the learner's enrolments as the profile lists it — never the class link or staff notes. */
export type EnrolmentRecord = {
  id: number
  reference: string
  status: Enrollment['status']
  createdAt: string
  totalPaise: number
  discountPaise: number
  course: { id: number; title: string; fullName: string | null; tone: SubjectTone | null }
  batch: {
    code: string
    level: Level | null
    batchType: BatchType | null
    weekdays: Weekday[]
    startTime: string
    durationMinutes: number
    timezone: string
    startDate: string
    endDate: string
  }
  payments: PaymentRecord[]
}

const ENROLMENT_GROUP: Record<Enrollment['status'], number> = {
  pending_payment: 0,
  confirmed: 0,
  completed: 1,
  cancelled: 2,
  withdrawn: 2,
}

/**
 * The signed-in learner's enrolments with their payments, for the profile: awaiting payment, confirmed or
 * completed ones, and any other with a real payment; active ones first, then newest first. Enrolments and
 * payments are read as the learner (access control on); their batch and course by id (theirs to see).
 */
export async function listMyEnrolments(payload: Payload, user: User): Promise<EnrolmentRecord[]> {
  const enrollments = await payload.find({
    collection: 'enrollments',
    where: { student: { equals: user.id } },
    sort: '-createdAt',
    depth: 0,
    pagination: false,
    user,
    overrideAccess: false,
  })
  if (enrollments.docs.length === 0) return []
  const ids = enrollments.docs.map((e) => e.id)
  const batchIds = [...new Set(enrollments.docs.map((e) => idOf(e.batch)))]
  const courseIds = [...new Set(enrollments.docs.map((e) => idOf(e.course)))]
  // The learner owns these enrolments, so their batch and course are theirs to see even if later
  // unpublished — only the fields the profile shows (never the class link, fees or notes).
  const [payments, batches, courses] = await Promise.all([
    payload.find({
      collection: 'payments',
      where: { enrollment: { in: ids } },
      sort: 'createdAt',
      depth: 0,
      pagination: false,
      user,
      overrideAccess: false,
    }),
    payload.find({
      collection: 'batches',
      where: { id: { in: batchIds } },
      select: {
        code: true,
        level: true,
        batchType: true,
        weekdays: true,
        startTime: true,
        durationMinutes: true,
        timezone: true,
        startDate: true,
        endDate: true,
      },
      depth: 0,
      pagination: false,
      overrideAccess: true,
    }),
    payload.find({
      collection: 'courses',
      where: { id: { in: courseIds } },
      select: { title: true, fullName: true, tone: true },
      depth: 0,
      pagination: false,
      overrideAccess: true,
    }),
  ])
  const batchById = new Map(batches.docs.map((b) => [b.id, b]))
  const courseById = new Map(courses.docs.map((c) => [c.id, c]))
  const real = payments.docs.filter(isRealPayment)

  const records: EnrolmentRecord[] = []
  for (const e of enrollments.docs) {
    const batch = batchById.get(idOf(e.batch))
    const course = courseById.get(idOf(e.course))
    if (!batch || !course) continue
    const own = real.filter((p) => idOf(p.enrollment) === e.id)
    const listed =
      ['pending_payment', 'confirmed', 'completed'].includes(e.status) || own.length > 0
    if (!listed) continue
    records.push({
      id: e.id,
      reference: e.reference ?? '',
      status: e.status,
      createdAt: e.createdAt,
      totalPaise: e.totalPaise,
      discountPaise: e.discountPaise,
      course: {
        id: course.id,
        title: course.title,
        fullName: course.fullName ?? null,
        tone: (course.tone as SubjectTone | null | undefined) ?? null,
      },
      batch: {
        code: batch.code,
        level: (batch.level as Level | null | undefined) ?? null,
        batchType: (batch.batchType as BatchType | null | undefined) ?? null,
        weekdays: (batch.weekdays ?? []) as Weekday[],
        startTime: batch.startTime,
        durationMinutes: batch.durationMinutes,
        timezone: batch.timezone,
        startDate: batch.startDate,
        endDate: batch.endDate,
      },
      payments: own.map((p) => ({
        id: p.id,
        receiptNumber:
          RECEIPT_STATUSES.includes(p.status) && p.paidAt && p.receiptNumber
            ? p.receiptNumber
            : null,
        at: p.paidAt ?? p.createdAt,
        method: p.method,
        amountPaise: p.amountPaise,
        refundedPaise: p.refundedPaise ?? 0,
        status: p.status,
        instalmentId: p.instalment ? idOf(p.instalment) : null,
      })),
    })
  }
  return records.sort(
    (a, b) =>
      ENROLMENT_GROUP[a.status] - ENROLMENT_GROUP[b.status] ||
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  )
}
