/**
 * Support request rules. Like enrollment and payment statuses, every status
 * change goes through this transition table.
 */
export const SUPPORT_STATUSES = ['open', 'in_progress', 'resolved', 'closed'] as const
export type SupportStatus = (typeof SUPPORT_STATUSES)[number]

export const SUPPORT_CATEGORIES = [
  'enrollment',
  'payment',
  'classes',
  'career',
  'technical',
  'other',
] as const
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number]

export type SupportEvent = 'learner_replied' | 'staff_replied' | 'resolved' | 'closed'

const TRANSITIONS: Record<SupportStatus, Partial<Record<SupportEvent, SupportStatus>>> = {
  open: {
    learner_replied: 'open',
    staff_replied: 'in_progress',
    resolved: 'resolved',
    closed: 'closed',
  },
  in_progress: {
    learner_replied: 'in_progress',
    staff_replied: 'in_progress',
    resolved: 'resolved',
    closed: 'closed',
  },
  // A learner writing back reopens a resolved request.
  resolved: { learner_replied: 'open', staff_replied: 'in_progress', closed: 'closed' },
  closed: {},
}

/** The status after an event, or null when the event isn't allowed (e.g. replying to a closed request). */
export function nextSupportStatus(from: SupportStatus, event: SupportEvent): SupportStatus | null {
  return TRANSITIONS[from][event] ?? null
}

/** Resolved requests close by themselves after this many days without a reply. */
export const AUTO_CLOSE_DAYS = 7

/** At most this many new requests per learner per hour. */
export const NEW_REQUESTS_PER_HOUR = 5

/** "SR-2026-000042" from the request id and its creation year. */
export function supportReference(id: number, createdAt: Date): string {
  return `SR-${createdAt.getUTCFullYear()}-${String(id).padStart(6, '0')}`
}
