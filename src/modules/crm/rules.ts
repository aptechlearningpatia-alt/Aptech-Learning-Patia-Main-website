/** Kinds of request the public contact form accepts. */
export const INQUIRY_TYPES = ['question', 'callback', 'waitlist', 'notify'] as const
export type InquiryType = (typeof INQUIRY_TYPES)[number]

/** What a caller does now (the career-call form). */
export const CURRENT_STATUSES = [
  'working_professional',
  'working_it',
  'graduate',
  'student',
] as const
export type CurrentStatus = (typeof CURRENT_STATUSES)[number]

/** The part of the day a caller would like the call, in their own timezone. */
export const PREFERRED_TIMES = ['morning', 'afternoon', 'evening'] as const
export type PreferredTime = (typeof PREFERRED_TIMES)[number]

/** Requests from the Career services page (M31): a mock interview or a resume review. */
export const CAREER_REQUEST_TYPES = ['mock_interview', 'resume_review'] as const
export type CareerRequestType = (typeof CAREER_REQUEST_TYPES)[number]

/** The kind of mock-interview round someone asks for. */
export const INTERVIEW_ROUNDS = ['technical', 'hr', 'either'] as const
export type InterviewRound = (typeof INTERVIEW_ROUNDS)[number]

/** A free roadmap PDF asked for on the Resources page (M32): the download link only follows this inquiry. */
export const ROADMAP_INQUIRY_TYPE = 'roadmap' as const
export type RoadmapInquiryType = typeof ROADMAP_INQUIRY_TYPE

/** How long a roadmap PDF download link works, and the link in its confirmation email (M32). */
export const ROADMAP_LINK_MINUTES = 15
export const ROADMAP_EMAIL_LINK_DAYS = 30

/** A plan from the programme finder that a visitor asked to get on WhatsApp (M23; staff send it by hand). */
export const FINDER_PLAN_TYPE = 'finder_plan' as const

/** A visit to the institute to sit in on a live class, on a chosen day (D116). */
export const CLASS_VISIT_TYPE = 'class_visit' as const

/** "Claim your free seat" (D118): a course and batch type with a name and phone; staff call to confirm the seat. */
export const SEAT_REQUEST_TYPE = 'seat_request' as const

/**
 * Every kind of inquiry, including ones the system raises (a learner asking to
 * pay offline) and the programme finder's plans.
 */
export const ALL_INQUIRY_TYPES = [
  ...INQUIRY_TYPES,
  ...CAREER_REQUEST_TYPES,
  ROADMAP_INQUIRY_TYPE,
  'offline_payment',
  FINDER_PLAN_TYPE,
  CLASS_VISIT_TYPE,
  SEAT_REQUEST_TYPE,
] as const

/** How long after sending a finder plan its sender may still correct it ("Wrong number? Change it"). */
export const PLAN_CORRECTION_MINUTES = 30

/**
 * A finder plan can be corrected by its sender once, within
 * PLAN_CORRECTION_MINUTES of sending, while staff haven't moved it on from New.
 */
export function canCorrectFinderPlan(
  inquiry: {
    type: string
    stage: string
    createdAt: string
    finder?: { correctedAt?: string | null } | null
  },
  now: Date,
): boolean {
  return (
    inquiry.type === FINDER_PLAN_TYPE &&
    inquiry.stage === 'new' &&
    !inquiry.finder?.correctedAt &&
    now.getTime() - new Date(inquiry.createdAt).getTime() <= PLAN_CORRECTION_MINUTES * 60_000
  )
}

/** Sales pipeline stages, in order. */
export const INQUIRY_STAGES = ['new', 'contacted', 'interested', 'enrolled', 'closed'] as const
export type InquiryStage = (typeof INQUIRY_STAGES)[number]

/** Public forms: at most this many submissions per IP in the window. */
export const FORM_RATE_LIMIT = { windowMinutes: 10, maxPerWindow: 5 } as const

/**
 * When to send a demo reminder: a day before, or an hour before when booked
 * late; nothing when the demo starts within 15 minutes.
 */
export function demoReminderAt(startsAt: Date, now: Date): Date | null {
  const hour = 60 * 60 * 1000
  const dayBefore = new Date(startsAt.getTime() - 24 * hour)
  if (dayBefore.getTime() - now.getTime() > hour) return dayBefore
  const hourBefore = new Date(startsAt.getTime() - hour)
  if (hourBefore.getTime() - now.getTime() > 15 * 60 * 1000) return hourBefore
  return null
}
