import { describe, expect, it } from 'vitest'

import {
  isSelectable,
  type PlanBatch,
  type PlanStatus,
  planTypes,
  resolvePlan,
  selectionParams,
} from './plan'
import type { BatchType, Level } from './programmes'

/*
 * "Build your plan" (M22, D69): which level, batch type and batch a programme
 * page shows. These rules guard capacity — a full batch can never be picked —
 * and decide what a link from elsewhere (M23's finder) opens.
 */

const batch = (
  code: string,
  level: Level,
  type: BatchType,
  status: PlanStatus,
  startDate: string,
): PlanBatch => ({
  code,
  level,
  type,
  status,
  startDate,
  endDate: startDate,
  weekdays: ['mon'],
  startTime: '19:00',
  durationMinutes: 120,
  timezone: 'Asia/Kolkata',
  firstClassAt: `${startDate}T13:30:00.000Z`,
  starts: `S ${startDate}`,
  dates: '',
  days: '',
  time: '',
  seatsLeft: status === 'full' ? 0 : 10,
  feePaise: 100,
  fee: '',
  instalment: '',
  inclusions: [],
  href: '',
  enrolHref: `/e/${code}`,
})
const levels = (...list: Level[]) =>
  list.map((level) => ({ level, weeks: 12, phases: 3, fee: null, feeVaries: false }))
const none = { level: null, type: null, batch: null }

describe('Build your plan: what is shown (M22)', () => {
  it('opens on the first level and batch type with a batch that can be picked', () => {
    const open = batch('INT-WKE', 'intermediate', 'weekend', 'open', '2026-12-05')
    const plan = {
      levels: levels('beginner', 'intermediate'),
      batches: [
        batch('BEG-WKD', 'beginner', 'weekday', 'full', '2026-11-30'),
        batch('INT-WKD', 'intermediate', 'weekday', 'full', '2026-11-30'),
        open,
      ],
    }
    expect(resolvePlan(plan, none)).toEqual({ level: 'intermediate', type: 'weekend', batch: open })
  })

  it('prefers an open batch to an earlier upcoming one, else picks the soonest upcoming one', () => {
    const upcoming = batch('A', 'beginner', 'weekday', 'upcoming', '2026-11-30')
    const later = batch('B', 'beginner', 'weekday', 'upcoming', '2026-12-28')
    const open = batch('C', 'beginner', 'weekday', 'open', '2027-01-04')
    expect(
      resolvePlan({ levels: levels('beginner'), batches: [upcoming, later, open] }, none).batch,
    ).toBe(open)
    expect(
      resolvePlan({ levels: levels('beginner'), batches: [upcoming, later] }, none).batch,
    ).toBe(upcoming)
  })

  it('keeps a requested level and type even when everything there is full', () => {
    const plan = {
      levels: levels('beginner', 'advanced'),
      batches: [
        batch('BEG-WKD', 'beginner', 'weekday', 'open', '2026-11-30'),
        batch('ADV-WKE', 'advanced', 'weekend', 'full', '2026-12-05'),
        batch('ADV-FST', 'advanced', 'fast_track', 'open', '2026-12-14'),
      ],
    }
    expect(resolvePlan(plan, { ...none, level: 'advanced', type: 'weekend' })).toEqual({
      level: 'advanced',
      type: 'weekend',
      batch: null,
    })
    // A batch type the level doesn't list: the first one with a batch to pick.
    const fallback = resolvePlan(plan, { ...none, level: 'advanced', type: 'weekday' })
    expect(fallback.type).toBe('fast_track')
    expect(fallback.batch?.code).toBe('ADV-FST')
  })

  it('opens a requested batch at its own level and type unless the request says otherwise', () => {
    const wanted = batch('INT-WKE', 'intermediate', 'weekend', 'open', '2026-12-05')
    const plan = {
      levels: levels('beginner', 'intermediate'),
      batches: [
        batch('BEG-WKD', 'beginner', 'weekday', 'open', '2026-11-30'),
        batch('INT-WKD', 'intermediate', 'weekday', 'open', '2026-11-30'),
        wanted,
      ],
    }
    expect(resolvePlan(plan, { ...none, batch: 'int-wke' })).toEqual({
      level: 'intermediate',
      type: 'weekend',
      batch: wanted,
    })
    expect(resolvePlan(plan, { ...none, level: 'intermediate', batch: 'int-wke' }).batch).toBe(
      wanted,
    )
    // A different level or batch type in the same request: the batch is ignored.
    expect(resolvePlan(plan, { ...none, level: 'beginner', batch: 'int-wke' })).toMatchObject({
      level: 'beginner',
      type: 'weekday',
      batch: { code: 'BEG-WKD' },
    })
    expect(resolvePlan(plan, { ...none, type: 'weekday', batch: 'int-wke' })).toMatchObject({
      level: 'beginner',
      type: 'weekday',
      batch: { code: 'BEG-WKD' },
    })
  })

  it('never picks a full batch', () => {
    const full = batch('ADV-WKE', 'advanced', 'weekend', 'full', '2026-12-05')
    const later = batch('ADV-WKE2', 'advanced', 'weekend', 'open', '2027-01-02')
    const plan = { levels: levels('advanced'), batches: [full, later] }
    // Not by default…
    expect(resolvePlan(plan, none).batch).toBe(later)
    // …not when asked for by its code: the next batch of its kind is picked instead…
    expect(resolvePlan(plan, { ...none, batch: 'adv-wke' })).toEqual({
      level: 'advanced',
      type: 'weekend',
      batch: later,
    })
    // …and not when it is the only one of its kind.
    expect(resolvePlan({ levels: levels('advanced'), batches: [full] }, none)).toEqual({
      level: 'advanced',
      type: 'weekend',
      batch: null,
    })
    expect(
      resolvePlan({ levels: levels('advanced'), batches: [full] }, { ...none, batch: 'adv-wke' })
        .batch,
    ).toBeNull()
  })

  it('shows a level without batches, nothing without levels, and ignores batches of other levels', () => {
    const plan = {
      levels: levels('beginner', 'intermediate'),
      batches: [batch('INT-WKD', 'intermediate', 'weekday', 'open', '2026-11-30')],
    }
    expect(resolvePlan(plan, { ...none, level: 'beginner' })).toEqual({
      level: 'beginner',
      type: null,
      batch: null,
    })
    expect(resolvePlan({ levels: [], batches: [] }, none)).toEqual(none)
    // A batch at a level the programme doesn't offer can't be asked for.
    const stray = batch('ADV-WKD', 'advanced', 'weekday', 'open', '2026-11-30')
    expect(
      resolvePlan({ levels: levels('beginner'), batches: [stray] }, { ...none, batch: 'adv-wkd' }),
    ).toEqual({ level: 'beginner', type: null, batch: null })
  })

  it('lists batch types in their usual order, puts codes in lowercase and picks only open or upcoming batches', () => {
    const list = [
      batch('X-FST', 'beginner', 'fast_track', 'open', '2026-11-30'),
      batch('X-WKE', 'beginner', 'weekend', 'full', '2026-12-05'),
      batch('X-WKD', 'beginner', 'weekday', 'upcoming', '2026-12-14'),
      batch('Y-WKD', 'advanced', 'weekday', 'open', '2026-12-14'),
    ]
    expect(planTypes(list, 'beginner')).toEqual(['weekday', 'weekend', 'fast_track'])
    expect(planTypes(list, 'advanced')).toEqual(['weekday'])
    expect(planTypes(list, null)).toEqual([])
    expect(selectionParams({ level: 'beginner', type: 'fast_track', batch: list[0]! })).toEqual({
      level: 'beginner',
      type: 'fast_track',
      batch: 'x-fst',
    })
    expect(selectionParams(none)).toEqual(none)
    expect(
      ['open', 'upcoming', 'full'].map((status) => isSelectable({ status } as PlanBatch)),
    ).toEqual([true, true, false])
  })
})
