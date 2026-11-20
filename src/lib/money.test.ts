import { describe, expect, it } from 'vitest'

import { isValidRupeeAmount, rupeesToPaise } from './money'

describe('rupeesToPaise', () => {
  it('converts whole and fractional rupees exactly', () => {
    expect(rupeesToPaise(12999)).toBe(1299900)
    expect(rupeesToPaise(12999.5)).toBe(1299950)
    expect(rupeesToPaise(0.1 + 0.2)).toBe(30) // floating-point noise is absorbed
    expect(rupeesToPaise(0)).toBe(0)
  })

  it('rejects negatives, NaN and sub-paise amounts', () => {
    expect(() => rupeesToPaise(-1)).toThrow()
    expect(() => rupeesToPaise(Number.NaN)).toThrow()
    expect(() => rupeesToPaise(10.005)).toThrow(/2 decimal places/)
  })

  it('isValidRupeeAmount mirrors the conversion rules', () => {
    expect(isValidRupeeAmount(999.99)).toBe(true)
    expect(isValidRupeeAmount(10.005)).toBe(false)
    expect(isValidRupeeAmount('100')).toBe(false)
  })
})
