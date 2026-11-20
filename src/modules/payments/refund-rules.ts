/**
 * The refund policy as rules. These follow the sample Refund policy page
 * (SPEC §8.2 is still open): change both together.
 * - Up to 7 days before the first class: full refund.
 * - After the batch starts, within its first two classes: the fee minus the classes already held.
 * - Anything else: staff decide.
 */
export const FULL_REFUND_DAYS_BEFORE_START = 7
export const PRO_RATA_WITHIN_CLASSES = 2

export type RefundSuggestion =
  | { rule: 'full' | 'pro_rata'; amountPaise: number }
  | { rule: 'review'; amountPaise: null }

/** What the policy says a learner gets back today. Amounts round down to whole rupees. */
export function suggestRefund({
  refundablePaise,
  daysUntilStart,
  classesHeld,
  totalClasses,
}: {
  /** Paid and not yet refunded. */
  refundablePaise: number
  /** Calendar days from today to the first class (negative once it has started). */
  daysUntilStart: number
  classesHeld: number
  totalClasses: number
}): RefundSuggestion {
  if (classesHeld === 0 && daysUntilStart >= FULL_REFUND_DAYS_BEFORE_START)
    return { rule: 'full', amountPaise: refundablePaise }
  if (classesHeld > 0 && classesHeld <= PRO_RATA_WITHIN_CLASSES && totalClasses > 0) {
    const share = (refundablePaise * (totalClasses - classesHeld)) / totalClasses
    return { rule: 'pro_rata', amountPaise: Math.floor(share / 100) * 100 }
  }
  return { rule: 'review', amountPaise: null }
}
