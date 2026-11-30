/**
 * Programmes (D61): a course with phases. A learner joins at one of three
 * levels; each level runs a subset of the phases, each for a number of weeks.
 * Level and batch type live on batches. Pure functions only.
 */
import type { Course, Subject } from '@/payload-types'

import { PROGRAMME_TONES, type SubjectTone, subjectTone } from './tones'

/** Programme levels, in order. */
export const LEVELS = ['beginner', 'intermediate', 'advanced'] as const
export type Level = (typeof LEVELS)[number]

/** How a batch meets: three evenings a week, weekends, or every weekday evening. */
export const BATCH_TYPES = ['weekday', 'weekend', 'fast_track'] as const
export type BatchType = (typeof BATCH_TYPES)[number]

/** Kinds of phase, in the order a route usually runs. */
export const PHASE_KINDS = ['foundation', 'core', 'specialisation', 'capstone'] as const
export type PhaseKind = (typeof PHASE_KINDS)[number]

/** Illustrations a programme can show on its cards and at the top of its page ("general" fits any subject, D144). */
export const PROGRAMME_ARTS = ['network', 'chart', 'code', 'cloud', 'general'] as const
export type ProgrammeArt = (typeof PROGRAMME_ARTS)[number]

/** Admin labels for the illustrations: what each picture shows. */
export const PROGRAMME_ART_LABELS: Record<ProgrammeArt, string> = {
  network: 'Network of nodes (e.g. AI)',
  chart: 'Bar chart (e.g. data)',
  code: 'Code windows (e.g. software)',
  cloud: 'Cloud over servers (e.g. cloud, DevOps)',
  general: 'Stacked layers (any subject)',
}

/** How many parts a fee can be paid in. */
export const INSTALMENT_COUNT = 3

/** Admin labels for the option lists above (public pages use the message catalog). */
export const LEVEL_LABELS: Record<Level, string> = {
  // Stored as `beginner`; shown as the one-month Internship.
  beginner: 'Internship',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
}
export const BATCH_TYPE_LABELS: Record<BatchType, string> = {
  weekday: 'Weekday',
  weekend: 'Weekend',
  fast_track: 'Fast-track',
}

/** The part of a phase these rules read: its weeks at each level. */
export type PhaseWeeks = { weeks?: Partial<Record<Level, number | null>> | null }

/**
 * The phases a learner takes at a level, in teaching order, each with its
 * weeks at that level. A phase belongs to a level when it has weeks for it.
 */
export function levelRoute<P extends PhaseWeeks>(
  phases: readonly P[] | null | undefined,
  level: Level,
): (P & { levelWeeks: number })[] {
  return (phases ?? []).flatMap((phase) => {
    const weeks = phase.weeks?.[level]
    return typeof weeks === 'number' && weeks > 0 ? [{ ...phase, levelWeeks: weeks }] : []
  })
}

/** Total weeks at a level (the sum of its phases); 0 when the level isn't offered. */
export function levelWeeks(phases: readonly PhaseWeeks[] | null | undefined, level: Level): number {
  return levelRoute(phases, level).reduce((sum, phase) => sum + phase.levelWeeks, 0)
}

/** The levels a programme offers (at least one phase), in order. */
export function offeredLevels(phases: readonly PhaseWeeks[] | null | undefined): Level[] {
  return LEVELS.filter((level) => levelWeeks(phases, level) > 0)
}

/** The level the one-month internship is stored as (the shortest of the three). */
export const INTERNSHIP_LEVEL: Level = 'beginner'

/**
 * The level of a programme that starts from the basics, for someone with no
 * experience: the full course when it is offered, else the shorter one. The
 * internship expects the basic tools, so it is never the answer.
 */
export function fromBasicsLevel(levels: readonly Level[]): Level | null {
  return [...levels].reverse().find((level) => level !== INTERNSHIP_LEVEL) ?? null
}

/**
 * Whether a phase belongs to the course itself. A phase that runs only at the
 * Internship level is a week of the internship project, so it is left out
 * where a page counts or lists the course's own phases.
 */
export function isCoursePhase(levels: readonly Level[]): boolean {
  return levels.length === 0 || levels.some((level) => level !== INTERNSHIP_LEVEL)
}

/** The levels a phase as the programme page holds it (weeks per level) is part of. */
export function phaseLevels(weeks: Record<Level, number>): Level[] {
  return LEVELS.filter((level) => weeks[level] > 0)
}

/** Whether a course is set up as a programme (it has phases). */
export function isProgramme(course: { phases?: readonly unknown[] | null }): boolean {
  return (course.phases?.length ?? 0) > 0
}

/**
 * One instalment when a fee is paid in parts, rounded up to a whole rupee, in
 * paise: ₹34,999 in 3 parts shows as ₹11,667. The exact schedule is worked out
 * at payment time.
 */
export function instalmentPreview(feePaise: number, count = INSTALMENT_COUNT): number {
  if (!Number.isFinite(feePaise) || feePaise <= 0 || count < 1) return 0
  return Math.ceil(feePaise / count / 100) * 100
}

/** Where a programme's page lives (D69): /programmes/<slug>. The one place programme URLs come from. */
export function programmeHref(slug: string): string {
  return `/programmes/${slug}`
}

/** A course's printable syllabus (PDF), for programmes and older courses alike. */
export function syllabusHref(slug: string): string {
  return `/courses/${slug}/syllabus`
}

/** The programme finder's address (four questions → a programme, level and batch; M23). */
export const FINDER_PATH = '/programme-finder'

/**
 * The programme finder's "I want to…" answer (D142): each published programme
 * is one answer, so the goal is the programme's slug. Its words come from the
 * course (`finderGoalTitle`, `finderGoalLine`), else its short name and tagline.
 */
export type FinderGoal = string

/** A plan picked on a programme page, as URL parameters (M23's finder links with them). */
export type PlanParams = { level: Level | null; type: BatchType | null; batch: string | null }

const firstValue = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value

/**
 * Reads ?level=&type=&batch= from a page's search params. Unknown levels and
 * batch types are ignored; a batch is a batch code in any case, returned in
 * lowercase (as batch URLs use it).
 */
export function parsePlanParams(params: Record<string, string | string[] | undefined>): PlanParams {
  const level = firstValue(params.level)
  const type = firstValue(params.type)
  const batch = firstValue(params.batch)?.trim().toLowerCase()
  return {
    level: LEVELS.includes(level as Level) ? (level as Level) : null,
    type: BATCH_TYPES.includes(type as BatchType) ? (type as BatchType) : null,
    batch: batch && /^[a-z0-9-]{1,40}$/.test(batch) ? batch : null,
  }
}

/**
 * A programme page with a plan picked, e.g.
 * /programmes/ai-and-machine-learning?level=beginner&type=weekend#plan.
 * Only the parts given are added, always in the order level, type, batch.
 * `anchor` is the section to open at (null: none, e.g. for redirects).
 */
export function planHref(
  slug: string,
  plan: Partial<PlanParams> = {},
  anchor: string | null = 'plan',
): string {
  return `${programmeHref(slug)}${planSearch(plan)}${anchor ? `#${anchor}` : ''}`
}

/** "?level=…&type=…&batch=…" for the parts given (always that order, batch in lowercase); '' when none. */
function planSearch(plan: Partial<PlanParams>): string {
  const query = new URLSearchParams()
  if (plan.level) query.set('level', plan.level)
  if (plan.type) query.set('type', plan.type)
  if (plan.batch) query.set('batch', plan.batch.toLowerCase())
  const search = query.toString()
  return search ? `?${search}` : ''
}

/** A batch's own page (any course). */
export function batchPath(courseSlug: string, code: string): string {
  return `/courses/${courseSlug}/batches/${code.toLowerCase()}`
}

/** The steps of enrolling that have a batch in their address (M25). */
export type EnrolFormStep = 'details' | 'payment'

/**
 * Step 1 of enrolling (M25, D78): /enrol/<slug>, optionally with a plan picked
 * (?level=&type=&batch=, read with parsePlanParams). Open to visitors.
 */
export function enrolPlanHref(courseSlug: string, plan: Partial<PlanParams> = {}): string {
  return `/enrol/${courseSlug}${planSearch(plan)}`
}

/**
 * Where every "Enrol" link goes (M22's plan and ready band, batch pages, older
 * course lists, the old /enroll address): step 1 with that batch picked.
 */
export function enrolPath(courseSlug: string, code: string): string {
  return enrolPlanHref(courseSlug, { batch: code })
}

/** A step's address without its batch: the action of step 1's GET form, which adds ?level=&batch=. */
export function enrolStepBase(courseSlug: string, step: EnrolFormStep): string {
  return `/enrol/${courseSlug}/${step}`
}

/** Step 2 (details) or 3 (payment) for a batch: /enrol/<slug>/<step>?batch=<code, lowercase>. */
export function enrolStepPath(courseSlug: string, code: string, step: EnrolFormStep): string {
  return `${enrolStepBase(courseSlug, step)}?batch=${code.toLowerCase()}`
}

/**
 * Step 4 (done): the enrolment's own page, where the payment page returns and
 * emails link (D39). Shows the real state of the enrolment and its payments.
 */
export function enrolDonePath(reference: string): string {
  return `/checkout/${reference}`
}

type Linkable = { slug?: string | null; phases?: readonly unknown[] | null }

/** Where any course's page lives: its programme page, or /courses/<slug> for an older single-level course. */
export function courseHref(course: Linkable): string {
  return isProgramme(course) ? programmeHref(course.slug ?? '') : `/courses/${course.slug ?? ''}`
}

/** Where a course's batches are listed: "Build your plan" (#plan) for a programme, else the course page's #batches. */
export function courseBatchesHref(course: Linkable): string {
  return isProgramme(course) ? planHref(course.slug ?? '') : `/courses/${course.slug ?? ''}#batches`
}

/** The fields of a course that a programme summary reads. */
export type ProgrammeSource = Pick<
  Course,
  | 'id'
  | 'slug'
  | 'title'
  | 'shortName'
  | 'fullName'
  | 'tagline'
  | 'tone'
  | 'art'
  | 'finderGoalTitle'
  | 'finderGoalLine'
  | 'careerPaths'
  | 'phases'
  | 'labs'
>

/** What lists of programmes need (home sections, footer, assistant). Plain data, safe for client components. */
export type ProgrammeSummary = {
  id: number
  slug: string
  href: string
  title: string
  /** The short name, else the title. */
  shortName: string
  /** The full programme name, else the title. */
  fullName: string
  tagline: string | null
  tone: SubjectTone
  art: ProgrammeArt
  /** How many programmes before this one share its illustration: picks a different drawing for each. */
  artVariant?: number
  /** The programme finder's answer for it: its slug (D142). */
  goal: FinderGoal
  /** That answer's words: "Work with AI", else the short name. */
  goalTitle: string
  /** One line under it, else the tagline. */
  goalLine: string | null
  /** Levels with at least one phase, in order. */
  levels: Level[]
  /** Weeks at each level (0 = not offered). */
  weeks: Record<Level, number>
  careerPaths: string[]
  /** Phases in teaching order, each with the levels that take it (it has weeks for them). */
  phases: { kind: PhaseKind; title: string; project: string; levels: Level[] }[]
  /** The first lab, shown on the home page. */
  lab: { name: string; summary: string; tags: string[] } | null
}

/** How many courses the home page leads with (D130). */
export const HOME_PROGRAMME_COUNT = 4

/**
 * The home page's courses (D130): the ones staff chose in Site settings, in
 * their order, skipping any that is no longer a published programme; with
 * none chosen, the first four published programmes.
 */
export function homeProgrammes<P extends { id: number }>(
  programmes: readonly P[],
  chosen: readonly (number | { id: number })[] | null | undefined,
): P[] {
  const ids = (chosen ?? []).map((entry) => (typeof entry === 'number' ? entry : entry.id))
  const picked = ids.flatMap((id) => programmes.filter((p) => p.id === id))
  return (picked.length ? picked : programmes).slice(0, HOME_PROGRAMME_COUNT)
}

const items = (list: readonly { item: string }[] | null | undefined) =>
  (list ?? []).map((entry) => entry.item.trim()).filter(Boolean)

/** Numbers programmes that share an illustration (0, 1, …) so their cards don't look the same. */
export function withArtVariants<P extends { art: ProgrammeArt }>(
  programmes: readonly P[],
): (P & { artVariant: number })[] {
  const seen = new Map<ProgrammeArt, number>()
  return programmes.map((programme) => {
    const artVariant = seen.get(programme.art) ?? 0
    seen.set(programme.art, artVariant + 1)
    return { ...programme, artVariant }
  })
}

/**
 * A published course as a programme summary. `index` is its position in
 * programme order: a programme without its own colour or illustration gets
 * one by position, so each still looks distinct.
 */
export function toProgrammeSummary(course: ProgrammeSource, index: number): ProgrammeSummary {
  const slug = course.slug ?? ''
  const phases = course.phases ?? []
  const lab = course.labs?.[0]
  const art = course.art ?? PROGRAMME_ARTS[index % PROGRAMME_ARTS.length]!
  return {
    id: course.id,
    slug,
    href: programmeHref(slug),
    title: course.title,
    shortName: course.shortName || course.title,
    fullName: course.fullName || course.title,
    tagline: course.tagline || null,
    tone: course.tone ?? PROGRAMME_TONES[index % PROGRAMME_TONES.length]!,
    art,
    goal: slug,
    goalTitle: course.finderGoalTitle?.trim() || course.shortName || course.title,
    goalLine: course.finderGoalLine?.trim() || course.tagline || null,
    levels: offeredLevels(phases),
    weeks: {
      beginner: levelWeeks(phases, 'beginner'),
      intermediate: levelWeeks(phases, 'intermediate'),
      advanced: levelWeeks(phases, 'advanced'),
    },
    careerPaths: items(course.careerPaths),
    phases: phases.map((phase) => ({
      kind: phase.kind,
      title: phase.title,
      project: phase.project,
      levels: LEVELS.filter((level) => (phase.weeks?.[level] ?? 0) > 0),
    })),
    lab: lab ? { name: lab.name, summary: lab.summary, tags: items(lab.tags) } : null,
  }
}

/** One phase as the programme page shows it. `weeks` is 0 at a level the phase isn't part of. */
export type ProgrammePhase = {
  kind: PhaseKind
  title: string
  outcome: string
  weeks: Record<Level, number>
  skills: string[]
  topics: { title: string; detail: string | null }[]
  project: string
  whyItMatters: string | null
}

/** Everything the programme page shows about a programme. Plain data without fees: safe for client components. */
export type ProgrammeDetail = Omit<ProgrammeSummary, 'phases' | 'lab'> & {
  /** The page heading: the headline, else the title. */
  headline: string
  overview: string
  phases: ProgrammePhase[]
  faqs: { question: string; answer: string }[]
}

/** A published programme as its page shows it; `summary` (from listProgrammes) supplies the colour and art fallbacks. */
export function toProgrammeDetail(
  course: Pick<Course, 'title' | 'headline' | 'overview' | 'phases' | 'faqs'>,
  summary: ProgrammeSummary,
): ProgrammeDetail {
  const { phases: _phases, lab: _lab, ...rest } = summary
  return {
    ...rest,
    headline: course.headline?.trim() || course.title,
    overview: course.overview,
    phases: (course.phases ?? []).map((phase) => ({
      kind: phase.kind,
      title: phase.title,
      outcome: phase.outcome,
      weeks: {
        beginner: phase.weeks?.beginner ?? 0,
        intermediate: phase.weeks?.intermediate ?? 0,
        advanced: phase.weeks?.advanced ?? 0,
      },
      skills: items(phase.skills),
      topics: (phase.topics ?? []).map((topic) => ({
        title: topic.title,
        detail: topic.detail?.trim() || null,
      })),
      project: phase.project,
      whyItMatters: phase.whyItMatters?.trim() || null,
    })),
    faqs: (course.faqs ?? []).flatMap((faq) => {
      const question = faq.question.trim()
      const answer = faq.answer.trim()
      return question && answer ? [{ question, answer }] : []
    }),
  }
}

/** The shortest and longest run of a level across programmes, in weeks. */
export type LevelSpan = { level: Level; min: number; max: number }

/** Weeks per level across programmes (min–max), only for levels at least one programme offers. */
export function levelSpans(programmes: Pick<ProgrammeSummary, 'weeks'>[]): LevelSpan[] {
  return LEVELS.flatMap((level) => {
    const weeks = programmes.map((p) => p.weeks[level]).filter((w) => w > 0)
    return weeks.length ? [{ level, min: Math.min(...weeks), max: Math.max(...weeks) }] : []
  })
}

/**
 * One mentor per programme, covering as many programmes as possible (D65):
 * each programme, in order, takes the first candidate linked to it (in the
 * order given, e.g. by name), and a candidate who is already taken moves to
 * another of their programmes when that frees them for this one. Returns,
 * for each programme, the index of its candidate, or null when none is left.
 */
export function assignMentors(
  programmeIds: readonly number[],
  candidates: readonly { programmes: readonly number[] }[],
): (number | null)[] {
  /** Candidate index → position of the programme they're shown for. */
  const placed = new Map<number, number>()
  const place = (programme: number, tried: Set<number>): boolean => {
    for (const [candidate, { programmes }] of candidates.entries()) {
      if (tried.has(candidate) || !programmes.includes(programmeIds[programme]!)) continue
      tried.add(candidate)
      const taken = placed.get(candidate)
      if (taken === undefined || place(taken, tried)) {
        placed.set(candidate, programme)
        return true
      }
    }
    return false
  }
  programmeIds.forEach((_, programme) => place(programme, new Set()))
  const chosen: (number | null)[] = programmeIds.map(() => null)
  for (const [candidate, programme] of placed) chosen[programme] = candidate
  return chosen
}

/**
 * The colour a learner's course wears on the dashboard (M27): its programme
 * colour as the public pages show it, else the course's own, else its subject's.
 */
export function courseTone(
  course: { id: number; tone?: SubjectTone | null; subject?: number | null },
  programmes: readonly Pick<ProgrammeSummary, 'id' | 'tone'>[],
  subjects: Subject[],
): SubjectTone | undefined {
  return (
    programmes.find((p) => p.id === course.id)?.tone ??
    course.tone ??
    subjectTone(course.subject ?? null, subjects)
  )
}
