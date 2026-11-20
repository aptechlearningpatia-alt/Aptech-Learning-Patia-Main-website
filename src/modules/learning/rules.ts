import { z } from 'zod'

import { addDays, type ISODate } from '@/lib/time'
import {
  type Level,
  levelRoute,
  offeredLevels,
  type PhaseWeeks,
} from '@/modules/catalog/programmes'
import { learningPausedForPayment } from '@/modules/enrollment/rules'
import type { ClassSession } from '@/payload-types'

/** The class link opens this long before a class starts… */
export const JOIN_OPENS_MINUTES = 30
/** …and stays open this long after its scheduled end (classes overrun). */
export const JOIN_CLOSES_AFTER_MINUTES = 30

export type JoinWindow = 'not_yet' | 'open' | 'over' | 'cancelled'

/** Whether a learner may join a class right now. */
export function joinWindow(
  session: { startsAt: string; endsAt: string; status: string },
  now = new Date(),
): JoinWindow {
  if (session.status === 'cancelled') return 'cancelled'
  const opens = new Date(session.startsAt).getTime() - JOIN_OPENS_MINUTES * 60_000
  const closes = new Date(session.endsAt).getTime() + JOIN_CLOSES_AFTER_MINUTES * 60_000
  if (now.getTime() < opens) return 'not_yet'
  if (now.getTime() > closes) return 'over'
  return 'open'
}

/** "Class N" numbers per batch, in schedule order, skipping cancelled classes. */
export function classNumbers(
  sessions: Pick<ClassSession, 'id' | 'batch' | 'status' | 'startsAt'>[],
) {
  const numbers = new Map<number, number>()
  const counts = new Map<number, number>()
  for (const s of [...sessions].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
    if (s.status === 'cancelled') continue
    const batchId = typeof s.batch === 'object' ? s.batch.id : s.batch
    const n = (counts.get(batchId) ?? 0) + 1
    counts.set(batchId, n)
    numbers.set(s.id, n)
  }
  return numbers
}

/* ---------- Practice (SPEC D56) ---------- */

/** How a unit is answered: written answers, one project/repository link, or both. */
export const ANSWER_FORMATS = ['text', 'link', 'text_and_link'] as const
export type AnswerFormat = (typeof ANSWER_FORMATS)[number]

export const PRACTICE_STATUSES = ['draft', 'submitted', 'accepted', 'changes_requested'] as const
export type PracticeStatus = (typeof PRACTICE_STATUSES)[number]
export type PracticeEvent = 'save' | 'submit' | 'accept' | 'request_changes'

const PRACTICE_TRANSITIONS: Record<
  PracticeStatus,
  Partial<Record<PracticeEvent, PracticeStatus>>
> = {
  draft: { save: 'draft', submit: 'submitted' },
  // Feedback asked for changes: the learner edits (the feedback stays in view) and submits again.
  changes_requested: { save: 'changes_requested', submit: 'submitted' },
  submitted: { accept: 'accepted', request_changes: 'changes_requested' },
  accepted: {},
}

/** The status after an event, or null when it isn't allowed (e.g. editing accepted work). */
export function nextPracticeStatus(
  from: PracticeStatus,
  event: PracticeEvent,
): PracticeStatus | null {
  return PRACTICE_TRANSITIONS[from][event] ?? null
}

/** A unit for the last class (with no due days of its own) stays open this long. */
export const LAST_UNIT_DUE_DAYS = 7
const DAY = 86_400_000

/**
 * When a unit opens and is due in one batch: it opens when the batch's class
 * with the unit's number starts (cancelled classes don't count) and is due
 * when the next class starts, or after the unit's own days. Null when the
 * batch's schedule never reaches that class.
 */
export function unitWindow(
  unit: { classNumber: number; dueDays?: number | null },
  classStarts: string[],
): { opensAt: string; dueAt: string } | null {
  const opensAt = classStarts[unit.classNumber - 1]
  if (!opensAt) return null
  const next = classStarts[unit.classNumber]
  const days = unit.dueDays ?? (next ? null : LAST_UNIT_DUE_DAYS)
  const dueAt = days ? new Date(new Date(opensAt).getTime() + days * DAY).toISOString() : next!
  return { opensAt, dueAt }
}

/** Whether a unit is done for a learner: a staff correction wins, otherwise the unit's rule. */
export function unitComplete(
  unit: { completion: 'submission' | 'acceptance' },
  submission:
    | {
        status: PracticeStatus
        firstSubmittedAt?: string | null
        completionOverride?: 'complete' | 'incomplete' | null
      }
    | null
    | undefined,
): boolean {
  if (!submission) return false
  if (submission.completionOverride) return submission.completionOverride === 'complete'
  return unit.completion === 'acceptance'
    ? submission.status === 'accepted'
    : !!submission.firstSubmittedAt
}

export type CourseProgress = { done: number; total: number; percent: number }

/**
 * Course progress: required units done over the required units the batch's
 * schedule reaches. Optional units never change it. Null when there are none.
 */
export function courseProgress(
  units: { id: number; required?: boolean | null }[],
  completeIds: ReadonlySet<number>,
): CourseProgress | null {
  const required = units.filter((u) => u.required !== false)
  if (!required.length) return null
  const done = required.filter((u) => completeIds.has(u.id)).length
  return { done, total: required.length, percent: Math.round((done / required.length) * 100) }
}

/** "PS-000123": how a learner quotes a practice submission. */
export const practiceReference = (id: number) => `PS-${String(id).padStart(6, '0')}`

/* ---------- Study streaks (SPEC D57) ---------- */

export type Streak = {
  /** Consecutive study days ending today, or yesterday while today is still open. */
  current: number
  longest: number
  /** Whether today already counts. */
  today: boolean
}

/**
 * A learner's streak from their study days (YYYY-MM-DD, one per date, any
 * order) and today's date in their timezone. A full day without study resets
 * the current streak; the longest is kept.
 */
export function studyStreak(days: string[], today: string): Streak {
  const sorted = [...new Set(days)].sort()
  let longest = 0
  let run = 0
  let previous: string | null = null
  for (const day of sorted) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1
    longest = Math.max(longest, run)
    previous = day
  }
  const last = sorted.at(-1)
  const alive = last === today || last === addDays(today, -1)
  return { current: alive ? run : 0, longest, today: last === today }
}

/* ---------- Roadmap and phase progress (M27, SPEC D83) ---------- */

/** What a learner's route is made of: a programme's phases at their level, or a course's syllabus modules. */
export type RouteKind = 'phase' | 'module'

/**
 * One stretch of the route and its share of the classes (a phase's weeks; 1 for
 * a module). `phase` is a programme phase's number in the course (1 = first;
 * lessons are filed by it, M29); absent for a syllabus module.
 */
export type RouteStep = { title: string; weight: number; phase?: number }

/** A learner's route: its kind and its steps in teaching order. */
export type LearningRoute = { kind: RouteKind; steps: RouteStep[] }

/**
 * A learner's route through a course: for a programme, the phases of the
 * batch's level weighted by their weeks (a batch without a level, or with one
 * the programme doesn't offer, follows the first level it offers); otherwise
 * the syllabus modules, one share each. Null when the course has neither.
 */
export function learningRoute(
  course: {
    phases?: readonly (PhaseWeeks & { title: string })[] | null
    modules?: readonly { title: string }[] | null
  },
  level: Level | null | undefined,
): LearningRoute | null {
  const offered = offeredLevels(course.phases)
  const at = level && offered.includes(level) ? level : offered[0]
  if (at) {
    const numbered = course.phases?.map((phase, i) => ({ ...phase, number: i + 1 }))
    const steps = levelRoute(numbered, at).map((phase) => ({
      title: phase.title,
      weight: phase.levelWeeks,
      phase: phase.number,
    }))
    if (steps.length) return { kind: 'phase', steps }
  }
  const modules = (course.modules ?? []).map((m) => m.title.trim()).filter(Boolean)
  return modules.length
    ? { kind: 'module', steps: modules.map((title) => ({ title, weight: 1 })) }
    : null
}

/**
 * How many of a batch's classes fall in each step: the steps share the classes
 * in proportion to their weights, in order, rounding each step's end so the
 * shares always add up to the number of classes. A step can get none when there
 * are fewer classes than steps.
 */
export function classShares(weights: readonly number[], classes: number): number[] {
  const total = weights.reduce((sum, w) => sum + Math.max(0, w), 0)
  if (!weights.length) return []
  if (total <= 0) return weights.map((_, i) => (i === weights.length - 1 ? classes : 0))
  let cumulative = 0
  let before = 0
  return weights.map((w) => {
    cumulative += Math.max(0, w)
    const end = Math.round((classes * cumulative) / total)
    const share = end - before
    before = end
    return share
  })
}

/** Where a step stands for the learner. */
export type StepState = 'done' | 'catch_up' | 'current' | 'upcoming'

/** One step of a learner's roadmap. */
export type RoadmapStep = {
  title: string
  /** The programme phase's number in the course (1 = first); null for a syllabus module. */
  phase: number | null
  state: StepState
  /** Classes that fall in this step, and how many of them have been held (ended). */
  classes: number
  held: number
  /** Held ÷ classes, 0–100 (rounded); 100 once all its classes are held. */
  percent: number
  /** Required practice units in this step, and how many the learner has completed. */
  tasks: number
  tasksDone: number
  /** Start of the step's first class (ISO), null when no class falls in it. */
  startsAt: string | null
}

/** A learner's roadmap through one batch (learnerRoadmap). */
export type Roadmap = {
  /** Null when the course has no route (no phases, no modules). */
  kind: RouteKind | null
  steps: RoadmapStep[]
  /** The step the learner is in or about to start; null once every step is finished. */
  current: number | null
  /** Classes held (ended) and scheduled, cancelled ones left out. */
  held: number
  total: number
  /** Before the first class starts · while classes remain · after the last one has ended. */
  stage: 'not_started' | 'running' | 'finished'
}

/**
 * A learner's roadmap (M27, D83). The route's steps share the batch's classes
 * (classShares); a class counts as held once it has ended. A step is done when
 * all its classes are held and every required practice unit in it (by class
 * number) is complete; it needs catching up when its classes are held but
 * required practice is still open; it is in progress once one of its classes
 * has started; otherwise it is upcoming. A step with no classes is finished
 * once a later class has started.
 */
export function learnerRoadmap(input: {
  route: LearningRoute | null
  /** The batch's classes in order, cancelled ones left out. */
  classes: readonly { startsAt: string; endsAt: string }[]
  /** The practice units the batch's schedule reaches, with the learner's completion. */
  units: readonly { classNumber: number; required?: boolean | null; complete: boolean }[]
  now: Date
}): Roadmap {
  const at = input.now.getTime()
  const total = input.classes.length
  const held = input.classes.filter((c) => new Date(c.endsAt).getTime() <= at).length
  const started = input.classes.filter((c) => new Date(c.startsAt).getTime() <= at).length
  const route = input.route?.steps ?? []
  const shares = classShares(
    route.map((s) => s.weight),
    total,
  )
  let from = 0
  const steps = route.map((step, i): RoadmapStep => {
    const size = shares[i]!
    const to = from + size // this step's classes are numbers from + 1 … to
    const stepHeld = Math.min(Math.max(held - from, 0), size)
    const finished = size > 0 ? held >= to : started > from
    const required = input.units.filter(
      (u) => u.required !== false && u.classNumber > from && u.classNumber <= to,
    )
    const tasksDone = required.filter((u) => u.complete).length
    const state: StepState = finished
      ? tasksDone < required.length
        ? 'catch_up'
        : 'done'
      : started > from
        ? 'current'
        : 'upcoming'
    const view: RoadmapStep = {
      title: step.title,
      phase: step.phase ?? null,
      state,
      classes: size,
      held: stepHeld,
      percent: finished ? 100 : size ? Math.round((stepHeld / size) * 100) : 0,
      tasks: required.length,
      tasksDone,
      startsAt: size ? input.classes[from]!.startsAt : null,
    }
    from = to
    return view
  })
  const open = steps.findIndex((s) => s.state === 'current' || s.state === 'upcoming')
  return {
    kind: input.route?.kind ?? null,
    steps,
    current: open === -1 ? null : open,
    held,
    total,
    stage: total === 0 || started === 0 ? 'not_started' : held >= total ? 'finished' : 'running',
  }
}

/**
 * The order a learner's enrolments are offered on the dashboard (M27), the
 * same as the student ID card's (M28): batches running today (earliest start
 * first), then those still to start (soonest first), then those that have
 * ended (latest end first); enrolments in a cancelled batch come last; ties go
 * to the newer enrolment. Only confirmed and completed enrolments are kept.
 */
export function boardOrder<
  T extends {
    enrollment: { id: number; status: string }
    batch: { startDate: string; endDate: string; status?: string | null }
  },
>(cards: readonly T[], today: string): T[] {
  const rank = ({ batch }: T) =>
    batch.status === 'cancelled'
      ? 3
      : batch.startDate <= today && today <= batch.endDate
        ? 0
        : batch.startDate > today
          ? 1
          : 2
  return cards
    .filter((c) => c.enrollment.status === 'confirmed' || c.enrollment.status === 'completed')
    .sort((a, b) => {
      const byRank = rank(a) - rank(b)
      if (byRank) return byRank
      const byDate =
        rank(a) >= 2
          ? b.batch.endDate.localeCompare(a.batch.endDate)
          : a.batch.startDate.localeCompare(b.batch.startDate)
      return byDate || b.enrollment.id - a.enrollment.id
    })
}

/** States in which a practice unit is waiting on the learner. */
const WAITING_ON_LEARNER = ['changes_requested', 'draft', 'not_started']

/**
 * The practice units the dashboard lists under "Projects & assignments" (M27):
 * work waiting on the learner, due soonest first (overdue work comes first);
 * then work waiting for review, newest first; then accepted work, most recently
 * reviewed first. Units that haven't opened are left out.
 */
export function pickTasks<
  T extends {
    state: string
    complete: boolean
    dueAt: string
    submission: { submittedAt?: string | null; reviewedAt?: string | null } | null
  },
>(units: readonly T[], limit = 3): T[] {
  const newestFirst = (a?: string | null, b?: string | null) => (b ?? '').localeCompare(a ?? '')
  const open = units
    .filter((u) => WAITING_ON_LEARNER.includes(u.state) && !u.complete)
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
  const waiting = units
    .filter((u) => u.state === 'submitted')
    .sort((a, b) => newestFirst(a.submission?.submittedAt, b.submission?.submittedAt))
  const accepted = units
    .filter((u) => u.state === 'accepted')
    .sort((a, b) => newestFirst(a.submission?.reviewedAt, b.submission?.reviewedAt))
  return [...open, ...waiting, ...accepted].slice(0, limit)
}

/* ---------- Career preparation (SPEC D84, M27) ---------- */

/** What a learner prepares for interviews, in the order the dashboard shows them. */
export const CAREER_PREP_ITEMS = ['resume', 'linkedin', 'portfolio', 'mock_interviews'] as const
export type PrepItem = (typeof CAREER_PREP_ITEMS)[number]

/** Items measured as a count towards a goal ("3 of 5 projects"); the others move through statuses. */
export const COUNTED_PREP_ITEMS: readonly PrepItem[] = ['portfolio', 'mock_interviews']

/** Whether an item is counted towards a goal (portfolio, mock interviews) rather than given a status. */
export const isCountedPrepItem = (item: PrepItem): boolean => COUNTED_PREP_ITEMS.includes(item)

export const CAREER_PREP_STATUSES = ['not_started', 'in_progress', 'in_review', 'done'] as const
export type PrepStatus = (typeof CAREER_PREP_STATUSES)[number]

/** Largest count or goal, and the longest note (characters). */
export const CAREER_PREP_MAX_COUNT = 50
export const CAREER_PREP_MAX_NOTE = 500

/** What is stored for an item (besides who changed it and when). */
export type CareerPrepState = {
  status: PrepStatus
  count: number | null
  goal: number | null
  note: string | null
}

/** A whole number typed into a form; empty means "not given" (never 0). Errors are the field's key. */
const wholeNumber = (min: number, key: 'count' | 'goal') =>
  z.preprocess(
    (v) =>
      v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
        ? undefined
        : Number(typeof v === 'string' ? v.trim() : v),
    z
      .number({ error: key })
      .int({ error: key })
      .min(min, { error: key })
      .max(CAREER_PREP_MAX_COUNT, { error: key })
      .optional(),
  )

/**
 * One update to one item, as it comes from a form or the admin panel. Error
 * messages are catalog keys under teach.career.errors. Status items need a
 * status; counted items need a count and a goal (any status sent is ignored);
 * the note is optional and trimmed (empty = no note).
 */
export const careerPrepUpdate = z
  .object({
    item: z.enum(CAREER_PREP_ITEMS, { error: 'item' }),
    status: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z.enum(CAREER_PREP_STATUSES, { error: 'status' }).optional(),
    ),
    count: wholeNumber(0, 'count'),
    goal: wholeNumber(1, 'goal'),
    // null is accepted too (a parsed update passed on as it is).
    note: z
      .preprocess(
        (v) => (v === null ? undefined : v),
        z.string({ error: 'note' }).trim().max(CAREER_PREP_MAX_NOTE, { error: 'note' }).optional(),
      )
      .transform((v) => v || null),
  })
  .superRefine((v, ctx) => {
    if (isCountedPrepItem(v.item)) {
      if (v.count === undefined) ctx.addIssue({ code: 'custom', path: ['count'], message: 'count' })
      if (v.goal === undefined) ctx.addIssue({ code: 'custom', path: ['goal'], message: 'goal' })
    } else if (v.status === undefined) {
      ctx.addIssue({ code: 'custom', path: ['status'], message: 'status' })
    }
  })
export type CareerPrepUpdate = z.output<typeof careerPrepUpdate>

/**
 * The state an update leads to. Status items keep the chosen status — any
 * status may follow any other, so mentors can correct mistakes — and carry no
 * counts. Counted items take their status from the count: none yet → not
 * started, some → in progress, the goal reached → done (never "in review").
 */
export function nextCareerPrep(update: CareerPrepUpdate): CareerPrepState {
  if (!isCountedPrepItem(update.item))
    return { status: update.status!, count: null, goal: null, note: update.note }
  const count = update.count!
  const goal = update.goal!
  const status: PrepStatus = count === 0 ? 'not_started' : count >= goal ? 'done' : 'in_progress'
  return { status, count, goal, note: update.note }
}

const STATUS_PERCENT: Record<PrepStatus, number> = {
  not_started: 0,
  in_progress: 33,
  in_review: 67,
  done: 100,
}

/** How far along an item is, 0–100, for its bar. An item nobody has updated is 0. */
export function careerPrepPercent(
  item: PrepItem,
  state: Pick<CareerPrepState, 'status' | 'count' | 'goal'> | null,
): number {
  if (!state) return 0
  if (!isCountedPrepItem(item)) return STATUS_PERCENT[state.status]
  if (!state.goal) return 0
  return Math.round((Math.min(state.count ?? 0, state.goal) / state.goal) * 100)
}

/** Whether saving `next` over `current` changes nothing (then nothing is written or audited). */
export const sameCareerPrep = (current: CareerPrepState, next: CareerPrepState): boolean =>
  current.status === next.status &&
  current.count === next.count &&
  current.goal === next.goal &&
  (current.note ?? null) === (next.note ?? null)

// ─── Lessons: recorded video (M29) ───────────────────────────────────────────

/** Where a lesson's video is hosted: Bunny Stream in production, the private bucket for development and tests. */
export const VIDEO_PROVIDERS = ['local', 'bunny'] as const
export type VideoProviderName = (typeof VIDEO_PROVIDERS)[number]

/** Bunny Stream video ids are GUIDs. */
export const BUNNY_VIDEO_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** File types a lesson stored in the site's own bucket can be (they play in every current browser). */
export const LESSON_VIDEO_TYPES = ['video/mp4', 'video/webm'] as const

/** A playback link is issued per request after the access check and stops working after this long. */
export const PLAYBACK_MINUTES = 10

export const LESSON_STATUSES = ['draft', 'published'] as const
export type LessonStatus = (typeof LESSON_STATUSES)[number]

/** A chapter of a lesson video: where it starts, in seconds from the beginning. */
export type LessonChapter = { title: string; startSeconds: number }

/** What is wrong with a lesson's chapter list, or null when it is fine. */
export type ChapterProblem = 'first_not_at_start' | 'not_in_order' | 'past_end'

/**
 * Checks a chapter list against the video's length: the first chapter starts
 * at 0:00, each starts after the one before, and all start before the end.
 * An empty list is fine (the video then has no chapters).
 */
export function chapterProblem(
  chapters: readonly LessonChapter[],
  durationSeconds: number,
): ChapterProblem | null {
  if (!chapters.length) return null
  if (chapters[0].startSeconds !== 0) return 'first_not_at_start'
  for (let i = 1; i < chapters.length; i++)
    if (chapters[i].startSeconds <= chapters[i - 1].startSeconds) return 'not_in_order'
  if (chapters[chapters.length - 1].startSeconds >= durationSeconds) return 'past_end'
  return null
}

/** The index of the chapter playing at `seconds` (the last one that has started), or -1 without chapters. */
export function chapterAt(chapters: readonly LessonChapter[], seconds: number): number {
  let current = -1
  chapters.forEach((c, i) => {
    if (seconds >= c.startSeconds) current = i
  })
  return chapters.length ? Math.max(current, 0) : -1
}

/**
 * The last day (India time) an enrolment's recordings can be watched: the
 * batch's end date plus the course's recording access days. Null when the
 * course sets no limit.
 */
export function recordingsOpenUntil(
  batchEnd: ISODate | null | undefined,
  recordings: { available?: boolean | null; accessDays?: number | null } | null | undefined,
): ISODate | null {
  if (!batchEnd || !recordings?.available || !recordings.accessDays) return null
  return addDays(batchEnd, recordings.accessDays)
}

/**
 * What a viewer may do with a course's lessons: watch them, find them paused
 * because an instalment is overdue (D91; live classes stay open), find the
 * recording period over, or nothing at all.
 */
export type LessonAccess = 'watch' | 'paused' | 'expired' | 'none'

/** One of a learner's enrolments in the lesson's course, as the lesson access rule reads it. */
export type LessonEnrolment = {
  id: number
  reference: string
  status: string
  paymentPlan?: string | null
  balanceStatus?: string | null
  feeStatus?: string | null
  feeGraceUntil?: string | null
  /** From recordingsOpenUntil(); null = no end. */
  openUntil: ISODate | null
}

const LESSON_ENROLMENT_STATUSES = ['confirmed', 'completed']

/**
 * The best access a learner's enrolments in a course give to its lessons
 * (one enrolment that can watch is enough), with the enrolment it comes from.
 * Only confirmed or completed enrolments count; pending, cancelled and
 * refunded ones give nothing.
 */
export function lessonAccess(
  enrolments: readonly LessonEnrolment[],
  today: ISODate,
): { access: LessonAccess; enrolment: LessonEnrolment | null } {
  const counted = enrolments.filter((e) => LESSON_ENROLMENT_STATUSES.includes(e.status))
  const open = counted.filter((e) => !e.openUntil || today <= e.openUntil)
  const watching = open.find((e) => !learningPausedForPayment(e, today))
  if (watching) return { access: 'watch', enrolment: watching }
  if (open.length) return { access: 'paused', enrolment: open[0] }
  if (counted.length) return { access: 'expired', enrolment: counted[0] }
  return { access: 'none', enrolment: null }
}

/** A video position as a clock: 75 → "1:15", 3725 → "1:02:05" (digits only, the same in every locale). */
export function videoClock(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}

/** How many of `lessonIds` are done (the phase card's bar): the count, the total and a whole percent. */
export function lessonProgress(
  lessonIds: readonly number[],
  done: ReadonlySet<number>,
): { done: number; total: number; percent: number } {
  const count = lessonIds.filter((id) => done.has(id)).length
  const total = lessonIds.length
  return { done: count, total, percent: total ? Math.round((count / total) * 100) : 0 }
}

/** The learner's page for a lesson. */
export const lessonPath = (id: number | string): string => `/dashboard/lessons/${id}`

/** Where the lesson page fetches a fresh playback link (JSON) when the current one runs out. */
export const lessonPlaybackPath = (id: number | string): string => `${lessonPath(id)}/playback`

// ─── Lesson notes, resources & assignment (M30) ─────────────────────────────

/**
 * File types a notes page can be: staff upload the lesson notes as page
 * images, in order (D95). No PDF ever reaches the browser.
 */
export const NOTE_PAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const

/** The most pages one lesson's notes can have. */
export const MAX_NOTE_PAGES = 200

/**
 * A notes page link is issued per page after the access check and stops
 * working after this long; the page is watermarked for its viewer on the fly.
 */
export const NOTE_LINK_SECONDS = 120

/** Where the lesson page asks for a notes page (JSON: a fresh, short-lived link). */
export const lessonNotesPath = (id: number | string): string => `${lessonPath(id)}/notes`

/** The watermarked image of one notes page; only valid with its signed `t` token. */
export const lessonNotePagePath = (id: number | string, page: number): string =>
  `${lessonNotesPath(id)}/${page}`

/** What kind of resource a lesson file or link is (the chip on the Resources tab). */
export const MATERIAL_FORMATS = [
  'slides',
  'notebook',
  'dataset',
  'reading',
  'video',
  'other',
] as const
export type MaterialFormat = (typeof MATERIAL_FORMATS)[number]

/**
 * The assignment a lesson opens for a learner: the first of the lesson's
 * practice units that their batch has (units can be limited to one level), or
 * null when none of them reaches the batch.
 */
export function lessonAssignment<T extends { unit: { id: number } }>(
  unitIds: readonly number[],
  batchUnits: readonly T[],
): T | null {
  for (const id of unitIds) {
    const found = batchUnits.find((v) => v.unit.id === id)
    if (found) return found
  }
  return null
}

// ─── Lesson doubts (M30, D96) ───────────────────────────────────────────────

/** A doubt waits for its mentor's answer, then stays answered (the answer can be edited). */
export const DOUBT_STATUSES = ['open', 'answered'] as const
export type DoubtStatus = (typeof DOUBT_STATUSES)[number]

/** What can happen to a doubt: a mentor (or staff) answers it, or edits the answer. */
export type DoubtEvent = 'answer'

/** A doubt's next status, or null when the event isn't allowed from `current`. */
export function nextDoubtStatus(current: DoubtStatus, event: DoubtEvent): DoubtStatus | null {
  if (event === 'answer' && (current === 'open' || current === 'answered')) return 'answered'
  return null
}

/** Doubt length limits (characters, after trimming). */
export const DOUBT_QUESTION_MIN = 10
export const DOUBT_QUESTION_MAX = 1000
export const DOUBT_ANSWER_MAX = 3000

/** A learner may ask this many doubts per window (all lessons together). */
export const DOUBT_RATE_LIMIT = { windowMinutes: 60, maxPerWindow: 5 } as const

/** Whether a learner who asked `askedInWindow` doubts in the last window must wait. */
export const doubtRateLimited = (askedInWindow: number): boolean =>
  askedInWindow >= DOUBT_RATE_LIMIT.maxPerWindow

/**
 * The learner's doubt form. Error messages are catalog keys under
 * lesson.doubts.errors; `at` (seconds into the video) is optional and dropped
 * when it isn't a whole, non-negative number.
 */
export const doubtQuestion = z.object({
  lesson: z.coerce.number().int().positive('invalid_input'),
  question: z
    .string()
    .trim()
    .min(DOUBT_QUESTION_MIN, 'tooShort')
    .max(DOUBT_QUESTION_MAX, 'tooLong'),
  at: z.preprocess((v) => {
    const n = v === '' || v === null || v === undefined ? NaN : Number(v)
    return Number.isInteger(n) && n >= 0 ? n : null
  }, z.number().int().min(0).nullable()),
})
export type DoubtQuestion = z.infer<typeof doubtQuestion>

/** A mentor's answer. Error messages are catalog keys under teach.doubts.errors. */
export const doubtAnswer = z.object({
  doubt: z.coerce.number().int().positive('invalid_input'),
  answer: z.string().trim().min(1, 'answerRequired').max(DOUBT_ANSWER_MAX, 'answerTooLong'),
  public: z.boolean(),
})
export type DoubtAnswer = z.infer<typeof doubtAnswer>

/**
 * How a learner's name shows on a doubt other learners can see: first name
 * and last initial ("Sonali Das" → "Sonali D."). The learner sees "You".
 */
export function doubtAuthorName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length < 2) return parts[0] ?? ''
  return `${parts[0]} ${parts[parts.length - 1]![0]!.toUpperCase()}.`
}

/** The teaching area's doubts page for a batch. */
export const teachDoubtsPath = (code: string): string => `/teach/${encodeURIComponent(code)}/doubts`

/**
 * Whether a learner with this lesson access may ask a doubt: while they can
 * watch, and while recordings are paused for an overdue instalment (mentoring
 * goes on, like live classes); not once the recording period is over.
 */
export const mayAskDoubt = (access: LessonAccess): boolean =>
  access === 'watch' || access === 'paused'
