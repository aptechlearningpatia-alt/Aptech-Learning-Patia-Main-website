/**
 * Money is stored as integer paise everywhere. Convert only at the edges:
 * staff type rupees in the admin panel, visitors see formatted rupees.
 */

/** ₹12,999.50 → 1299950. Throws for negatives or more than 2 decimal places. */
export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees) || rupees < 0) {
    throw new Error(`Invalid amount: ${rupees}`)
  }
  const paise = Math.round(rupees * 100)
  if (Math.abs(paise - rupees * 100) > 1e-6) {
    throw new Error(`Amount has more than 2 decimal places: ${rupees}`)
  }
  return paise
}

/** True when the value is a valid rupee amount (≥ 0, at most 2 decimals). */
export function isValidRupeeAmount(rupees: unknown): rupees is number {
  if (typeof rupees !== 'number') return false
  try {
    rupeesToPaise(rupees)
    return true
  } catch {
    return false
  }
}
