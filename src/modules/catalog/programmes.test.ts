import { describe, expect, it } from 'vitest'

import { createFormat } from '@/i18n/format'
import { programmes } from '@/seed/programmes-data'

import {
  batchPath,
  courseBatchesHref,
  courseHref,
  enrolPath,
  fromBasicsLevel,
  instalmentPreview,
  isCoursePhase,
  isProgramme,
  levelRoute,
  levelWeeks,
  offeredLevels,
  parsePlanParams,
  planHref,
  programmeHref,
} from './programmes'

const phases = programmes[0]!.phases

describe('programme levels', () => {
  it('adds up the weeks of the phases at each level', () => {
    // Internship: one month. Intermediate: three months. Advanced: six months.
    expect(levelWeeks(phases, 'beginner')).toBe(4)
    expect(levelWeeks(phases, 'intermediate')).toBe(12)
    expect(levelWeeks(phases, 'advanced')).toBe(24)
  })

  it('starts each level at the right phase, in teaching order', () => {
    expect(levelRoute(phases, 'advanced').map((p) => p.kind)).toEqual([
      'foundation',
      'core',
      'core',
      'specialisation',
      'specialisation',
      'capstone',
    ])
    // Intermediate is the first three months of the same syllabus.
    expect(levelRoute(phases, 'intermediate').map((p) => p.title)).toEqual(
      levelRoute(phases, 'advanced')
        .slice(0, 3)
        .map((p) => p.title),
    )
    expect(levelRoute(phases, 'beginner').map((p) => p.title)).toEqual([
      'Internship week 1: Scope & prototype',
      'Internship week 2: Build agent & API',
      'Internship week 3: Ship',
      'Internship week 4: Present',
    ])
    // The internship's weeks are not phases of the course itself.
    expect(phases.filter((p) => isCoursePhase(offeredLevels([p])))).toHaveLength(6)
    expect(fromBasicsLevel(offeredLevels(phases))).toBe('advanced')
    expect(fromBasicsLevel(['beginner', 'intermediate'])).toBe('intermediate')
    expect(fromBasicsLevel(['beginner'])).toBeNull()
  })

  it('offers only the levels that have phases', () => {
    expect(offeredLevels(phases)).toEqual(['beginner', 'intermediate', 'advanced'])
    const oneLevel = phases.map((p) => ({ ...p, weeks: { beginner: p.weeks.beginner } }))
    expect(offeredLevels(oneLevel)).toEqual(['beginner'])
    expect(levelWeeks(oneLevel, 'advanced')).toBe(0)
    expect(offeredLevels(null)).toEqual([])
  })

  it('treats a course without phases as an older single-level course', () => {
    expect(isProgramme({ phases })).toBe(true)
    expect(isProgramme({ phases: [] })).toBe(false)
    expect(isProgramme({})).toBe(false)
  })
})

describe('fees and instalments', () => {
  const money = createFormat('en').money

  it('shows a third of the fee rounded up to a whole rupee', () => {
    expect(money(instalmentPreview(3_499_900))).toBe('₹11,667')
    expect(money(instalmentPreview(4_999_900))).toBe('₹16,667')
    expect(money(instalmentPreview(6_499_900))).toBe('₹21,667')
    expect(money(3_499_900)).toBe('₹34,999')
  })

  it('never shows less than the fee over all instalments', () => {
    for (const fee of [100, 3_499_900, 1_000_000, 999_999]) {
      expect(instalmentPreview(fee) * 3).toBeGreaterThanOrEqual(fee)
      expect(instalmentPreview(fee) % 100).toBe(0)
    }
  })

  it('shows nothing for a free or invalid fee', () => {
    expect(instalmentPreview(0)).toBe(0)
    expect(instalmentPreview(-500)).toBe(0)
    expect(instalmentPreview(Number.NaN)).toBe(0)
  })
})

describe('programme addresses (M22)', () => {
  const slug = 'ai-and-machine-learning'

  it('puts programmes at /programmes/<slug>', () => {
    expect(programmeHref('cloud-and-devops')).toBe('/programmes/cloud-and-devops')
  })

  it('links to a plan with level, batch type and batch, in that order', () => {
    expect(planHref(slug, { level: 'beginner', type: 'fast_track' })).toBe(
      `/programmes/${slug}?level=beginner&type=fast_track#plan`,
    )
    expect(planHref(slug, { batch: 'AIML-BEG-FST', type: 'fast_track', level: 'beginner' })).toBe(
      `/programmes/${slug}?level=beginner&type=fast_track&batch=aiml-beg-fst#plan`,
    )
    expect(planHref(slug)).toBe(`/programmes/${slug}#plan`)
    expect(planHref(slug, { level: 'advanced' }, null)).toBe(`/programmes/${slug}?level=advanced`)
    expect(planHref(slug, { level: 'advanced' }, 'levels')).toBe(
      `/programmes/${slug}?level=advanced#levels`,
    )
    expect(planHref(slug, { level: null, type: null, batch: null }, null)).toBe(
      `/programmes/${slug}`,
    )
  })

  it('reads a plan from the address, ignoring anything it doesn’t know', () => {
    expect(parsePlanParams({ level: 'advanced', type: 'weekend', batch: 'AIML-ADV-WKE' })).toEqual({
      level: 'advanced',
      type: 'weekend',
      batch: 'aiml-adv-wke',
    })
    expect(parsePlanParams({ level: ['intermediate', 'advanced'], type: ['weekday'] })).toEqual({
      level: 'intermediate',
      type: 'weekday',
      batch: null,
    })
    expect(parsePlanParams({ level: 'expert', type: 'nights', batch: 'x y' })).toEqual({
      level: null,
      type: null,
      batch: null,
    })
    for (const batch of ['<b>', 'a'.repeat(41), '', '   '])
      expect(parsePlanParams({ batch }).batch, batch).toBeNull()
    expect(parsePlanParams({})).toEqual({ level: null, type: null, batch: null })

    const plan = { level: 'beginner', type: 'fast_track', batch: 'aiml-beg-fst' } as const
    const url = new URL(planHref(slug, plan), 'http://x')
    expect(parsePlanParams(Object.fromEntries(url.searchParams))).toEqual(plan)
  })

  it('links programmes to their page and older courses to /courses/<slug>', () => {
    const programme = { slug: 'cloud-and-devops', phases: [{}] }
    const older = { slug: 'sql-for-data-analysis', phases: [] }
    expect(courseHref(programme)).toBe('/programmes/cloud-and-devops')
    expect(courseBatchesHref(programme)).toBe('/programmes/cloud-and-devops#plan')
    expect(courseHref(older)).toBe('/courses/sql-for-data-analysis')
    expect(courseBatchesHref(older)).toBe('/courses/sql-for-data-analysis#batches')
    expect(courseHref({ slug: 'no-phases' })).toBe('/courses/no-phases')
  })

  it('keeps batch pages under /courses/<slug> and checkout under /enrol/<slug>', () => {
    expect(batchPath('x', 'AB-1')).toBe('/courses/x/batches/ab-1')
    expect(enrolPath('x', 'AB-1')).toBe('/enrol/x?batch=ab-1')
  })
})
