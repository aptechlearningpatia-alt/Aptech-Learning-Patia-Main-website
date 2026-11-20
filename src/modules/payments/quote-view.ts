import type { Format } from '@/i18n/format'

import { instalmentSchedule, instituteToday, type PriceQuote } from '../enrollment/rules'
import { INTRO_OFFER_CODE } from './intro-offer'

/** One part of an instalment plan as the payment step shows it. */
export type InstalmentPreviewPart = {
  number: number
  /** "₹11,667" */
  amount: string
  /** "30 Dec 2026" (India time); the first part is due on the day of enrolling. */
  due: string
}

/** A price quote, already formatted for the order summary. */
export type QuoteView = {
  base: string
  discount: string | null
  total: string
  code: string | null
  free: boolean
  /** The introductory offer covers the fee (no code to show or enter). */
  offer: boolean
  /**
   * The instalment plan this price would get (D91), worked out exactly as
   * enrolling does; null when the fee can't be split or the batch leaves
   * nothing to spread. Part 1 is what's due today.
   */
  instalments: InstalmentPreviewPart[] | null
}

/** The batch dates an instalment preview needs (ISO calendar dates). */
export type QuoteBatchDates = { startDate: string; endDate: string }

/**
 * Format a quote for display. With the batch's dates it also previews the
 * instalment schedule from today (India time), so the payment step shows the
 * same parts and due dates enrolling will save.
 */
export function toQuoteView(
  quote: PriceQuote,
  format: Format,
  batch?: QuoteBatchDates,
  now: Date = new Date(),
): QuoteView {
  const schedule = batch
    ? instalmentSchedule({
        totalPaise: quote.totalPaise,
        enrolledOn: instituteToday(now),
        batchStart: batch.startDate,
        batchEnd: batch.endDate,
      })
    : null
  return {
    base: format.money(quote.basePaise),
    discount: quote.discountPaise ? format.money(quote.discountPaise) : null,
    total: format.money(quote.totalPaise),
    code: quote.discountCode === INTRO_OFFER_CODE ? null : quote.discountCode,
    free: quote.totalPaise === 0,
    /** The introductory offer (D109) covers the fee: the page names it instead of a code. */
    offer: quote.discountCode === INTRO_OFFER_CODE,
    instalments:
      schedule?.map((part) => ({
        number: part.number,
        amount: format.money(part.amountPaise),
        due: format.date(part.dueOn),
      })) ?? null,
  }
}
