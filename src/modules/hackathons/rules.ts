/**
 * Hackathon rules (SPEC 5.15, D58–D59). Phases come from the event's times and
 * whether results are out; entry statuses change only through the transition
 * table below.
 */

export const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'] as const
export type Difficulty = (typeof DIFFICULTIES)[number]

export const ELIGIBILITY = ['all_students', 'courses', 'batches'] as const
export type Eligibility = (typeof ELIGIBILITY)[number]

export const HACKATHON_PHASES = ['upcoming', 'active', 'review', 'completed'] as const
export type HackathonPhase = (typeof HACKATHON_PHASES)[number]

/** Where an event stands: before it opens, open, closed and being judged, or results out. */
export function hackathonPhase(
  event: { opensAt: string; closesAt: string; status: string; resultsPublishedAt?: string | null },
  now = new Date(),
): HackathonPhase {
  if (event.resultsPublishedAt) return 'completed'
  if (event.status === 'closed' || now >= new Date(event.closesAt)) return 'review'
  if (now < new Date(event.opensAt)) return 'upcoming'
  return 'active'
}

export const ENTRY_STATUSES = ['joined', 'draft', 'submitted', 'reviewed'] as const
export type EntryStatus = (typeof ENTRY_STATUSES)[number]
export type EntryEvent = 'save' | 'submit' | 'review'

/**
 * The status after an event, or null when it isn't allowed. A submission can
 * be replaced (submitted again) only if the event allows it; drafts are for
 * work not yet submitted.
 */
export function nextEntryStatus(
  from: EntryStatus,
  event: EntryEvent,
  allowResubmission: boolean,
): EntryStatus | null {
  switch (event) {
    case 'save':
      return from === 'joined' || from === 'draft' ? 'draft' : null
    case 'submit':
      if (from === 'joined' || from === 'draft') return 'submitted'
      return from === 'submitted' && allowResubmission ? 'submitted' : null
    case 'review':
      return from === 'submitted' || from === 'reviewed' ? 'reviewed' : null
  }
}

/** The suggested judging model; staff can change it per event before it opens. */
export const DEFAULT_CRITERIA = [
  {
    name: 'Correctness',
    weight: 40,
    description: 'Does the solution meet the question requirements?',
  },
  { name: 'Approach', weight: 25, description: 'Is the reasoning or design appropriate?' },
  { name: 'Explanation', weight: 20, description: 'Can the student explain the work clearly?' },
  {
    name: 'Completeness and presentation',
    weight: 15,
    description: 'Is the submission complete and easy to review?',
  },
]

/** Scores run from 0 to this. */
export const MAX_SCORE = 10

/** Weighted total out of 100, to one decimal: each criterion's score/10 × its weight. */
export function weightedTotal(
  criteria: { name: string; weight: number }[],
  scores: Record<string, number>,
): number {
  const total = criteria.reduce((sum, c) => sum + ((scores[c.name] ?? 0) / MAX_SCORE) * c.weight, 0)
  return Math.round(total * 10) / 10
}

/** "R. N." — how a winner appears without their consent to show their name. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => `${part[0]!.toUpperCase()}.`)
    .join(' ')
}

/** Whether a learner may take part, from their confirmed/completed enrollments. */
export function isEligible(
  event: { eligibility: Eligibility; eligibleCourses: number[]; eligibleBatches: number[] },
  learner: { courseIds: number[]; batchIds: number[] },
): boolean {
  if (event.eligibility === 'all_students') return true
  if (event.eligibility === 'courses')
    return learner.courseIds.some((id) => event.eligibleCourses.includes(id))
  return learner.batchIds.some((id) => event.eligibleBatches.includes(id))
}

/** "HK-000123": how a learner quotes their entry. */
export const entryReference = (id: number) => `HK-${String(id).padStart(6, '0')}`
