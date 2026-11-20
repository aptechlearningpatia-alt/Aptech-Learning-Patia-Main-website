import type { Format } from '@/i18n/format'
import { type Weekday, zonedTimeToUtc } from '@/lib/time'
import type { Batch, Course } from '@/payload-types'

import {
  batchDisplayStatus,
  type BatchStatus,
  type DisplayStatus,
  offersWaitlist,
  seatsLeft,
} from '../batches/rules'
import { scheduleTags, type ScheduleTag } from '../batches/schedule'
import {
  PLAN_STATUSES,
  type PlanBatch,
  type PlanLevel,
  type PlanStatus,
  type ProgrammePlan,
} from './plan'
import {
  batchPath,
  type BatchType,
  enrolPath,
  instalmentPreview,
  isProgramme,
  type Level,
  levelRoute,
  levelWeeks,
  offeredLevels,
  type PhaseWeeks,
} from './programmes'

/** Everything a public page needs to show one batch, already localized. Never includes the class link. */
export type BatchView = {
  id: number
  code: string
  status: DisplayStatus
  weekdays: Weekday[]
  /** "Mon, Wed and Fri" */
  days: string
  /** "7:30 pm IST" — wall-clock time in the batch's zone, zone named. */
  time: string
  /** "1 hr 30 min" */
  duration: string
  durationMinutes: number
  timezone: string
  /** "26 Oct – 6 Dec 2026" */
  dates: string
  startDate: string
  endDate: string
  /** First class as an ISO instant, for showing the viewer's own local time. */
  firstClassAt: string
  tags: ScheduleTag[]
  capacity: number
  seatsLeft: number
  feePaise: number
  fee: string
  inclusions: string[]
  canEnroll: boolean
  offersWaitlist: boolean
}

export type BatchInput = Pick<
  Batch,
  | 'id'
  | 'code'
  | 'status'
  | 'startDate'
  | 'endDate'
  | 'weekdays'
  | 'startTime'
  | 'durationMinutes'
  | 'timezone'
  | 'capacity'
  | 'feePaise'
  | 'inclusions'
  | 'enrollmentOpensAt'
  | 'enrollmentClosesAt'
>

/** Public view of a batch, or null for drafts (never shown). */
export function toBatchView(
  batch: BatchInput,
  { seatsTaken, now, format }: { seatsTaken: number; now: Date; format: Format },
): BatchView | null {
  const statusInput = {
    status: batch.status as BatchStatus,
    capacity: batch.capacity,
    seatsTaken,
    enrollmentOpensAt: batch.enrollmentOpensAt ? new Date(batch.enrollmentOpensAt) : null,
    enrollmentClosesAt: batch.enrollmentClosesAt ? new Date(batch.enrollmentClosesAt) : null,
    now,
  }
  const status = batchDisplayStatus(statusInput)
  if (!status) return null

  const weekdays = (batch.weekdays ?? []) as Weekday[]
  const feePaise = batch.feePaise ?? 0

  return {
    id: batch.id,
    code: batch.code,
    status,
    weekdays,
    days: format.days(weekdays),
    time: format.zonedTime(batch.startTime, batch.timezone, batch.startDate),
    duration: format.duration(batch.durationMinutes),
    durationMinutes: batch.durationMinutes,
    timezone: batch.timezone,
    dates: format.dateRange(batch.startDate, batch.endDate),
    startDate: batch.startDate,
    endDate: batch.endDate,
    firstClassAt: zonedTimeToUtc(batch.startDate, batch.startTime, batch.timezone).toISOString(),
    tags: scheduleTags(weekdays, batch.startTime),
    capacity: batch.capacity,
    seatsLeft: seatsLeft(batch.capacity, seatsTaken),
    feePaise,
    fee: format.money(feePaise),
    inclusions: (batch.inclusions ?? []).map((i) => i.item),
    canEnroll: status === 'open',
    offersWaitlist: offersWaitlist(statusInput),
  }
}

/** Lowest fee among batches a visitor can act on (open or upcoming). */
export function lowestFee(batches: BatchView[]): BatchView['feePaise'] | null {
  const relevant = batches.filter((b) => b.status === 'open' || b.status === 'upcoming')
  if (!relevant.length) return null
  return Math.min(...relevant.map((b) => b.feePaise))
}

/** The batch to highlight: the first open one, else the first upcoming one. */
export function nextBatch(batches: BatchView[]): BatchView | undefined {
  return batches.find((b) => b.status === 'open') ?? batches.find((b) => b.status === 'upcoming')
}

/** What toPlanBatch reads from a batch document. */
export type PlanBatchInput = BatchInput & Pick<Batch, 'level' | 'batchType'>

/**
 * A batch as "Build your plan" lists it, or null when the plan doesn't list it
 * (no level or batch type, or its visitor status is closed or cancelled).
 */
export function toPlanBatch(
  batch: PlanBatchInput,
  view: BatchView,
  courseSlug: string,
  format: Format,
): PlanBatch | null {
  const status = view.status as PlanStatus
  if (!batch.level || !batch.batchType || !PLAN_STATUSES.includes(status)) return null
  return {
    code: batch.code,
    level: batch.level,
    type: batch.batchType,
    status,
    startDate: batch.startDate,
    endDate: batch.endDate,
    weekdays: view.weekdays,
    startTime: batch.startTime,
    durationMinutes: batch.durationMinutes,
    timezone: batch.timezone,
    firstClassAt: view.firstClassAt,
    starts: format.startDay(batch.startDate),
    dates: view.dates,
    days: format.dayPattern(view.weekdays),
    time: format.zonedTimeRange(
      batch.startTime,
      batch.durationMinutes,
      batch.timezone,
      batch.startDate,
    ),
    seatsLeft: view.seatsLeft,
    feePaise: view.feePaise,
    fee: view.fee,
    instalment: format.money(instalmentPreview(view.feePaise)),
    inclusions: view.inclusions,
    href: batchPath(courseSlug, batch.code),
    enrolHref: enrolPath(courseSlug, batch.code),
  }
}

/** The levels a programme offers (those with phases), each with its weeks, phases and lowest listed fee. */
export function toPlanLevels(
  phases: readonly PhaseWeeks[] | null | undefined,
  batches: readonly PlanBatch[],
  format: Format,
): PlanLevel[] {
  return offeredLevels(phases).map((level) => {
    const fees = batches.filter((b) => b.level === level).map((b) => b.feePaise)
    const lowest = fees.length ? Math.min(...fees) : null
    return {
      level,
      weeks: levelWeeks(phases, level),
      phases: levelRoute(phases, level).length,
      fee: lowest === null ? null : format.money(lowest),
      feeVaries: fees.some((fee) => fee !== lowest),
    }
  })
}

/**
 * "Build your plan" for a programme from its batch documents and their live
 * views; batches at levels it doesn't offer are left out.
 */
export function toProgrammePlan(
  programme: { slug?: string | null; phases?: readonly PhaseWeeks[] | null },
  rows: { batch: PlanBatchInput; view: BatchView }[],
  format: Format,
): ProgrammePlan {
  const slug = programme.slug ?? ''
  const offered = offeredLevels(programme.phases)
  const batches = rows
    .map(({ batch, view }) => toPlanBatch(batch, view, slug, format))
    .filter((b): b is PlanBatch => b !== null && offered.includes(b.level))
    .sort(
      (a, b) =>
        a.startDate.localeCompare(b.startDate) ||
        a.firstClassAt.localeCompare(b.firstClassAt) ||
        a.code.localeCompare(b.code),
    )
  const levels = toPlanLevels(programme.phases, batches, format)
  const [first, ...rest] = batches
  const inclusions = first
    ? first.inclusions.filter((item) => rest.every((b) => b.inclusions.includes(item)))
    : []
  return { slug, levels, batches, inclusions, feesByLevel: levels.every((l) => !l.feeVaries) }
}

/** What toEnrolBatchFacts reads from a batch document (never the class link). */
export type EnrolBatchInput = Pick<
  Batch,
  | 'code'
  | 'level'
  | 'batchType'
  | 'startDate'
  | 'endDate'
  | 'weekdays'
  | 'startTime'
  | 'durationMinutes'
  | 'timezone'
  | 'inclusions'
>

/** A batch as the enrol summary and the done step show it, for any course. Plain data, safe for client components. */
export type EnrolBatchFacts = {
  /** As stored, e.g. "AIML-BEG-WKD". */
  code: string
  level: Level | null
  type: BatchType | null
  /** Weeks at the batch's level for a programme, else the course's length in weeks; null when unknown. */
  weeks: number | null
  /** "Mon 30 Nov 2026" */
  starts: string
  /** "30 Nov 2026 – 16 May 2027" */
  dates: string
  /** "Mon / Wed / Fri" */
  days: string
  /** "7:00 – 9:00 pm IST": the class time in the batch's own timezone, zone named. */
  time: string
  /** The first class as an ISO instant (the viewer's own time). */
  firstClassAt: string
  timezone: string
  inclusions: string[]
}

/** The enrol flow's facts about a batch (M25). */
export function toEnrolBatchFacts(
  batch: EnrolBatchInput,
  course: Pick<Course, 'phases' | 'durationWeeks'>,
  format: Format,
): EnrolBatchFacts {
  const level = batch.level ?? null
  const programmeWeeks = level && isProgramme(course) ? levelWeeks(course.phases, level) : 0
  const weekdays = (batch.weekdays ?? []) as Weekday[]
  return {
    code: batch.code,
    level,
    type: batch.batchType ?? null,
    weeks: programmeWeeks || course.durationWeeks || null,
    starts: format.startDay(batch.startDate),
    dates: format.dateRange(batch.startDate, batch.endDate),
    days: format.dayPattern(weekdays),
    time: format.zonedTimeRange(
      batch.startTime,
      batch.durationMinutes,
      batch.timezone,
      batch.startDate,
    ),
    firstClassAt: zonedTimeToUtc(batch.startDate, batch.startTime, batch.timezone).toISOString(),
    timezone: batch.timezone,
    inclusions: (batch.inclusions ?? []).map((i) => i.item.trim()).filter(Boolean),
  }
}

/** A batch on steps 2–3: its facts plus the live visitor status, seats and fee. */
export type EnrolBatch = EnrolBatchFacts & {
  id: number
  status: DisplayStatus
  seatsLeft: number
  feePaise: number
  /** "₹34,999" */
  fee: string
  /** ISO calendar dates: the instalment schedule falls between them (M26). */
  startDate: string
  endDate: string
}

/** The enrol flow's view of a batch with live seats (M25). */
export function toEnrolBatch(
  batch: EnrolBatchInput & { id: number },
  view: BatchView,
  course: Pick<Course, 'phases' | 'durationWeeks'>,
  format: Format,
): EnrolBatch {
  return {
    ...toEnrolBatchFacts(batch, course, format),
    id: batch.id,
    status: view.status,
    seatsLeft: view.seatsLeft,
    feePaise: view.feePaise,
    fee: view.fee,
    startDate: batch.startDate,
    endDate: batch.endDate,
  }
}
