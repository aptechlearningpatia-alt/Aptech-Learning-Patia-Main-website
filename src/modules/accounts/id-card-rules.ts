/**
 * Student ID card rules (M28): when an ID is valid, which enrolment the card
 * shows, and what the public check may say about the holder. Pure functions.
 */
import { type ISODate, parseISODateParts } from '@/lib/time'
import type { BatchStatus } from '@/modules/batches/rules'
import type { EnrollmentStatus } from '@/modules/enrollment/rules'

import { PROFILE_PATH } from './profile-rules'

/** An ID stays valid to the end of the month this many months after the learner's last batch ends. */
export const ID_VALID_MONTHS = 12

/** Where a learner downloads their own card (PDF): beside the profile (`/account/id-card`). */
export const ID_CARD_DOWNLOAD_PATH = `${PROFILE_PATH}/id-card`

/** An ID card code: 128 random bits as 22 base64url characters. */
export const ID_CARD_TOKEN = /^[A-Za-z0-9_-]{22}$/

/** The public check behind a card's QR code. */
export function idCheckPath(token: string): string {
  return `/id/${token}`
}

/** The part of an enrolment the card reads. */
export type CardEnrolment = {
  status: EnrollmentStatus
  batchStatus: BatchStatus
  startDate: ISODate
  endDate: ISODate
}

/** Whether an ID is valid now, has expired, or was never active. */
export type CardState = 'active' | 'expired' | 'inactive'

/** An ID's state and the last day it is (or was) valid. */
export type CardValidity =
  | { state: 'active' | 'expired'; validUntil: ISODate }
  | { state: 'inactive'; validUntil: null }

/** Paid (confirmed) or finished (completed) enrolments in a batch that wasn't cancelled make an ID valid. */
export function countsForCard(enrolment: CardEnrolment): boolean {
  return (
    (enrolment.status === 'confirmed' || enrolment.status === 'completed') &&
    enrolment.batchStatus !== 'cancelled'
  )
}

/** The last day of the month `months` after `date`'s month: ('2026-12-13', 12) → '2027-12-31'. */
export function endOfMonthAfter(date: ISODate, months: number): ISODate {
  const [y, m] = parseISODateParts(date)
  // Day 0 of the following month is the last day of the month we want.
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0))
  return last.toISOString().slice(0, 10)
}

/** Whether an ID is valid on `today` (an IST calendar date), and until when. */
export function cardValidity(enrolments: readonly CardEnrolment[], today: ISODate): CardValidity {
  const ends = enrolments
    .filter(countsForCard)
    .map((e) => endOfMonthAfter(e.endDate, ID_VALID_MONTHS))
  if (!ends.length) return { state: 'inactive', validUntil: null }
  const validUntil = ends.sort().at(-1)!
  return { state: today <= validUntil ? 'active' : 'expired', validUntil }
}

/**
 * The enrolment the card shows: one running today (earliest start first), else
 * the next to start, else the last to end. Only enrolments that count; null when none.
 */
export function primaryEnrolment<E extends CardEnrolment>(
  enrolments: readonly E[],
  today: ISODate,
): E | null {
  const counted = enrolments.filter(countsForCard)
  const byStart = (a: E, b: E) => a.startDate.localeCompare(b.startDate)
  const running = counted.filter((e) => e.startDate <= today && today <= e.endDate).sort(byStart)
  if (running[0]) return running[0]
  const next = counted.filter((e) => e.startDate > today).sort(byStart)
  if (next[0]) return next[0]
  return [...counted].sort((a, b) => b.endDate.localeCompare(a.endDate))[0] ?? null
}

/** What a verifier sees of a name: the first word and the last word's initial ("Priyanka Sahoo" → "Priyanka S."). */
export function firstNameAndInitial(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length < 2) return words[0] ?? ''
  return `${words[0]} ${Array.from(words.at(-1)!)[0]!.toLocaleUpperCase()}.`
}
