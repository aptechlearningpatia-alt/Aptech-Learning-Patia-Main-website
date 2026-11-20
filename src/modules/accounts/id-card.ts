/**
 * The student ID card (M28): what the learner's own card shows, the random
 * code behind its QR, and what the public check may say about a code.
 *
 * Not `server-only` and free of React-PDF: E2E helpers import it lazily.
 */
import { randomBytes } from 'node:crypto'

import { sql } from '@payloadcms/db-postgres'
import { createTranslator } from 'next-intl'
import type { Payload } from 'payload'

import { defaultLocale, type Locale } from '@/i18n/config'
import { createFormat } from '@/i18n/format'
import { catalogs } from '@/i18n/messages'
import { txDb, withTransaction } from '@/lib/db'
import { env } from '@/lib/env'
import { qrPath } from '@/lib/qr'
import { DEFAULT_TIMEZONE, type ISODate, todayIn, type Weekday } from '@/lib/time'
import { initials } from '@/lib/utils'
import type { BatchType, Level } from '@/modules/catalog/programmes'
import type { SubjectTone } from '@/modules/catalog/tones'
import type { Batch, Course, Enrollment, User } from '@/payload-types'

import {
  type CardEnrolment,
  type CardState,
  cardValidity,
  firstNameAndInitial,
  ID_CARD_TOKEN,
  idCheckPath,
  primaryEnrolment,
} from './id-card-rules'

/** Everything the card shows, formatted. Plain strings: safe to hand to the page and the PDF. */
export type IdCardView = {
  studentId: string
  name: string
  /** Up to two initials for the portrait ring. */
  initials: string
  /** "Aug 2026": the month the account was created (IST). */
  learnerSince: string
  state: CardState
  programme: { title: string; tone: SubjectTone | null } | null
  /** "Intermediate" */
  level: string | null
  /** "Weekend · Sat / Sun, 10:00 am – 1:00 pm IST" */
  batch: string | null
  /** "Dec 2027", or null when the ID isn't active yet. */
  validUntil: string | null
  /** "/id/<token>" — the QR's target on this site. */
  verifyPath: string
  /** The absolute URL in the QR code. */
  verifyUrl: string
  qr: { size: number; path: string }
  /** "LH26-00142.pdf" */
  fileName: string
}

/** What the public check may show for a code — nothing else ever leaves the server. */
export type IdCheckView = {
  state: CardState
  studentId: string
  /** "Priyanka S." — only while the ID is active. */
  holder: string | null
  /** While active or expired. */
  programme: { title: string; tone: SubjectTone | null } | null
  /** "Dec 2027" while active or expired. */
  validUntil: string | null
  /** "Mon 9 Nov 2026" (IST). */
  checkedOn: string
}

/** A fresh ID card code: 128 random bits as 22 base64url characters. */
export function newIdCardToken(): string {
  return randomBytes(16).toString('base64url')
}

/**
 * The learner's ID card code, created the first time it is needed. Concurrent
 * first calls end with the same code (the update keeps a code already there).
 * Bookkeeping: no hooks run and `updatedAt` doesn't change.
 */
export async function ensureIdCardToken(payload: Payload, userId: number): Promise<string> {
  const { docs } = await payload.find({
    collection: 'users',
    where: { id: { equals: userId } },
    select: { idCardToken: true },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  if (docs[0]?.idCardToken) return docs[0].idCardToken
  const rows = await withTransaction(payload, async (req) => {
    const db = await txDb(req)
    const result = await db.execute(
      sql`update users set id_card_token = coalesce(id_card_token, ${newIdCardToken()}) where id = ${userId} returning id_card_token`,
    )
    return result.rows as { id_card_token: string | null }[]
  })
  if (!rows[0]?.id_card_token) throw new Error('No such user')
  return String(rows[0].id_card_token)
}

/** An enrolment the card can show, with the batch and programme facts it prints. */
type CardSource = CardEnrolment & {
  course: { title: string; tone: SubjectTone | null; level: Course['level'] | null }
  batch: {
    level: Level | null
    batchType: BatchType | null
    weekdays: Weekday[]
    startTime: string
    durationMinutes: number
    timezone: string
    startDate: ISODate
  }
}

const idOf = (value: number | { id: number } | null | undefined) =>
  value == null ? null : typeof value === 'object' ? value.id : value

/**
 * The batches and programmes of the given enrolments, read by id (system read,
 * only the fields the card prints — never class links or fees). Enrolments
 * whose batch or programme is missing are left out.
 */
async function cardSources(
  payload: Payload,
  enrolments: Pick<Enrollment, 'status' | 'batch' | 'course'>[],
): Promise<CardSource[]> {
  const batchIds = [...new Set(enrolments.map((e) => idOf(e.batch)).filter((id) => id != null))]
  const courseIds = [...new Set(enrolments.map((e) => idOf(e.course)).filter((id) => id != null))]
  if (!batchIds.length || !courseIds.length) return []
  const [batches, courses] = await Promise.all([
    payload.find({
      collection: 'batches',
      where: { id: { in: batchIds } },
      select: {
        status: true,
        startDate: true,
        endDate: true,
        level: true,
        batchType: true,
        weekdays: true,
        startTime: true,
        durationMinutes: true,
        timezone: true,
      },
      depth: 0,
      pagination: false,
      overrideAccess: true,
    }),
    payload.find({
      collection: 'courses',
      where: { id: { in: courseIds } },
      select: { title: true, tone: true, level: true },
      depth: 0,
      pagination: false,
      overrideAccess: true,
    }),
  ])
  const batchById = new Map(batches.docs.map((b) => [b.id, b as Batch]))
  const courseById = new Map(courses.docs.map((c) => [c.id, c as Course]))
  const sources: CardSource[] = []
  for (const enrolment of enrolments) {
    const batch = batchById.get(idOf(enrolment.batch) ?? -1)
    const course = courseById.get(idOf(enrolment.course) ?? -1)
    if (!batch || !course) continue
    sources.push({
      status: enrolment.status,
      batchStatus: batch.status,
      startDate: batch.startDate,
      endDate: batch.endDate,
      course: { title: course.title, tone: course.tone ?? null, level: course.level ?? null },
      batch: {
        level: batch.level ?? null,
        batchType: batch.batchType ?? null,
        weekdays: batch.weekdays,
        startTime: batch.startTime,
        durationMinutes: batch.durationMinutes,
        timezone: batch.timezone,
        startDate: batch.startDate,
      },
    })
  }
  return sources
}

/** The programme, level and batch line the card prints for one enrolment. */
function formatProgramme(source: CardSource, locale: Locale) {
  const format = createFormat(locale)
  const labels = createTranslator({ locale, messages: catalogs[locale], namespace: 'labels' })
  const t = createTranslator({ locale, messages: catalogs[locale], namespace: 'idCard' })
  const schedule = createTranslator({ locale, messages: catalogs[locale], namespace: 'schedule' })
  const { batch, course } = source
  const levelKey = batch.level ?? course.level
  const days = format.dayPattern(batch.weekdays)
  const time = format.zonedTimeRange(
    batch.startTime,
    batch.durationMinutes,
    batch.timezone,
    batch.startDate,
  )
  return {
    programme: { title: course.title, tone: course.tone },
    level: levelKey ? labels(`level.${levelKey}`) : null,
    batch: batch.batchType
      ? t('batchLine', { type: labels(`batchType.${batch.batchType}`), days, time })
      : schedule('dayTime', { days, time }),
  }
}

/**
 * The signed-in student's own ID card; null for accounts without a student ID
 * (staff, instructors, admins — no code is created for them). Never cached.
 */
export async function getIdCard(
  payload: Payload,
  user: User,
  locale: Locale = defaultLocale,
  now: Date = new Date(),
): Promise<IdCardView | null> {
  if (user.role !== 'student' || !user.studentId) return null
  const token = await ensureIdCardToken(payload, user.id)
  const { docs } = await payload.find({
    collection: 'enrollments',
    where: { student: { equals: user.id }, status: { in: ['confirmed', 'completed'] } },
    depth: 0,
    pagination: false,
    user,
    overrideAccess: false,
  })
  const sources = await cardSources(payload, docs)
  const today = todayIn(DEFAULT_TIMEZONE, now)
  const validity = cardValidity(sources, today)
  const primary = primaryEnrolment(sources, today)
  const format = createFormat(locale)
  const verifyPath = idCheckPath(token)
  const verifyUrl = new URL(verifyPath, env.NEXT_PUBLIC_SERVER_URL).toString()
  const shown = primary ? formatProgramme(primary, locale) : null
  return {
    studentId: user.studentId,
    name: user.name,
    initials: initials(user.name) || '?',
    learnerSince: format.date(todayIn(DEFAULT_TIMEZONE, new Date(user.createdAt)), 'monthYear'),
    state: validity.state,
    programme: shown?.programme ?? null,
    level: shown?.level ?? null,
    batch: shown?.batch ?? null,
    validUntil: validity.validUntil && format.date(validity.validUntil, 'monthYear'),
    verifyPath,
    verifyUrl,
    qr: qrPath(verifyUrl),
    fileName: `${user.studentId}.pdf`,
  }
}

/**
 * What the public check may show for a code: null when no student has it.
 * Reads only the fields it shows, and builds its answer field by field.
 */
export async function getIdCheck(
  payload: Payload,
  token: string,
  locale: Locale = defaultLocale,
  now: Date = new Date(),
): Promise<IdCheckView | null> {
  if (!ID_CARD_TOKEN.test(token)) return null
  const { docs } = await payload.find({
    collection: 'users',
    where: { idCardToken: { equals: token } },
    select: { name: true, role: true, studentId: true },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const holder = docs[0]
  if (!holder || holder.role !== 'student' || !holder.studentId) return null
  const enrolments = await payload.find({
    collection: 'enrollments',
    where: { student: { equals: holder.id }, status: { in: ['confirmed', 'completed'] } },
    select: { status: true, batch: true, course: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  const sources = await cardSources(payload, enrolments.docs)
  const today = todayIn(DEFAULT_TIMEZONE, now)
  const validity = cardValidity(sources, today)
  const primary = primaryEnrolment(sources, today)
  const format = createFormat(locale)
  return {
    state: validity.state,
    studentId: holder.studentId,
    holder: validity.state === 'active' ? firstNameAndInitial(holder.name) : null,
    programme:
      validity.state !== 'inactive' && primary
        ? { title: primary.course.title, tone: primary.course.tone }
        : null,
    validUntil: validity.validUntil && format.date(validity.validUntil, 'monthYear'),
    checkedOn: format.startDay(today),
  }
}
