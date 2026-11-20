import { describe, expect, it } from 'vitest'

import {
  generateSessionSlots,
  MAX_SESSIONS_PER_BATCH,
  scheduleTags,
  validateSchedule,
} from './schedule'

const base = {
  startDate: '2026-11-02', // Monday
  endDate: '2026-11-15', // Sunday, two weeks later
  weekdays: ['mon', 'wed', 'fri'] as const,
  startTime: '19:30',
  durationMinutes: 90,
  timeZone: 'Asia/Kolkata',
}
const schedule = (overrides: Partial<Parameters<typeof generateSessionSlots>[0]> = {}) => ({
  ...base,
  weekdays: [...base.weekdays],
  ...overrides,
})

describe('generateSessionSlots', () => {
  it('creates one session per matching weekday, inclusive of both ends', () => {
    const slots = generateSessionSlots(schedule())
    expect(slots.map((s) => s.date)).toEqual([
      '2026-11-02',
      '2026-11-04',
      '2026-11-06',
      '2026-11-09',
      '2026-11-11',
      '2026-11-13',
    ])
  })

  it('places sessions at the batch wall-clock time and sets the duration', () => {
    const [first] = generateSessionSlots(schedule())
    expect(first!.startsAt.toISOString()).toBe('2026-11-02T14:00:00.000Z') // 19:30 IST
    expect(first!.endsAt.toISOString()).toBe('2026-11-02T15:30:00.000Z')
  })

  it('includes the end date when it is a class day', () => {
    const slots = generateSessionSlots(schedule({ weekdays: ['sun'] }))
    expect(slots.map((s) => s.date)).toEqual(['2026-11-08', '2026-11-15'])
  })

  it('skips holidays', () => {
    const slots = generateSessionSlots(schedule({ holidays: ['2026-11-09'] }))
    expect(slots.map((s) => s.date)).not.toContain('2026-11-09')
    expect(slots).toHaveLength(5)
  })

  it('keeps local class time steady across a daylight-saving change in the batch zone', () => {
    // A New York evening batch spanning the 2026-11-01 DST change.
    const slots = generateSessionSlots(
      schedule({
        startDate: '2026-10-26',
        endDate: '2026-11-06',
        weekdays: ['mon'],
        startTime: '18:00',
        timeZone: 'America/New_York',
      }),
    )
    expect(slots.map((s) => s.startsAt.toISOString())).toEqual([
      '2026-10-26T22:00:00.000Z', // 18:00 EDT
      '2026-11-02T23:00:00.000Z', // 18:00 EST
    ])
  })

  it('returns no sessions when no weekday falls in the range', () => {
    expect(
      generateSessionSlots(schedule({ startDate: '2026-11-03', endDate: '2026-11-03' })),
    ).toEqual([])
  })

  it('refuses schedules that would create an absurd number of sessions', () => {
    expect(() =>
      generateSessionSlots(
        schedule({ endDate: '2036-11-02', weekdays: ['mon', 'tue', 'wed', 'thu', 'fri'] }),
      ),
    ).toThrow(new RegExp(`limit ${MAX_SESSIONS_PER_BATCH}`))
  })

  it('throws with every problem listed for an invalid schedule', () => {
    expect(() =>
      generateSessionSlots(schedule({ endDate: '2026-10-01', weekdays: [], timeZone: 'IST' })),
    ).toThrow(/End date.*class day.*timezone/)
  })
})

describe('validateSchedule', () => {
  it('accepts a valid schedule', () => {
    expect(validateSchedule(schedule())).toEqual([])
  })

  it('rejects bad durations, times and holiday dates', () => {
    const problems = validateSchedule(
      schedule({ durationMinutes: 5, startTime: '7pm', holidays: ['Diwali'] }),
    )
    expect(problems).toHaveLength(3)
  })
})

describe('scheduleTags', () => {
  it('classifies weekday evening batches', () => {
    expect(scheduleTags(['mon', 'wed', 'fri'], '19:30')).toEqual(['weekday', 'evening'])
  })

  it('classifies weekend morning batches', () => {
    expect(scheduleTags(['sat', 'sun'], '10:00')).toEqual(['weekend', 'morning'])
  })

  it('tags mixed-day batches as both', () => {
    expect(scheduleTags(['fri', 'sat'], '14:00')).toEqual(['weekday', 'weekend', 'afternoon'])
  })

  it('uses 17:00 as the start of the evening', () => {
    expect(scheduleTags(['mon'], '16:59')).toContain('afternoon')
    expect(scheduleTags(['mon'], '17:00')).toContain('evening')
  })
})
