/**
 * The enrolment summary's amounts while the introductory offer is on (D112):
 * the struck course price, the offer taking it off, and ₹0 due — never the
 * batch's own level fee. `offerLabel` names the offer in the discount row.
 */
export function offerMoney(was: string, offerLabel: string) {
  return {
    fee: was,
    discount: { code: offerLabel, amount: was },
    due: { kind: 'dueToday' as const, amount: '₹0' },
  }
}
