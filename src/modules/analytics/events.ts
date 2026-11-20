/**
 * Funnel events behind the success measures (PDF §12). First-party and
 * anonymous: an event name, the page path and optionally a course — no
 * cookies, no IP addresses, no personal data.
 */
export const ANALYTICS_EVENTS = [
  'course_view',
  'inquiry_submitted',
  'demo_booked',
  'enroll_started',
  'payment_succeeded',
  'payment_failed',
  'account_created',
  'finder_started',
  'finder_completed',
  'evaluation_started',
  'evaluation_submitted',
] as const
export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[number]

/** Events a browser may report itself; the rest are recorded by the server. */
export const CLIENT_EVENTS: readonly AnalyticsEvent[] = [
  'course_view',
  'finder_started',
  'finder_completed',
]
