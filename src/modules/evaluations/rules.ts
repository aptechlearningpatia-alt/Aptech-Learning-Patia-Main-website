/**
 * Career evaluation rules (M35, D105–D107): a staff-set test per programme
 * track, taken with or without an account, marked automatically (multiple
 * choice) and by staff (written answers). Statuses change only through the
 * transition functions below.
 */

import type { Level } from '@/modules/catalog/programmes'

export const QUESTION_KINDS = ['mcq', 'written'] as const
export type QuestionKind = (typeof QUESTION_KINDS)[number]

export const TEST_STATUSES = ['draft', 'published', 'closed'] as const
export type TestStatus = (typeof TEST_STATUSES)[number]

export const ATTEMPT_STATUSES = ['in_progress', 'awaiting_review', 'scored'] as const
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number]

export const READINESS = ['ready', 'not_yet'] as const
export type Readiness = (typeof READINESS)[number]

/** Answers saved this long after the time limit still count (slow networks, the final autosave). */
export const GRACE_SECONDS = 60
/** Limits staff choose from when setting a test. */
export const DURATION_LIMITS = { min: 5, max: 180 } as const
export const POINT_LIMITS = { min: 1, max: 20 } as const
export const MAX_WRITTEN_ANSWER = 3000
/** Rank and chart appear once this many people have a final score on the test. */
export const MIN_FOR_RANK = 5
/** How long a browser can come back to (and claim) an attempt it started without an account. */
export const CLAIM_COOKIE_DAYS = 7

export type TestQuestion = {
  id: string
  kind: QuestionKind
  points: number
  options?: { id: string; correct?: boolean | null }[] | null
}

export type SavedAnswer = { question: string; choice?: string | null; text?: string | null }
export type WrittenMark = { question: string; marks: number }

/** The most a test can score. */
export function maxScore(questions: readonly TestQuestion[]): number {
  return questions.reduce((sum, q) => sum + q.points, 0)
}

/** Points earned on multiple-choice questions: a question scores when the chosen option is a correct one. */
export function mcqScore(
  questions: readonly TestQuestion[],
  answers: readonly SavedAnswer[],
): number {
  const chosen = new Map(answers.map((a) => [a.question, a.choice ?? null]))
  return questions
    .filter((q) => q.kind === 'mcq')
    .reduce((sum, q) => {
      const choice = chosen.get(q.id)
      const right = (q.options ?? []).some((o) => o.id === choice && o.correct)
      return sum + (right ? q.points : 0)
    }, 0)
}

/** Written questions with an answer to mark (blank ones score 0 without review). */
export function writtenToMark(
  questions: readonly TestQuestion[],
  answers: readonly SavedAnswer[],
): TestQuestion[] {
  const text = new Map(answers.map((a) => [a.question, (a.text ?? '').trim()]))
  return questions.filter((q) => q.kind === 'written' && !!text.get(q.id))
}

/** Total of the staff marks, each capped at its question's points. */
export function writtenScore(
  questions: readonly TestQuestion[],
  marks: readonly WrittenMark[],
): number {
  const points = new Map(questions.map((q) => [q.id, q.points]))
  return marks.reduce(
    (sum, m) => sum + Math.max(0, Math.min(m.marks, points.get(m.question) ?? 0)),
    0,
  )
}

/** Whole-number percentage of the maximum (0 when a test has no points). */
export function percentOf(score: number, max: number): number {
  return max > 0 ? Math.round((score / max) * 100) : 0
}

/** What happens to an attempt. */
export type AttemptEvent = 'submit' | 'mark'

/**
 * The status after an event, or null when it isn't allowed. Submitting (or the
 * time running out) ends taking; it needs review when written answers wait for
 * marks. Marking finishes a review and may correct a finished one.
 */
export function nextAttemptStatus(
  from: AttemptStatus,
  event: AttemptEvent,
  needsReview: boolean,
): AttemptStatus | null {
  if (event === 'submit')
    return from === 'in_progress' ? (needsReview ? 'awaiting_review' : 'scored') : null
  return from === 'awaiting_review' || from === 'scored' ? 'scored' : null
}

/** Answers can still be saved (the time limit plus the grace period). */
export function canSave(deadline: string | Date, now = new Date()): boolean {
  return now.getTime() <= new Date(deadline).getTime() + GRACE_SECONDS * 1000
}

/** When an attempt started now must finish. */
export function deadlineFor(startedAt: Date, durationMinutes: number): Date {
  return new Date(startedAt.getTime() + durationMinutes * 60_000)
}

export type ScoreBand = { fromPercent: number; level: Level }

/** The level for a percentage: the band with the highest start at or below it (null: no band fits). */
export function bandLevel(bands: readonly ScoreBand[], percent: number): Level | null {
  const fits = bands.filter((b) => b.fromPercent <= percent)
  if (!fits.length) return null
  return fits.reduce((best, b) => (b.fromPercent > best.fromPercent ? b : best)).level
}

/** 1 + how many scored higher: people with the same score share a rank. */
export function rankFrom(higher: number): number {
  return higher + 1
}

/** Ten score bands for the chart: 0–9, 10–19 … 90–100 (100 joins the last). */
export function bucketOf(percent: number): number {
  return Math.min(9, Math.max(0, Math.floor(percent / 10)))
}

/** "EV-7K2M9QX4": how a candidate quotes an attempt (random, so it can't be counted through). */
export function makeReference(random: (n: number) => number): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 8; i++) code += alphabet[random(alphabet.length)]
  return `EV-${code}`
}

export const REFERENCE_PATTERN = /^EV-[A-HJ-NP-Z2-9]{8}$/

/** The page that shows (and lets the owner take) an attempt. */
export const attemptPath = (testSlug: string | null | undefined, reference: string) =>
  `/career-evaluation/${testSlug ?? ''}/${reference}`

export const EVALUATION_PATH = '/career-evaluation'
