import type { Payload, Where } from 'payload'

import { createFormat, type Format } from '@/i18n/format'
import { daysBetween, type ISODate, todayIn } from '@/lib/time'

import type { Batch, Course } from '@/payload-types'

import { getSeatsTaken } from '../batches/seats'
import { type CatalogFilters, DURATION_BUCKETS, matchesBatchFilters } from './filters'
import type { FinderBatchInput } from './finder'
import type { PlanProgrammeSource, ProgrammePlan } from './plan'
import { searchCourseIds } from './search'
import {
  type BatchView,
  type EnrolBatch,
  toBatchView,
  toEnrolBatch,
  toProgrammePlan,
} from './views'

const byTitle = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

/** Read as an anonymous visitor: access control on, no user. */
const PUBLIC = { overrideAccess: false } as const

/** How to render views: the current time and the visitor's locale. */
export type ViewContext = { now?: Date; format?: Format }

/** Turn batch documents into localized public views, with live seat counts. */
export async function toBatchViews(
  payload: Payload,
  batches: Batch[],
  { now = new Date(), format = createFormat() }: ViewContext = {},
): Promise<BatchView[]> {
  const seats = await getSeatsTaken(
    payload,
    batches.map((b) => b.id),
  )
  return batches
    .map((b) => toBatchView(b, { seatsTaken: seats.get(b.id) ?? 0, now, format }))
    .filter((v): v is BatchView => v !== null)
}

/** Non-draft batches of the given courses, soonest first (one query). */
export async function batchDocsForCourses(payload: Payload, courseIds: number[]): Promise<Batch[]> {
  if (!courseIds.length) return []
  const { docs } = await payload.find({
    collection: 'batches',
    where: { course: { in: courseIds } },
    sort: 'startDate',
    depth: 0,
    pagination: false,
    ...PUBLIC,
  })
  return docs
}

/** Public views of batch documents, grouped by course id. */
export async function viewsByCourse(
  payload: Payload,
  docs: Batch[],
  context: ViewContext = {},
): Promise<Map<number, BatchView[]>> {
  const views = await toBatchViews(payload, docs, context)
  const byCourse = new Map<number, BatchView[]>()
  for (const doc of docs) {
    const view = views.find((v) => v.id === doc.id)
    const courseId = typeof doc.course === 'object' ? doc.course.id : doc.course
    if (view) byCourse.set(courseId, [...(byCourse.get(courseId) ?? []), view])
  }
  return byCourse
}

export async function batchViewsByCourse(
  payload: Payload,
  courseIds: number[],
  context: ViewContext = {},
): Promise<Map<number, BatchView[]>> {
  return viewsByCourse(payload, await batchDocsForCourses(payload, courseIds), context)
}

export type CatalogResult = { courses: Course[]; batches: Map<number, BatchView[]> }

/**
 * Courses matching a search and filters, as a visitor would see them.
 * With a search, results are ordered best match first; otherwise by title.
 */
export async function findCourses(
  payload: Payload,
  filters: CatalogFilters,
  { now = new Date(), format }: ViewContext = {},
): Promise<CatalogResult> {
  const and: Where[] = []

  let rankedIds: number[] | null = null
  if (filters.q) {
    rankedIds = await searchCourseIds(payload, filters.q)
    if (!rankedIds.length) return { courses: [], batches: new Map() }
    and.push({ id: { in: rankedIds } })
  }
  if (filters.category) and.push({ 'category.kind': { equals: filters.category } })
  if (filters.subject) and.push({ 'subject.slug': { equals: filters.subject } })
  if (filters.level) and.push({ level: { equals: filters.level } })
  if (filters.language) and.push({ language: { equals: filters.language } })
  if (filters.duration) {
    const { min, max } = DURATION_BUCKETS[filters.duration]
    and.push({ durationWeeks: { greater_than_equal: min } })
    if (Number.isFinite(max)) and.push({ durationWeeks: { less_than_equal: max } })
  }

  const { docs } = await payload.find({
    collection: 'courses',
    where: and.length ? { and } : {},
    sort: 'title',
    depth: 1,
    pagination: false,
    ...PUBLIC,
  })

  const batches = await batchViewsByCourse(
    payload,
    docs.map((c) => c.id),
    { now, format },
  )
  let courses = docs.filter((c) => matchesBatchFilters(batches.get(c.id) ?? [], filters, now))

  if (rankedIds) {
    const rank = new Map(rankedIds.map((id, index) => [id, index]))
    courses = [...courses].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0))
  } else {
    // Sort here rather than in SQL: the database's collation may be byte order ("SQL" < "Snowflake").
    courses = [...courses].sort((a, b) => byTitle.compare(a.title, b.title))
  }
  return { courses, batches }
}

/** Published courses by slug, in the order given (unknown or draft slugs are skipped). */
export async function findCoursesBySlugs(payload: Payload, slugs: string[]): Promise<Course[]> {
  if (!slugs.length) return []
  const { docs } = await payload.find({
    collection: 'courses',
    where: { slug: { in: slugs } },
    depth: 1,
    pagination: false,
    ...PUBLIC,
  })
  return slugs.map((slug) => docs.find((d) => d.slug === slug)).filter((c): c is Course => !!c)
}

/**
 * The batch documents "Build your plan" may list for a programme, read as an
 * anonymous visitor (access control on: no drafts, no class links): staff
 * status open or scheduled, starting on `today` or later, with a level and a
 * batch type. Soonest first.
 */
export async function planBatchDocs(
  payload: Payload,
  courseId: number,
  today: ISODate,
): Promise<Batch[]> {
  const { docs } = await payload.find({
    collection: 'batches',
    where: {
      and: [
        { course: { equals: courseId } },
        { status: { in: ['open', 'scheduled'] } },
        { startDate: { greater_than_equal: today } },
        { level: { exists: true } },
        { batchType: { exists: true } },
      ],
    },
    sort: 'startDate',
    depth: 0,
    pagination: false,
    joins: false,
    ...PUBLIC,
  })
  return docs
}

/** "Build your plan" for a programme from its batch documents, with live seat counts (never cache the result). */
export async function programmePlan(
  payload: Payload,
  programme: PlanProgrammeSource,
  docs: Batch[],
  { now = new Date(), format = createFormat() }: ViewContext = {},
): Promise<ProgrammePlan> {
  const seats = await getSeatsTaken(
    payload,
    docs.map((b) => b.id),
    now,
  )
  const rows = docs.flatMap((batch) => {
    const view = toBatchView(batch, { seatsTaken: seats.get(batch.id) ?? 0, now, format })
    return view ? [{ batch, view }] : []
  })
  return toProgrammePlan(programme, rows, format)
}

/** A batch document as the enrol flow's details and payment steps show it: live seats and status (never cache the result). Null for drafts. */
export async function enrolBatchView(
  payload: Payload,
  course: Pick<Course, 'phases' | 'durationWeeks'>,
  doc: Batch,
  context: ViewContext = {},
): Promise<EnrolBatch | null> {
  const [view] = await toBatchViews(payload, [doc], context)
  return view ? toEnrolBatch(doc, view, course, context.format ?? createFormat()) : null
}

/**
 * Programme batches a visitor might still join, as an anonymous visitor reads
 * them (access control on: no drafts, no class links): staff status open or
 * scheduled, starting on `today` or later, with a batch type. Soonest first.
 */
export async function programmeBatchDocs(payload: Payload, today: ISODate): Promise<Batch[]> {
  const { docs } = await payload.find({
    collection: 'batches',
    where: {
      and: [
        { status: { in: ['open', 'scheduled'] } },
        { startDate: { greater_than_equal: today } },
        { batchType: { exists: true } },
      ],
    },
    sort: 'startDate',
    depth: 0,
    pagination: false,
    joins: false,
    ...PUBLIC,
  })
  return docs
}

/**
 * The programme finder's batches among `docs` (M23): those of the given
 * programmes with a level and a batch type whose visitor status is open or
 * upcoming. Seats are counted live, so a full batch drops out. Formatted for
 * the visitor; no fee, seats or class link. Never cache the result.
 */
export async function finderBatches(
  payload: Payload,
  docs: Batch[],
  programmeIds: ReadonlySet<number>,
  { now = new Date(), format = createFormat() }: ViewContext = {},
): Promise<FinderBatchInput[]> {
  const courseOf = (batch: Batch) =>
    typeof batch.course === 'object' ? batch.course.id : batch.course
  const mine = docs.filter((b) => b.level && b.batchType && programmeIds.has(courseOf(b)))
  const seats = await getSeatsTaken(
    payload,
    mine.map((b) => b.id),
    now,
  )
  return mine.flatMap((batch): FinderBatchInput[] => {
    const view = toBatchView(batch, { seatsTaken: seats.get(batch.id) ?? 0, now, format })
    if (!view || (view.status !== 'open' && view.status !== 'upcoming')) return []
    return [
      {
        id: batch.id,
        courseId: courseOf(batch),
        code: batch.code,
        level: batch.level!,
        type: batch.batchType!,
        status: view.status,
        startDate: batch.startDate,
        firstClassAt: view.firstClassAt,
        timezone: batch.timezone,
        starts: format.startDay(batch.startDate),
        days: format.dayPattern(view.weekdays),
        dayList: format.days(view.weekdays),
        time: format.zonedTimeRange(
          batch.startTime,
          batch.durationMinutes,
          batch.timezone,
          batch.startDate,
        ),
        daysAway: Math.max(0, daysBetween(todayIn(batch.timezone, now), batch.startDate)),
        perWeek: view.weekdays.length,
        hoursPerWeek: Math.round((view.weekdays.length * batch.durationMinutes) / 60),
        evening: Number(batch.startTime.slice(0, 2)) >= 17,
      },
    ]
  })
}
