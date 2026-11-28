import type { ImageRef } from '@/lib/media'
import type { ISODate } from '@/lib/time'

import {
  BATCH_TYPES,
  type BatchType,
  FINDER_GOALS,
  FINDER_PATH,
  type FinderGoal,
  LEVELS,
  type Level,
  type PhaseKind,
  type ProgrammeArt,
  type ProgrammeSummary,
} from './programmes'
import type { SubjectTone } from './tones'

/*
 * The programme finder (M23, board "Programme finder"): four questions lead to
 * a programme, a level and a batch type from live data. Pure functions: the
 * page, the browser and the form action use the same ones, so a suggestion
 * never differs between them.
 */

export { FINDER_PATH }

/** "I am…": who is asking. It shapes the reasons, never the pick. */
export const FINDER_WHO = ['college', 'graduate', 'working', 'job_seeking'] as const
export type FinderWho = (typeof FINDER_WHO)[number]

/** "My experience is…": where a learner starts. */
export const FINDER_EXPERIENCE = ['none', 'some', 'in_field'] as const
export type FinderExperience = (typeof FINDER_EXPERIENCE)[number]

/** The questions in the order they are asked; each id is also its URL and form field name. */
export const FINDER_QUESTIONS = ['who', 'goal', 'experience', 'schedule'] as const
export type FinderQuestion = (typeof FINDER_QUESTIONS)[number]

/** The answers each question accepts, in the order they are shown. */
export const FINDER_OPTIONS = {
  who: FINDER_WHO,
  goal: FINDER_GOALS,
  experience: FINDER_EXPERIENCE,
  schedule: BATCH_TYPES,
} as const satisfies Record<FinderQuestion, readonly string[]>

/** All four answers. */
export type FinderAnswers = {
  who: FinderWho
  goal: FinderGoal
  experience: FinderExperience
  schedule: BatchType
}

/** The level each experience answer starts at. */
export const IDEAL_LEVEL: Record<FinderExperience, Level> = {
  // No experience: the full six-month course. Some: the three-month one. In the field: the one-month internship.
  none: 'advanced',
  some: 'intermediate',
  in_field: 'beginner',
}

/**
 * How well a programme made for one goal suits someone with another (3 = the
 * same goal). Read a row as "someone who wants X": the closest programme scores 2.
 */
export const GOAL_FIT: Record<FinderGoal, Record<FinderGoal, number>> = {
  apps: { apps: 3, ai: 2, cloud: 1, data: 0 },
  data: { data: 3, ai: 2, apps: 1, cloud: 0 },
  ai: { ai: 3, data: 2, apps: 1, cloud: 0 },
  cloud: { cloud: 3, apps: 2, ai: 1, data: 0 },
}

/** How well a batch type suits the preferred one (2 = the same; weekday and fast-track both meet on weekday evenings). */
export const SCHEDULE_FIT: Record<BatchType, Record<BatchType, number>> = {
  weekday: { weekday: 2, fast_track: 1, weekend: 0 },
  weekend: { weekend: 2, weekday: 1, fast_track: 0 },
  fast_track: { fast_track: 2, weekday: 1, weekend: 0 },
}

/** A batch the finder may suggest: open or upcoming (never full), formatted on the server, no fee or seats. */
export type FinderBatch = {
  id: number
  /** As stored, e.g. "AIML-INT-WKD". */
  code: string
  level: Level
  type: BatchType
  status: 'open' | 'upcoming'
  startDate: ISODate
  /** The first class as an ISO instant (the visitor's own time). */
  firstClassAt: string
  timezone: string
  /** "Mon 30 Nov 2026" */
  starts: string
  /** "Mon / Wed / Fri" */
  days: string
  /** "Mon, Wed and Fri" (inside sentences) */
  dayList: string
  /** "7:00 – 9:00 pm IST" — the batch's own time, zone named. */
  time: string
  /** Calendar days from today (in the batch's timezone) to the first class. */
  daysAway: number
  /** Classes a week. */
  perWeek: number
  /** Hours of class a week, rounded. */
  hoursPerWeek: number
  /** Classes start at 5 pm or later. */
  evening: boolean
}

/** A batch as the server finds it, with its programme. */
export type FinderBatchInput = FinderBatch & { courseId: number }

/** A mentor shown with a suggestion. */
export type FinderMentor = {
  name: string
  headline: string
  years: number | null
  photo: ImageRef | null
}

/** What the finder knows about a programme: plain data, safe for client components, no fees. */
export type FinderProgramme = {
  id: number
  slug: string
  href: string
  title: string
  shortName: string
  tagline: string | null
  tone: SubjectTone
  art: ProgrammeArt
  artVariant?: number
  goal: FinderGoal
  /** Offered levels, in order. */
  levels: Level[]
  weeks: Record<Level, number>
  /** Phases in teaching order, each with the levels that take it. */
  phases: { kind: PhaseKind; title: string; project: string; levels: Level[] }[]
  mentor: FinderMentor | null
  /** The soonest open or upcoming batch of each level and batch type that has one. */
  batches: FinderBatch[]
}

/** Everything the finder page hands the browser. */
export type FinderCatalog = {
  programmes: FinderProgramme[]
  /** The soonest batch of each type across programmes, for the "I prefer…" options. */
  schedules: Partial<Record<BatchType, { days: string; time: string }>>
}

const soonest = (a: FinderBatch, b: FinderBatch) =>
  a.startDate.localeCompare(b.startDate) ||
  a.firstClassAt.localeCompare(b.firstClassAt) ||
  a.code.localeCompare(b.code)

const withoutCourse = ({ courseId: _courseId, ...batch }: FinderBatchInput): FinderBatch => batch

/**
 * The finder's catalog from the published programmes (in programme order),
 * their mentors and their open or upcoming batches. Programmes without a level
 * are left out, and so are batches at a level the programme doesn't offer;
 * each level and batch type keeps its soonest batch.
 */
export function buildFinderCatalog({
  programmes,
  mentors,
  batches,
}: {
  programmes: readonly ProgrammeSummary[]
  mentors: readonly (FinderMentor & { programmeId: number })[]
  batches: readonly FinderBatchInput[]
}): FinderCatalog {
  const list = programmes
    .filter((p) => p.levels.length > 0)
    .map((p): FinderProgramme => {
      const own = batches
        .filter((b) => b.courseId === p.id && p.levels.includes(b.level))
        .sort(soonest)
      const firsts = own.filter(
        (b, i) => own.findIndex((o) => o.level === b.level && o.type === b.type) === i,
      )
      const mentor = mentors.find((m) => m.programmeId === p.id)
      return {
        id: p.id,
        slug: p.slug,
        href: p.href,
        title: p.title,
        shortName: p.shortName,
        tagline: p.tagline,
        tone: p.tone,
        art: p.art,
        artVariant: p.artVariant,
        goal: p.goal,
        levels: p.levels,
        weeks: p.weeks,
        phases: p.phases,
        mentor: mentor
          ? {
              name: mentor.name,
              headline: mentor.headline,
              years: mentor.years,
              photo: mentor.photo,
            }
          : null,
        batches: firsts.map(withoutCourse),
      }
    })
  const all = list.flatMap((p) => p.batches).sort(soonest)
  const schedules: FinderCatalog['schedules'] = {}
  for (const type of BATCH_TYPES) {
    const first = all.find((b) => b.type === type)
    if (first) schedules[type] = { days: first.days, time: first.time }
  }
  return { programmes: list, schedules }
}

type Candidate = {
  programme: FinderProgramme
  /** Position in programme order. */
  order: number
  level: Level
  type: BatchType
  batch: FinderBatch | null
}

const rank = (level: Level) => LEVELS.indexOf(level)

function candidates(programmes: readonly FinderProgramme[]): Candidate[] {
  return programmes.flatMap((programme, order) =>
    programme.levels.flatMap((level) =>
      BATCH_TYPES.map((type) => ({
        programme,
        order,
        level,
        type,
        batch: programme.batches.find((b) => b.level === level && b.type === type) ?? null,
      })),
    ),
  )
}

/**
 * A candidate's score for (possibly partial) answers. Scores are compared left
 * to right and the higher one wins:
 * 1. its level is not longer than the one the experience points to (none →
 *    Advanced, some → Intermediate, in the field → Internship): never a longer
 *    course while a shorter one that fits is offered anywhere;
 * 2. how well the programme fits the goal (GOAL_FIT: 3 = the goal itself);
 * 3. it has a batch that can be joined (open or upcoming);
 * 4. how close its level is to the experience's level;
 * 5. how well its batch type fits the preferred one (SCHEDULE_FIT);
 * 6–8. ties: the programme listed first, then the lower level, then BATCH_TYPES order.
 * An unanswered question scores every candidate the same. "Who" never changes
 * the pick; it only shapes the reasons.
 */
function score(c: Candidate, answers: Partial<FinderAnswers>): number[] {
  const ideal = answers.experience ? IDEAL_LEVEL[answers.experience] : null
  return [
    ideal === null || rank(c.level) <= rank(ideal) ? 1 : 0,
    answers.goal ? GOAL_FIT[answers.goal][c.programme.goal] : 0,
    c.batch ? 1 : 0,
    ideal === null ? 0 : -Math.abs(rank(c.level) - rank(ideal)),
    answers.schedule ? SCHEDULE_FIT[answers.schedule][c.type] : 0,
    -c.order,
    -rank(c.level),
    -BATCH_TYPES.indexOf(c.type),
  ]
}

function compare(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!
  return 0
}

function best(
  programmes: readonly FinderProgramme[],
  answers: Partial<FinderAnswers>,
): Candidate | null {
  let top: Candidate | null = null
  let topScore: number[] = []
  for (const candidate of candidates(programmes)) {
    const s = score(candidate, answers)
    if (!top || compare(s, topScore) > 0) {
      top = candidate
      topScore = s
    }
  }
  return top
}

/** Why the suggestion fits, as data; the page turns each into a sentence from the message catalog. */
export type FinderReason =
  | { kind: 'goal'; goal: FinderGoal; programme: string; from: string; to: string | null }
  | {
      kind: 'goalClosest'
      goal: FinderGoal
      wanted: string | null
      programme: string
      from: string
      to: string | null
    }
  | { kind: 'level'; experience: FinderExperience; level: Level; start: string }
  | {
      kind: 'levelLower' | 'levelHigher'
      wanted: Level
      level: Level
      programme: string
      start: string
    }
  | { kind: 'schedule'; who: FinderWho; batch: FinderBatch }
  | { kind: 'scheduleOther'; wanted: BatchType; type: BatchType }
  | { kind: 'scheduleNone'; type: BatchType }

/** A suggestion: programme, level, batch type, the batch to join (null when none is open) and why. */
export type FinderPlan = {
  programme: FinderProgramme
  level: Level
  type: BatchType
  batch: FinderBatch | null
  /** Three reasons: the programme, the level, the schedule. */
  reasons: FinderReason[]
  /** College students and graduates hear about internships (where available). */
  internship: boolean
}

/** A programme's span in two phase titles: the first, and the specialisation (else the last). `to` is null for one phase. */
function span(programme: FinderProgramme): { from: string; to: string | null } {
  const from = programme.phases[0]?.title ?? programme.title
  const end = programme.phases.find((p) => p.kind === 'specialisation') ?? programme.phases.at(-1)
  return { from, to: end && end.title !== from ? end.title : null }
}

/** The projects of the phases a level takes, numbered within the level (the programme page does the same). */
export function finderBuilds(
  programme: FinderProgramme,
  level: Level,
): { n: number; project: string; capstone: boolean }[] {
  return programme.phases
    .filter((p) => p.levels.includes(level))
    .map((p, i) => ({ n: i + 1, project: p.project, capstone: p.kind === 'capstone' }))
}

/** The suggestion for four answers, or null when there is no programme to suggest. */
export function recommend(
  answers: FinderAnswers,
  programmes: readonly FinderProgramme[],
): FinderPlan | null {
  const pick = best(programmes, answers)
  if (!pick) return null
  const { programme, level, type, batch } = pick
  const { from, to } = span(programme)
  const ideal = IDEAL_LEVEL[answers.experience]
  const start = programme.phases.find((p) => p.levels.includes(level))?.title ?? programme.title
  const reasons: FinderReason[] = [
    programme.goal === answers.goal
      ? { kind: 'goal', goal: answers.goal, programme: programme.title, from, to }
      : {
          kind: 'goalClosest',
          goal: answers.goal,
          wanted: programmes.find((p) => p.goal === answers.goal)?.title ?? null,
          programme: programme.title,
          from,
          to,
        },
    level === ideal
      ? { kind: 'level', experience: answers.experience, level, start }
      : {
          kind: rank(level) < rank(ideal) ? 'levelLower' : 'levelHigher',
          wanted: ideal,
          level,
          programme: programme.title,
          start,
        },
    !batch
      ? { kind: 'scheduleNone', type }
      : type === answers.schedule
        ? { kind: 'schedule', who: answers.who, batch }
        : { kind: 'scheduleOther', wanted: answers.schedule, type },
  ]
  return {
    programme,
    level,
    type,
    batch,
    reasons,
    internship: answers.who === 'college' || answers.who === 'graduate',
  }
}

/**
 * "Your plan so far": the programme once the goal is answered, the level once
 * the experience is too, the batch type and batch once the schedule is too.
 */
export function planSoFar(
  answers: Partial<FinderAnswers>,
  programmes: readonly FinderProgramme[],
): {
  programme: FinderProgramme | null
  level: Level | null
  type: BatchType | null
  batch: FinderBatch | null
} {
  const pick = answers.goal ? best(programmes, answers) : null
  const withLevel = !!pick && !!answers.experience
  const withBatch = withLevel && !!answers.schedule
  return {
    programme: pick?.programme ?? null,
    level: withLevel ? pick.level : null,
    type: withBatch ? pick.type : null,
    batch: withBatch ? pick.batch : null,
  }
}

/** Whether all four questions are answered. */
export function isComplete(answers: Partial<FinderAnswers>): answers is FinderAnswers {
  return FINDER_QUESTIONS.every((q) => answers[q] !== undefined)
}

/** The index of the first unanswered question, or null. */
export function firstOpen(answers: Partial<FinderAnswers>): number | null {
  const index = FINDER_QUESTIONS.findIndex((q) => answers[q] === undefined)
  return index < 0 ? null : index
}

/**
 * Where to go after answering question `from` (board): the next unanswered
 * question after it, else the first unanswered one, else the result
 * (FINDER_QUESTIONS.length).
 */
export function nextStep(answers: Partial<FinderAnswers>, from: number): number {
  const after = FINDER_QUESTIONS.findIndex((q, i) => i > from && answers[q] === undefined)
  return after >= 0 ? after : (firstOpen(answers) ?? FINDER_QUESTIONS.length)
}

const firstValue = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value

/** The answers in a URL's search params; unknown values are ignored. */
export function readFinderAnswers(
  params: Record<string, string | string[] | undefined>,
): Partial<FinderAnswers> {
  const answers: Partial<Record<FinderQuestion, string>> = {}
  for (const question of FINDER_QUESTIONS) {
    const value = firstValue(params[question])
    if (value && (FINDER_OPTIONS[question] as readonly string[]).includes(value))
      answers[question] = value
  }
  return answers as Partial<FinderAnswers>
}

/**
 * The finder with answers in the URL (always in question order), e.g.
 * /programme-finder?who=working&goal=ai&experience=some&schedule=weekday.
 */
export function finderHref(
  answers: Partial<FinderAnswers>,
  { edit = false, anchor }: { edit?: boolean; anchor?: string } = {},
): string {
  const query = new URLSearchParams()
  for (const question of FINDER_QUESTIONS) {
    const value = answers[question]
    if (value) query.set(question, value)
  }
  if (edit) query.set('edit', '1')
  const search = query.toString()
  return `${FINDER_PATH}${search ? `?${search}` : ''}${anchor ? `#${anchor}` : ''}`
}
