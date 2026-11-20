import { describe, expect, it } from 'vitest'

import {
  addDays,
  eachDate,
  formatInstant,
  isISODate,
  isTimeOfDay,
  isValidTimeZone,
  sameClock,
  todayIn,
  utcOffsetMinutes,
  weekdayOf,
  zonedTimeToUtc,
  zoneAbbreviation,
} from './time'

describe('validation', () => {
  it('isValidTimeZone accepts IANA names only (not abbreviations like EST)', () => {
    for (const tz of [
      'Asia/Kolkata',
      'America/New_York',
      'America/Argentina/Buenos_Aires',
      'Etc/GMT+5',
      'UTC',
    ]) {
      expect(isValidTimeZone(tz)).toBe(true)
    }
    for (const tz of ['', 'India', 'Asia/Kolkatta', 'not a zone', 'IST', 'EST', 'PST']) {
      expect(isValidTimeZone(tz)).toBe(false)
    }
  })

  it('isISODate rejects impossible dates and other formats', () => {
    expect(isISODate('2026-11-02')).toBe(true)
    expect(isISODate('2028-02-29')).toBe(true) // leap year
    for (const v of ['2026-02-30', '2026-13-01', '02-11-2026', '2026-1-2', '']) {
      expect(isISODate(v)).toBe(false)
    }
  })

  it('isTimeOfDay accepts 24-hour HH:mm', () => {
    expect(isTimeOfDay('00:00')).toBe(true)
    expect(isTimeOfDay('19:30')).toBe(true)
    for (const v of ['24:00', '7:30', '19:60', '7pm']) expect(isTimeOfDay(v)).toBe(false)
  })
})

describe('zonedTimeToUtc', () => {
  it('converts IST wall-clock time to UTC', () => {
    expect(zonedTimeToUtc('2026-11-02', '19:30', 'Asia/Kolkata').toISOString()).toBe(
      '2026-11-02T14:00:00.000Z',
    )
  })

  it('keeps the wall-clock time across a daylight-saving change', () => {
    // New York leaves DST on 2026-11-01: 18:00 EDT = 22:00Z, 18:00 EST = 23:00Z.
    expect(zonedTimeToUtc('2026-10-30', '18:00', 'America/New_York').toISOString()).toBe(
      '2026-10-30T22:00:00.000Z',
    )
    expect(zonedTimeToUtc('2026-11-02', '18:00', 'America/New_York').toISOString()).toBe(
      '2026-11-02T23:00:00.000Z',
    )
  })

  it('handles times that cross midnight UTC', () => {
    expect(zonedTimeToUtc('2026-11-02', '03:00', 'Asia/Kolkata').toISOString()).toBe(
      '2026-11-01T21:30:00.000Z',
    )
  })

  it('rejects bad input', () => {
    expect(() => zonedTimeToUtc('2026-11-02', '19:30', 'Mars/Base')).toThrow(/timezone/)
    expect(() => zonedTimeToUtc('2026-02-30', '19:30', 'UTC')).toThrow(/date/)
    expect(() => zonedTimeToUtc('2026-11-02', '7:30pm', 'UTC')).toThrow(/time/)
  })
})

describe('calendar helpers', () => {
  it('eachDate is inclusive and crosses month/year boundaries', () => {
    expect(eachDate('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ])
    expect(eachDate('2026-11-02', '2026-11-01')).toEqual([])
  })

  it('weekdayOf', () => {
    expect(weekdayOf('2026-11-02')).toBe('mon')
    expect(weekdayOf('2026-11-08')).toBe('sun')
  })

  it('addDays', () => {
    expect(addDays('2026-02-27', 2)).toBe('2026-03-01')
    expect(addDays('2026-11-02', -2)).toBe('2026-10-31')
  })

  it('todayIn depends on the zone', () => {
    const instant = new Date('2026-11-01T20:00:00Z') // 01:30 next day in IST
    expect(todayIn('Asia/Kolkata', instant)).toBe('2026-11-02')
    expect(todayIn('America/New_York', instant)).toBe('2026-11-01')
  })
})

describe('display', () => {
  const sessionStart = zonedTimeToUtc('2026-11-02', '19:30', 'Asia/Kolkata')

  it('utcOffsetMinutes follows daylight saving', () => {
    expect(utcOffsetMinutes('Asia/Kolkata', sessionStart)).toBe(330)
    expect(utcOffsetMinutes('America/New_York', new Date('2026-10-30T12:00:00Z'))).toBe(-240)
    expect(utcOffsetMinutes('America/New_York', new Date('2026-11-02T12:00:00Z'))).toBe(-300)
  })

  it('formatInstant always names the zone, using familiar names where they exist', () => {
    expect(formatInstant(sessionStart, 'Asia/Kolkata')).toMatch(/7:30.*IST$/)
    expect(formatInstant(sessionStart, 'America/New_York')).toMatch(/9:00.*EST$/)
  })

  it('sameClock follows daylight saving', () => {
    // An IST class seen from New York on both sides of its DST change.
    const beforeDst = zonedTimeToUtc('2026-10-30', '19:30', 'Asia/Kolkata')
    expect(formatInstant(beforeDst, 'America/New_York')).toMatch(/10:00/)
    expect(sameClock('Asia/Kolkata', 'America/New_York', beforeDst)).toBe(false)
    expect(sameClock('Asia/Kolkata', 'Asia/Calcutta', sessionStart)).toBe(true)
  })
})

describe('zone names', () => {
  it('zoneAbbreviation names common zones and follows daylight saving', () => {
    expect(zoneAbbreviation('Asia/Kolkata', new Date('2026-11-02T12:00:00Z'))).toBe('IST')
    expect(zoneAbbreviation('America/New_York', new Date('2026-10-30T12:00:00Z'))).toBe('EDT')
    expect(zoneAbbreviation('America/New_York', new Date('2026-11-02T12:00:00Z'))).toBe('EST')
  })
})
