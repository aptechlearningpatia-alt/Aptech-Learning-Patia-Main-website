/**
 * Enrollment and payment rules as pure functions. Statuses are kept separate
 * (an enrollment can be pending while a payment fails and is retried), and
 * every status change goes through these transition tables.
 */

import { addDays, DEFAULT_TIMEZONE, daysBetween, type ISODate, todayIn } from '@/lib/time'

import { INSTALMENT_COUNT } from '../catalog/programmes'

export const SEAT_HOLD_MINUTES = 15

/** A learner can have at most this many unpaid checkouts holding seats at once. */
export const MAX_OPEN_CHECKOUTS = 3

/** Seat hold when the learner chooses to pay offline (bank transfer, UPI, cash): time to pay and for staff to check it. */
export const OFFLINE_HOLD_HOURS = 48

// ─── Enrollment ───────────────────────────────────────────────────────────────

export const ENROLLMENT_STATUSES = [
  'pending_payment',
  'confirmed',
  'completed',
  'cancelled',
  'withdrawn',
] as const
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number]

export type EnrollmentEvent =
  | 'payment_succeeded' // money received (verified online payment or recorded offline payment)
  | 'hold_expired' // checkout abandoned
  | 'cancelled' // learner or staff cancelled before paying
  | 'withdrawn' // left after paying (refund handled separately)
  | 'course_completed'

const ENROLLMENT_TRANSITIONS: Record<
  EnrollmentStatus,
  Partial<Record<EnrollmentEvent, EnrollmentStatus>>
> = {
  pending_payment: {
    payment_succeeded: 'confirmed',
    hold_expired: 'cancelled',
    cancelled: 'cancelled',
  },
  confirmed: { withdrawn: 'withdrawn', course_completed: 'completed' },
  completed: {},
  // A late payment can still take a free seat after an abandoned checkout (see confirmEnrollmentPayment).
  cancelled: {},
  withdrawn: {},
}

// ─── Payment ──────────────────────────────────────────────────────────────────

export const PAYMENT_STATUSES = [
  'created',
  'pending',
  'succeeded',
  'failed',
  'refund_pending',
  'refunded',
  'partially_refunded',
] as const
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]

export type PaymentEvent =
  | 'checkout_opened'
  | 'provider_succeeded'
  | 'provider_failed'
  | 'provider_pending'
  | 'refund_requested'
  | 'refund_completed_full'
  | 'refund_completed_partial'
  | 'refund_rejected'
  | 'refund_rejected_after_partial'

const PAYMENT_TRANSITIONS: Record<PaymentStatus, Partial<Record<PaymentEvent, PaymentStatus>>> = {
  created: {
    checkout_opened: 'pending',
    provider_succeeded: 'succeeded',
    provider_failed: 'failed',
    provider_pending: 'pending',
  },
  pending: {
    provider_succeeded: 'succeeded',
    provider_failed: 'failed',
    provider_pending: 'pending',
  },
  succeeded: { refund_requested: 'refund_pending' },
  // A gateway can capture money after reporting a failure (late capture): accept it.
  failed: { provider_succeeded: 'succeeded' },
  refund_pending: {
    refund_completed_full: 'refunded',
    refund_completed_partial: 'partially_refunded',
    refund_rejected: 'succeeded',
    // Rejecting a second request on a payment that was already partly refunded.
    refund_rejected_after_partial: 'partially_refunded',
  },
  refunded: {},
  partially_refunded: { refund_requested: 'refund_pending' },
}

export class InvalidTransitionError extends Error {
  constructor(kind: string, from: string, event: string) {
    super(`Cannot apply "${event}" to a ${kind} that is "${from}"`)
    this.name = 'InvalidTransitionError'
  }
}

export function nextEnrollmentStatus(
  from: EnrollmentStatus,
  event: EnrollmentEvent,
): EnrollmentStatus {
  const to = ENROLLMENT_TRANSITIONS[from][event]
  if (!to) throw new InvalidTransitionError('enrollment', from, event)
  return to
}

export function nextPaymentStatus(from: PaymentStatus, event: PaymentEvent): PaymentStatus {
  const to = PAYMENT_TRANSITIONS[from][event]
  if (!to) throw new InvalidTransitionError('payment', from, event)
  return to
}

/** True when this event is a valid move from `from` (for idempotent handlers: re-delivered events become no-ops). */
export const canApplyPaymentEvent = (from: PaymentStatus, event: PaymentEvent) =>
  !!PAYMENT_TRANSITIONS[from][event]

/** Enrollments that hold or own a seat. */
export const SEAT_HOLDING_STATUSES: readonly EnrollmentStatus[] = [
  'pending_payment',
  'confirmed',
  'completed',
]

// ─── Instalments (M26, D91) ───────────────────────────────────────────────────

/** How an enrolment is paid: all at once, or in INSTALMENT_COUNT parts. */
export const PAYMENT_PLANS = ['full', 'instalments'] as const
export type PaymentPlan = (typeof PAYMENT_PLANS)[number]

/** Days after the batch's start date each later instalment falls due (#2, #3). */
export const INSTALMENT_GAP_DAYS = 30
/** The first reminder goes out this many days before a due date (a second one on the day). */
export const INSTALMENT_REMINDER_DAYS = 3
/** An instalment still unpaid this many days after its due date is overdue. */
export const OVERDUE_GRACE_DAYS = 7

export const INSTALMENT_STATUSES = ['scheduled', 'paid', 'overdue', 'cancelled'] as const
export type InstalmentStatus = (typeof INSTALMENT_STATUSES)[number]

export type InstalmentEvent =
  | 'paid' // verified online payment or staff-recorded offline payment
  | 'grace_ended' // still unpaid OVERDUE_GRACE_DAYS after its due date
  | 'due_date_moved' // staff gave more time
  | 'cancelled' // the enrolment ended (withdrawn, cancelled) before it was paid

const INSTALMENT_TRANSITIONS: Record<
  InstalmentStatus,
  Partial<Record<InstalmentEvent, InstalmentStatus>>
> = {
  scheduled: {
    paid: 'paid',
    grace_ended: 'overdue',
    due_date_moved: 'scheduled',
    cancelled: 'cancelled',
  },
  overdue: { paid: 'paid', due_date_moved: 'scheduled', cancelled: 'cancelled' },
  paid: {},
  cancelled: {},
}

/** The status an instalment moves to; throws for a move the rules don't allow. */
export function nextInstalmentStatus(
  from: InstalmentStatus,
  event: InstalmentEvent,
): InstalmentStatus {
  const to = INSTALMENT_TRANSITIONS[from][event]
  if (!to) throw new InvalidTransitionError('instalment', from, event)
  return to
}

/** True when this event is a valid move from `from` (re-run jobs and repeated payments become no-ops). */
export const canApplyInstalmentEvent = (from: InstalmentStatus, event: InstalmentEvent) =>
  !!INSTALMENT_TRANSITIONS[from][event]

/** Unpaid instalments that are still owed. */
export const OWED_INSTALMENT_STATUSES: readonly InstalmentStatus[] = ['scheduled', 'overdue']

/**
 * Where an instalment plan stands as a whole (Enrollments.balanceStatus):
 * on track, overdue (an instalment is past its grace days: recordings and
 * notes pause, live classes stay open) or paid off.
 */
export const BALANCE_STATUSES = ['on_track', 'overdue', 'paid_off'] as const
export type BalanceStatus = (typeof BALANCE_STATUSES)[number]

export type BalanceEvent = 'instalment_overdue' | 'overdue_cleared' | 'paid_off'

const BALANCE_TRANSITIONS: Record<BalanceStatus, Partial<Record<BalanceEvent, BalanceStatus>>> = {
  on_track: { instalment_overdue: 'overdue', paid_off: 'paid_off' },
  overdue: { overdue_cleared: 'on_track', paid_off: 'paid_off' },
  paid_off: {},
}

/** The balance status an event moves to; throws for a move the rules don't allow. */
export function nextBalanceStatus(from: BalanceStatus, event: BalanceEvent): BalanceStatus {
  const to = BALANCE_TRANSITIONS[from][event]
  if (!to) throw new InvalidTransitionError('balance', from, event)
  return to
}

/**
 * The balance status that follows from a schedule's instalments: paid off
 * once every owed part is paid, overdue while any part is overdue, otherwise
 * back on track. Unchanged when no transition applies.
 */
export function balanceAfter(
  current: BalanceStatus,
  schedule: readonly { status: InstalmentStatus }[],
): BalanceStatus {
  const live = schedule.filter((part) => part.status !== 'cancelled')
  const event: BalanceEvent =
    live.length > 0 && live.every((part) => part.status === 'paid')
      ? 'paid_off'
      : live.some((part) => part.status === 'overdue')
        ? 'instalment_overdue'
        : 'overdue_cleared'
  return BALANCE_TRANSITIONS[current][event] ?? current
}

/**
 * A fee split into parts, in paise: every part but the last is the fee divided
 * by the count and rounded up to a whole rupee; the last takes what is left, so
 * the parts always add up to the fee exactly (₹34,999 → ₹11,667 + ₹11,667 +
 * ₹11,665). Null when the fee is too small to split (a part would be ₹0 or less).
 */
export function instalmentAmounts(totalPaise: number, count = INSTALMENT_COUNT): number[] | null {
  if (!Number.isInteger(totalPaise) || totalPaise <= 0 || !Number.isInteger(count) || count < 2)
    return null
  const part = Math.ceil(totalPaise / count / 100) * 100
  const last = totalPaise - part * (count - 1)
  if (last <= 0) return null
  return [...Array.from({ length: count - 1 }, () => part), last]
}

export type PlannedInstalment = { number: number; amountPaise: number; dueOn: ISODate }

/**
 * The instalment schedule for an enrolment (D91): #1 is due on the day of
 * enrolling, #2 on the batch's start date + 30 days, #3 on its start date + 60
 * days — never after the batch's end date, never before the day of enrolling
 * and never before the part before it. Null when the fee can't be split or
 * every part would fall due on the day of enrolling (nothing to spread).
 */
export function instalmentSchedule({
  totalPaise,
  enrolledOn,
  batchStart,
  batchEnd,
  count = INSTALMENT_COUNT,
}: {
  totalPaise: number
  /** The day of enrolling, in the institute's calendar (India time). */
  enrolledOn: ISODate
  batchStart: ISODate
  batchEnd: ISODate
  count?: number
}): PlannedInstalment[] | null {
  const amounts = instalmentAmounts(totalPaise, count)
  if (!amounts) return null
  let previous = enrolledOn
  const schedule = amounts.map((amountPaise, index) => {
    let dueOn = index === 0 ? enrolledOn : addDays(batchStart, INSTALMENT_GAP_DAYS * index)
    if (dueOn > batchEnd) dueOn = batchEnd
    if (dueOn < previous) dueOn = previous
    previous = dueOn
    return { number: index + 1, amountPaise, dueOn }
  })
  return schedule[schedule.length - 1]!.dueOn > enrolledOn ? schedule : null
}

/** The day an unpaid instalment becomes overdue. */
export const overdueOn = (dueOn: ISODate): ISODate => addDays(dueOn, OVERDUE_GRACE_DAYS)

/** True once an unpaid instalment is past its grace days (`today` in India time). */
export const isPastGrace = (dueOn: ISODate, today: ISODate): boolean =>
  daysBetween(dueOn, today) >= OVERDUE_GRACE_DAYS

/**
 * Which reminder an unpaid instalment needs today, if any: "before" from
 * INSTALMENT_REMINDER_DAYS before its due date, "due" from the due date on.
 * The job sends each at most once (it records when it sent them).
 */
export function reminderFor(
  dueOn: ISODate,
  today: ISODate,
  sent: { before: boolean; due: boolean },
): 'before' | 'due' | null {
  const daysLeft = daysBetween(today, dueOn)
  if (daysLeft <= 0) return sent.due ? null : 'due'
  if (daysLeft <= INSTALMENT_REMINDER_DAYS) return sent.before ? null : 'before'
  return null
}

/** How an instalment reads to its learner today. */
export type InstalmentState = 'paid' | 'upcoming' | 'due_soon' | 'due' | 'overdue' | 'cancelled'

/** An instalment's learner-facing state on a day (India time). */
export function instalmentState(
  part: { status: InstalmentStatus; dueOn: ISODate },
  today: ISODate,
): InstalmentState {
  if (part.status === 'paid' || part.status === 'cancelled' || part.status === 'overdue')
    return part.status
  const daysLeft = daysBetween(today, part.dueOn)
  if (daysLeft <= 0) return 'due'
  return daysLeft <= INSTALMENT_REMINDER_DAYS ? 'due_soon' : 'upcoming'
}

/**
 * Whether an enrolment's recordings and notes are paused for payment. Live
 * classes stay open. M29/M30 read this. Two cases:
 * - an instalment is overdue (D91);
 * - the fee is set after a consultation (D115) and nothing is paid yet: the
 *   first class day (`feeGraceUntil`) is free, after that they pause until
 *   the first payment (`today` in India time).
 */
export const learningPausedForPayment = (
  enrollment: {
    paymentPlan?: string | null
    balanceStatus?: string | null
    feeStatus?: string | null
    feeGraceUntil?: string | null
  },
  today: ISODate,
): boolean =>
  (enrollment.balanceStatus === 'overdue' &&
    (enrollment.paymentPlan === 'instalments' || enrollment.feeStatus === 'paying')) ||
  (FEE_UNPAID_STATUSES.includes(enrollment.feeStatus as FeeStatus) &&
    !!enrollment.feeGraceUntil &&
    today > enrollment.feeGraceUntil)

// ─── Fee set after a consultation (D115) ──────────────────────────────────────

/**
 * Where an enrolment whose fee is set after a consultation stands
 * (Enrollments.feeStatus; empty for every other enrolment): the seat was
 * taken free; staff set the fee; the learner (or staff for them) picks full or
 * instalments, which writes the instalment rows; staff record the first
 * payment at the office; after that it is collected like any instalment plan.
 */
export const FEE_STATUSES = ['awaiting_fee', 'awaiting_plan', 'awaiting_first', 'paying'] as const
export type FeeStatus = (typeof FEE_STATUSES)[number]

export type FeeEvent = 'fee_set' | 'plan_chosen' | 'first_paid'

const FEE_TRANSITIONS: Record<FeeStatus, Partial<Record<FeeEvent, FeeStatus>>> = {
  awaiting_fee: { fee_set: 'awaiting_plan' },
  // Staff may correct the fee until a plan is chosen.
  awaiting_plan: { fee_set: 'awaiting_plan', plan_chosen: 'awaiting_first' },
  awaiting_first: { first_paid: 'paying' },
  paying: {},
}

/** Nothing paid yet: recordings and notes pause after the first class day. */
export const FEE_UNPAID_STATUSES: readonly FeeStatus[] = [
  'awaiting_fee',
  'awaiting_plan',
  'awaiting_first',
]

/** The fee status an event moves to; throws for a move the rules don't allow. */
export function nextFeeStatus(from: FeeStatus, event: FeeEvent): FeeStatus {
  const to = FEE_TRANSITIONS[from][event]
  if (!to) throw new InvalidTransitionError('fee', from, event)
  return to
}

/** True when this event is a valid move from `from`. */
export const canApplyFeeEvent = (from: FeeStatus, event: FeeEvent) => !!FEE_TRANSITIONS[from][event]

/** The free day for a fee-later enrolment: the batch's first class, or the day of enrolling if it has started. */
export const feeGraceDay = (batchStart: ISODate, enrolledOn: ISODate): ISODate =>
  batchStart > enrolledOn ? batchStart : enrolledOn

/** Highest fee staff can set (₹10 lakh), a guard against typos. */
export const MAX_FEE_PAISE = 10_00_000_00

/** The calendar day (India time) an instant falls on, for due dates. */
export const instituteToday = (now: Date = new Date()): ISODate => todayIn(DEFAULT_TIMEZONE, now)

// ─── Discounts and price ──────────────────────────────────────────────────────

export type DiscountRule = {
  code: string
  type: 'percent' | 'flat'
  /** Percent (1–100) or flat amount in paise. */
  value: number
  active: boolean
  validFrom?: string | null
  validUntil?: string | null
  maxRedemptions?: number | null
  maxPerUser?: number | null
  minAmountPaise?: number | null
  /** Empty = every course. */
  courseIds: number[]
  /** Empty = every batch of the allowed courses. */
  batchIds: number[]
}

export type DiscountRejection =
  | 'inactive'
  | 'not_started'
  | 'expired'
  | 'used_up'
  | 'already_used'
  | 'not_for_this_course'
  | 'below_minimum'

/** Why a code can't be used for this purchase, or null if it can. */
export function discountRejection(
  rule: DiscountRule,
  context: {
    courseId: number
    batchId: number
    basePaise: number
    redemptions: number
    userRedemptions: number
    now: Date
  },
): DiscountRejection | null {
  if (!rule.active) return 'inactive'
  if (rule.validFrom && context.now < new Date(rule.validFrom)) return 'not_started'
  if (rule.validUntil && context.now > new Date(rule.validUntil)) return 'expired'
  if (rule.maxRedemptions != null && context.redemptions >= rule.maxRedemptions) return 'used_up'
  if (rule.maxPerUser != null && context.userRedemptions >= rule.maxPerUser) return 'already_used'
  if (rule.courseIds.length && !rule.courseIds.includes(context.courseId))
    return 'not_for_this_course'
  if (rule.batchIds.length && !rule.batchIds.includes(context.batchId)) return 'not_for_this_course'
  if (rule.minAmountPaise != null && context.basePaise < rule.minAmountPaise) return 'below_minimum'
  return null
}

export type PriceQuote = {
  basePaise: number
  discountPaise: number
  totalPaise: number
  discountCode: string | null
}

/**
 * The amount to pay. Percent discounts are rounded down to whole rupees so
 * totals never carry paise fractions; a discount never makes the price negative.
 */
export function quotePrice(
  basePaise: number,
  discount?: Pick<DiscountRule, 'code' | 'type' | 'value'> | null,
): PriceQuote {
  if (!Number.isInteger(basePaise) || basePaise < 0)
    throw new Error(`Invalid base price: ${basePaise}`)
  if (!discount) return { basePaise, discountPaise: 0, totalPaise: basePaise, discountCode: null }
  const raw =
    discount.type === 'percent'
      ? Math.floor((basePaise * Math.min(Math.max(discount.value, 0), 100)) / 100 / 100) * 100
      : Math.max(0, Math.round(discount.value))
  const discountPaise = Math.min(raw, basePaise)
  return {
    basePaise,
    discountPaise,
    totalPaise: basePaise - discountPaise,
    discountCode: discount.code,
  }
}

// ─── References ───────────────────────────────────────────────────────────────

/** The institute's calendar year for an instant (India time), for references. */
const year = (at: Date) => todayIn(DEFAULT_TIMEZONE, at).slice(0, 4)

/** "LH-2026-000123": shown to learners and on receipts. */
export const enrollmentReference = (id: number, createdAt: Date) =>
  `LH-${year(createdAt)}-${String(id).padStart(6, '0')}`

/** "RC-2026-000045": receipt number for a successful payment. */
export const receiptNumber = (paymentId: number, paidAt: Date) =>
  `RC-${year(paidAt)}-${String(paymentId).padStart(6, '0')}`

/** Normalise what a learner typed as a code: trimmed, upper-case. */
export const normalizeCode = (code: string) => code.trim().toUpperCase()

/**
 * Whether visitors can enrol and pay online on the public site (D135: no).
 * Staff enrol a learner after the advisor's call (staffEnroll) and set the
 * fee (D115); the public enrolment steps lead back to the course.
 */
export const ONLINE_ENROLMENT_OPEN = false
