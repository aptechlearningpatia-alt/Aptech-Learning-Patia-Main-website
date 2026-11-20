import { describe, expect, it } from 'vitest'

import {
  activeFilterCount,
  filtersToHref,
  matchesBatchFilters,
  matchesDuration,
  parseCompare,
  parseFilters,
  toggleCompare,
} from './filters'
import type { BatchView } from './views'

describe('parseFilters', () => {
  it('keeps valid values', () => {
    expect(
      parseFilters({
        q: '  python  ml ',
        category: 'intensive',
        level: 'beginner',
        fee: 'under10k',
      }),
    ).toEqual({
      q: 'python ml',
      category: 'intensive',
      subject: undefined,
      level: 'beginner',
      duration: undefined,
      fee: 'under10k',
      language: undefined,
      schedule: undefined,
      availability: undefined,
    })
  })

  it('drops unknown values instead of failing', () => {
    const filters = parseFilters({
      category: 'free',
      level: "'; drop table",
      subject: 'Not A Slug!',
    })
    expect(filters.category).toBeUndefined()
    expect(filters.level).toBeUndefined()
    expect(filters.subject).toBeUndefined()
  })

  it('uses the first value when a key is repeated', () => {
    expect(parseFilters({ schedule: ['weekend', 'evening'] }).schedule).toBe('weekend')
  })

  it('treats a blank search as no search and caps long ones', () => {
    expect(parseFilters({ q: '   ' }).q).toBeUndefined()
    expect(parseFilters({ q: 'x'.repeat(500) }).q).toHaveLength(100)
  })
})

describe('filtersToHref', () => {
  it('round-trips through parseFilters', () => {
    const filters = parseFilters({ q: 'sql', schedule: 'weekend', fee: '10k-30k' })
    const href = filtersToHref(filters)
    expect(href).toBe('/courses?q=sql&fee=10k-30k&schedule=weekend')
    const params = Object.fromEntries(new URL(href, 'http://x').searchParams)
    expect(parseFilters(params)).toEqual(filters)
  })

  it('returns the bare path with no filters', () => {
    expect(filtersToHref(parseFilters({}))).toBe('/courses')
  })

  it('appends extra params such as the compare list', () => {
    expect(filtersToHref(parseFilters({ level: 'beginner' }), { compare: 'a,b' })).toBe(
      '/courses?level=beginner&compare=a%2Cb',
    )
  })
})

describe('activeFilterCount', () => {
  it('counts filters but not the search text', () => {
    expect(activeFilterCount(parseFilters({ q: 'x', level: 'beginner', fee: 'over30k' }))).toBe(2)
  })
})

describe('matchesDuration', () => {
  it('buckets by weeks with inclusive edges', () => {
    expect(matchesDuration(6, 'short')).toBe(true)
    expect(matchesDuration(7, 'short')).toBe(false)
    expect(matchesDuration(7, 'medium')).toBe(true)
    expect(matchesDuration(17, 'medium')).toBe(true)
    expect(matchesDuration(18, 'long')).toBe(true)
    expect(matchesDuration(40, undefined)).toBe(true)
  })
})

describe('matchesBatchFilters', () => {
  const now = new Date('2026-10-20T00:00:00Z')
  const batch = (overrides: Partial<BatchView>): BatchView => ({
    id: 1,
    code: 'X',
    status: 'open',
    weekdays: ['sat', 'sun'],
    days: 'Sat and Sun',
    time: '10 am IST',
    duration: '2 hrs',
    durationMinutes: 120,
    timezone: 'Asia/Kolkata',
    dates: '',
    startDate: '2026-11-01',
    endDate: '2026-12-01',
    firstClassAt: '2026-11-01T04:30:00.000Z',
    tags: ['weekend', 'morning'],
    capacity: 30,
    seatsLeft: 30,
    feePaise: 899900,
    fee: '₹8,999',
    inclusions: [],
    canEnroll: true,
    offersWaitlist: false,
    ...overrides,
  })

  it('passes everything when no batch filter is set', () => {
    expect(matchesBatchFilters([], {}, now)).toBe(true)
  })

  it('needs a single batch that satisfies every filter together', () => {
    const batches = [
      batch({ tags: ['weekend', 'morning'], feePaise: 4_999_900 }), // weekend but expensive
      batch({ tags: ['weekday', 'evening'], feePaise: 899_900 }), // cheap but weekday
    ]
    expect(matchesBatchFilters(batches, { schedule: 'weekend' }, now)).toBe(true)
    expect(matchesBatchFilters(batches, { fee: 'under10k' }, now)).toBe(true)
    expect(matchesBatchFilters(batches, { schedule: 'weekend', fee: 'under10k' }, now)).toBe(false)
  })

  it('treats fee bucket edges exactly', () => {
    expect(matchesBatchFilters([batch({ feePaise: 999_999 })], { fee: 'under10k' }, now)).toBe(true)
    expect(matchesBatchFilters([batch({ feePaise: 1_000_000 })], { fee: 'under10k' }, now)).toBe(
      false,
    )
    expect(matchesBatchFilters([batch({ feePaise: 1_000_000 })], { fee: '10k-30k' }, now)).toBe(
      true,
    )
    expect(matchesBatchFilters([batch({ feePaise: 3_000_001 })], { fee: 'over30k' }, now)).toBe(
      true,
    )
  })

  it('ignores closed, full and cancelled batches', () => {
    for (const status of ['closed', 'full', 'cancelled'] as const) {
      expect(matchesBatchFilters([batch({ status })], { schedule: 'weekend' }, now)).toBe(false)
    }
  })

  it('availability "open" excludes upcoming batches', () => {
    expect(
      matchesBatchFilters([batch({ status: 'upcoming' })], { availability: 'open' }, now),
    ).toBe(false)
  })

  it('availability "soon" means the first class is within 30 days', () => {
    const soon = batch({ firstClassAt: '2026-11-15T04:30:00.000Z' })
    const later = batch({ firstClassAt: '2026-12-01T04:30:00.000Z' })
    const past = batch({ firstClassAt: '2026-10-01T04:30:00.000Z' })
    expect(matchesBatchFilters([soon], { availability: 'soon' }, now)).toBe(true)
    expect(matchesBatchFilters([later], { availability: 'soon' }, now)).toBe(false)
    expect(matchesBatchFilters([past], { availability: 'soon' }, now)).toBe(false)
  })
})

describe('parseCompare / toggleCompare', () => {
  it('keeps valid unique slugs, at most three', () => {
    expect(parseCompare('a,b,a,NOT OK,c,d')).toEqual(['a', 'b', 'c'])
    expect(parseCompare(undefined)).toEqual([])
    expect(parseCompare(['a', 'b'])).toEqual(['a', 'b'])
  })

  it('adds and removes', () => {
    expect(toggleCompare(['a'], 'b')).toEqual(['a', 'b'])
    expect(toggleCompare(['a', 'b'], 'a')).toEqual(['b'])
  })

  it('never grows past three', () => {
    expect(toggleCompare(['a', 'b', 'c'], 'd')).toEqual(['a', 'b', 'c'])
  })
})
