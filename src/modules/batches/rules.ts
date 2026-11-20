/**
 * Batch status is set by staff; what a visitor sees ("display status") is
 * derived from it plus seats and enrollment dates. Keep these separate.
 */

export const BATCH_STATUSES = [
  'draft',
  'scheduled',
  'open',
  'closed',
  'in_progress',
  'completed',
  'cancelled',
] as const
export type BatchStatus = (typeof BATCH_STATUSES)[number]

export const BATCH_STATUS_LABELS: Record<BatchStatus, string> = {
  draft: 'Draft (hidden)',
  scheduled: 'Scheduled (enrollment not open yet)',
  open: 'Open for enrollment',
  closed: 'Enrollment closed',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

export type DisplayStatus = 'upcoming' | 'open' | 'full' | 'closed' | 'cancelled'

export type DisplayStatusInput = {
  status: BatchStatus
  capacity: number
  /** Confirmed enrollments plus active seat holds (from M9 onwards). */
  seatsTaken: number
  enrollmentOpensAt?: Date | null
  enrollmentClosesAt?: Date | null
  now: Date
}

/**
 * What visitors see for a batch. Returns null for drafts, which are never shown.
 *
 * - cancelled → Cancelled
 * - scheduled, or open but before enrollment opens → Upcoming
 * - open, after enrollment closes → Closed
 * - open with no seats left → Full
 * - open → Open
 * - closed / in progress / completed → Closed
 */
export function batchDisplayStatus(input: DisplayStatusInput): DisplayStatus | null {
  const { status, capacity, seatsTaken, enrollmentOpensAt, enrollmentClosesAt, now } = input

  switch (status) {
    case 'draft':
      return null
    case 'cancelled':
      return 'cancelled'
    case 'scheduled':
      return 'upcoming'
    case 'closed':
    case 'in_progress':
    case 'completed':
      return 'closed'
    case 'open':
      if (enrollmentOpensAt && now < enrollmentOpensAt) return 'upcoming'
      if (enrollmentClosesAt && now >= enrollmentClosesAt) return 'closed'
      if (seatsTaken >= capacity) return 'full'
      return 'open'
  }
}

/** Enrollment is possible only when the batch shows as Open. */
export function canEnroll(input: DisplayStatusInput): boolean {
  return batchDisplayStatus(input) === 'open'
}

/** Full or closed batches offer a waitlist / inquiry instead of Enroll. */
export function offersWaitlist(input: DisplayStatusInput): boolean {
  const display = batchDisplayStatus(input)
  return display === 'full' || display === 'closed'
}

export function seatsLeft(capacity: number, seatsTaken: number): number {
  return Math.max(0, capacity - seatsTaken)
}
