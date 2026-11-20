import type { ISODate, TimeOfDay, Weekday } from '@/lib/time'

import {
  BATCH_TYPES,
  type BatchType,
  type Level,
  type PhaseWeeks,
  type PlanParams,
} from './programmes'

/*
 * "Build your plan" (M22, D69): a programme's levels and listed batches, and
 * the rules that pick what is shown. Pure functions; the page and the browser
 * use the same ones.
 */

/** Visitor statuses the plan lists. Closed and cancelled batches are left out. */
export const PLAN_STATUSES = ['open', 'upcoming', 'full'] as const
export type PlanStatus = (typeof PLAN_STATUSES)[number]

/** At or below this many seats left, the count is highlighted ("Only 3 seats left"). */
export const FEW_SEATS = 5

/** What a plan is built for: a programme's id, slug and phases (a Course or a ProgrammeDetail). */
export type PlanProgrammeSource = {
  id: number
  slug?: string | null
  phases?: readonly PhaseWeeks[] | null
}

/** One batch in "Build your plan": plain data, already formatted, safe for client components. Never the class link. */
export type PlanBatch = {
  /** As stored, e.g. "AIML-BEG-WKD"; URLs use it in lowercase. */
  code: string
  level: Level
  type: BatchType
  status: PlanStatus
  startDate: ISODate
  endDate: ISODate
  weekdays: Weekday[]
  startTime: TimeOfDay
  durationMinutes: number
  timezone: string
  /** The first class as an ISO instant (ordering; the viewer's own time). */
  firstClassAt: string
  /** "Mon 30 Nov 2026" */
  starts: string
  /** "30 Nov 2026 – 16 May 2027" */
  dates: string
  /** "Mon / Wed / Fri" */
  days: string
  /** "7:00 – 9:00 pm IST": the class time in the batch's own timezone, zone named. */
  time: string
  seatsLeft: number
  feePaise: number
  /** "₹34,999" */
  fee: string
  /** One of INSTALMENT_COUNT parts, rounded up to a whole rupee: "₹11,667". */
  instalment: string
  inclusions: string[]
  /** The batch's own page. */
  href: string
  /** Its checkout (sign-in first). */
  enrolHref: string
}

/** A level as the plan offers it. */
export type PlanLevel = {
  level: Level
  weeks: number
  /** How many phases the level runs. */
  phases: number
  /** The lowest fee of the level's listed batches ("₹34,999"); null when none is listed. */
  fee: string | null
  /** Whether the level's listed batches cost different amounts (shown as "from ₹…"). */
  feeVaries: boolean
}

/** Everything "Build your plan" shows for one programme. */
export type ProgrammePlan = {
  slug: string
  /** Offered levels (with phases), in LEVELS order. */
  levels: PlanLevel[]
  /** Listed batches, soonest first. */
  batches: PlanBatch[]
  /** What every listed batch includes, in the first batch's order. */
  inclusions: string[]
  /** True when fees differ only between levels (the lede then says "depends on your level"). */
  feesByLevel: boolean
}

/** What the plan shows: the visitor's picks, or the defaults. `batch` is null when nothing can be picked. */
export type PlanSelection = { level: Level | null; type: BatchType | null; batch: PlanBatch | null }

/** Open batches can be enrolled in now and upcoming ones picked (to be notified); full ones never. */
export function isSelectable(batch: Pick<PlanBatch, 'status'>): boolean {
  return batch.status === 'open' || batch.status === 'upcoming'
}

/** Batch types with at least one listed batch at a level, in BATCH_TYPES order. */
export function planTypes(batches: readonly PlanBatch[], level: Level | null): BatchType[] {
  return BATCH_TYPES.filter((type) => batches.some((b) => b.level === level && b.type === type))
}

/** The listed batches of one level and batch type, soonest first. */
export function planBatches(
  batches: readonly PlanBatch[],
  level: Level | null,
  type: BatchType | null,
): PlanBatch[] {
  return batches.filter((b) => b.level === level && b.type === type)
}

/** The batch picked by default among `batches`: the soonest open one, else the soonest upcoming one. */
export function defaultBatch(batches: readonly PlanBatch[]): PlanBatch | null {
  return (
    batches.find((b) => b.status === 'open') ?? batches.find((b) => b.status === 'upcoming') ?? null
  )
}

/**
 * Which level, batch type and batch to show.
 * - A requested `batch` wins when it is listed and matches the requested
 *   level and type (each may be absent): its level and type are used. A full
 *   batch is never picked; the default batch of its kind is.
 * - Otherwise: the requested level if offered, else the first level with a
 *   pickable batch, else the first level; the requested type if that level
 *   lists it, else the first type with a pickable batch, else the first listed
 *   type; then the default batch of that level and type (or none).
 */
export function resolvePlan(
  plan: Pick<ProgrammePlan, 'levels' | 'batches'>,
  request: PlanParams,
): PlanSelection {
  const offered = plan.levels.map((l) => l.level)
  const pickable = (level: Level, type?: BatchType) =>
    plan.batches.some((b) => b.level === level && (!type || b.type === type) && isSelectable(b))
  const named = request.batch
    ? plan.batches.find(
        (b) =>
          b.code.toLowerCase() === request.batch &&
          offered.includes(b.level) &&
          (!request.level || request.level === b.level) &&
          (!request.type || request.type === b.type),
      )
    : undefined

  const level =
    named?.level ??
    (request.level && offered.includes(request.level) ? request.level : null) ??
    offered.find((l) => pickable(l)) ??
    offered[0] ??
    null
  const types = planTypes(plan.batches, level)
  const type =
    named?.type ??
    (request.type && types.includes(request.type) ? request.type : null) ??
    types.find((t) => level !== null && pickable(level, t)) ??
    types[0] ??
    null
  const batch =
    named && isSelectable(named) ? named : defaultBatch(planBatches(plan.batches, level, type))
  return { level, type, batch }
}

/** A selection as URL parameters (what links and the address bar carry). */
export function selectionParams(selection: PlanSelection): PlanParams {
  return {
    level: selection.level,
    type: selection.type,
    batch: selection.batch ? selection.batch.code.toLowerCase() : null,
  }
}
