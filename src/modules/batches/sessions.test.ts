import { describe, expect, it } from 'vitest'

import { isReplaceable, scheduleChanged } from './sessions'

const now = new Date('2026-11-05T12:00:00Z')
const future = '2026-11-06T14:00:00.000Z'
const past = '2026-11-04T14:00:00.000Z'

describe('isReplaceable', () => {
  it('replaces only future, scheduled, untouched sessions', () => {
    expect(isReplaceable({ status: 'scheduled', customized: false, startsAt: future }, now)).toBe(
      true,
    )
  })

  it('keeps past sessions', () => {
    expect(isReplaceable({ status: 'scheduled', customized: false, startsAt: past }, now)).toBe(
      false,
    )
  })

  it('keeps hand-edited sessions', () => {
    expect(isReplaceable({ status: 'scheduled', customized: true, startsAt: future }, now)).toBe(
      false,
    )
  })

  it('keeps cancelled, rescheduled and completed sessions', () => {
    for (const status of ['cancelled', 'rescheduled', 'completed'] as const) {
      expect(isReplaceable({ status, customized: false, startsAt: future }, now)).toBe(false)
    }
  })
})

describe('scheduleChanged', () => {
  const batch = {
    startDate: '2026-11-02',
    endDate: '2026-11-30',
    weekdays: ['mon', 'wed'] as ('mon' | 'wed')[],
    startTime: '19:30',
    durationMinutes: 90,
    timezone: 'Asia/Kolkata',
    holidays: [{ date: '2026-11-09', note: 'Holiday' }],
  }

  it('is true for a new batch', () => {
    expect(scheduleChanged(undefined, batch)).toBe(true)
  })

  it('detects changes to any schedule field', () => {
    expect(scheduleChanged(batch, { ...batch, startTime: '20:00' })).toBe(true)
    expect(scheduleChanged(batch, { ...batch, weekdays: ['mon'] })).toBe(true)
    expect(scheduleChanged(batch, { ...batch, timezone: 'Asia/Dubai' })).toBe(true)
    expect(scheduleChanged(batch, { ...batch, holidays: [] })).toBe(true)
  })

  it('ignores holiday notes, which do not affect dates', () => {
    expect(
      scheduleChanged(batch, { ...batch, holidays: [{ date: '2026-11-09', note: 'Diwali' }] }),
    ).toBe(false)
  })
})
