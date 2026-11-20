import { describe, expect, it } from 'vitest'

import { zonedTimeToUtc } from '@/lib/time'

import { createFormat } from './format'

const f = createFormat('en')

describe('createFormat (en)', () => {
  it('days: week order, Indian English list style, named patterns', () => {
    expect(f.days(['fri', 'mon', 'wed'])).toBe('Mon, Wed and Fri')
    expect(f.days(['sun', 'sat'])).toBe('Sat and Sun')
    expect(f.days(['tue'])).toBe('Tue')
    expect(f.days(['mon', 'tue', 'wed', 'thu', 'fri'])).toBe('Mon to Fri')
    expect(f.days(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])).toBe('Every day')
  })

  it('timeOfDay: 12-hour clock, drops :00', () => {
    expect(f.timeOfDay('19:30')).toBe('7:30 pm')
    expect(f.timeOfDay('10:00')).toBe('10 am')
    expect(f.timeOfDay('00:15')).toBe('12:15 am')
    expect(f.timeOfDay('12:00')).toBe('12 pm')
  })

  it('zonedTime names the zone for that date (daylight saving aware)', () => {
    expect(f.zonedTime('19:30', 'Asia/Kolkata', '2026-11-02')).toBe('7:30 pm IST')
    expect(f.zonedTime('19:00', 'America/New_York', '2026-10-30')).toBe('7 pm EDT')
    expect(f.zonedTime('19:00', 'America/New_York', '2026-11-02')).toBe('7 pm EST')
  })

  it('date never shifts the calendar day', () => {
    expect(f.date('2026-11-02')).toBe('2 Nov 2026')
    expect(f.date('2026-11-02', 'weekdayDayMonth')).toBe('Mon, 2 Nov')
  })

  it('dateRange collapses the year when both dates share it', () => {
    expect(f.dateRange('2026-11-02', '2026-12-13')).toBe('2 Nov – 13 Dec 2026')
    expect(f.dateRange('2026-11-02', '2027-01-10')).toBe('2 Nov 2026 – 10 Jan 2027')
  })

  it('duration reads naturally', () => {
    expect(f.duration(90)).toBe('1 hr 30 min')
    expect(f.duration(120)).toBe('2 hrs')
    expect(f.duration(60)).toBe('1 hr')
    expect(f.duration(45)).toBe('45 min')
  })

  it('money uses Indian digit grouping and hides .00', () => {
    expect(f.money(1299900)).toBe('₹12,999')
    expect(f.money(15000000)).toBe('₹1,50,000')
    expect(f.money(1299950)).toBe('₹12,999.50')
    expect(f.money(0)).toBe('₹0')
    expect(() => f.money(10.5)).toThrow()
  })

  it('instant shows a moment in a given zone', () => {
    const at = zonedTimeToUtc('2026-11-02', '19:30', 'Asia/Kolkata')
    expect(f.instant(at, 'America/New_York')).toMatch(/9:00 am EST$/)
  })
})
