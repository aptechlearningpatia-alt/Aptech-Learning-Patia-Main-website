import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import { parseFilters } from '@/modules/catalog/filters'
import { findCourses, findCoursesBySlugs } from '@/modules/catalog/find'
import { searchCourseIds } from '@/modules/catalog/search'
import { courses as seedCourses } from '@/seed/catalog-data'
import { seedCatalog } from '@/seed/catalog'

import { clearCollections } from '../helpers/test-db'

/** M4 acceptance: search and filter combinations against the sample catalog. */
let payload: Payload

const find = async (params: Record<string, string>) => {
  const { courses } = await findCourses(payload, parseFilters(params))
  return courses.map((c) => c.slug)
}
const sorted = (list: (string | null | undefined)[]) => [...list].sort()

const published = seedCourses.filter((c) => !c.draft)
const draft = seedCourses.find((c) => c.draft)!

beforeAll(async () => {
  payload = await getPayload({ config })
  await clearCollections(payload, [
    'class-sessions',
    'batches',
    'learning-paths',
    'courses',
    'instructors',
    'categories',
    'subjects',
  ])
  await seedCatalog(payload)
}, 120_000)

describe('search', () => {
  it('stores searchable text on every course', async () => {
    const { docs } = await payload.find({
      collection: 'courses',
      draft: true,
      pagination: false,
      overrideAccess: true,
    })
    expect(docs).toHaveLength(seedCourses.length)
    for (const doc of docs) expect(doc.searchText, doc.slug!).toContain(doc.title)
  })

  it('"python" finds every published Python course, title matches first, never drafts', async () => {
    const results = await find({ q: 'python' })
    const titled = published.filter((c) => /python/i.test(c.title)).map((c) => c.slug)
    expect(sorted(results.slice(0, titled.length))).toEqual(sorted(titled))
    expect(results).toContain('data-engineering-with-pyspark') // "Working Python" prerequisite
    expect(results).not.toContain(draft.slug) // the draft also mentions Python
  })

  it('matches partial words', async () => {
    expect(await find({ q: 'pyth' })).toContain('python-programming-foundations')
  })

  it('matches word forms (stemming)', async () => {
    expect(await find({ q: 'learning' })).toContain('python-with-machine-learning')
  })

  it('matches staff-entered keywords', async () => {
    expect(await find({ q: 'JS' })).toEqual(
      expect.arrayContaining(['javascript-essentials', 'react-front-end-bootcamp']),
    )
    expect(await find({ q: 'AZ-900' })).toEqual(['azure-cloud-fundamentals'])
  })

  it('matches syllabus topics, and quoted phrases exactly', async () => {
    // Both words appear in the DSA course too ("sliding window", "Python functions").
    expect(await find({ q: 'window functions' })).toContain('sql-for-data-analysis')
    expect(await find({ q: '"window functions"' })).toEqual(['sql-for-data-analysis'])
  })

  it('returns nothing for unmatched or hostile input, safely', async () => {
    expect(await find({ q: 'underwater basket weaving' })).toEqual([])
    expect(await searchCourseIds(payload, "'; drop table courses; --")).toEqual([])
    expect(await searchCourseIds(payload, '%')).toEqual([])
    expect(await searchCourseIds(payload, '   ')).toEqual([])
    expect((await payload.count({ collection: 'courses', overrideAccess: true })).totalDocs).toBe(
      seedCourses.length,
    )
  })
})

describe('filters', () => {
  const slugsWhere = (predicate: (c: (typeof published)[number]) => boolean) =>
    sorted(published.filter(predicate).map((c) => c.slug))

  it('no filters lists every published course alphabetically', async () => {
    const results = await find({})
    expect(results).toHaveLength(published.length)
    const titles = published.map((c) => c.title).sort((a, b) => a.localeCompare(b, 'en'))
    expect(titles.indexOf('Snowflake Data Warehousing')).toBeLessThan(
      titles.indexOf('SQL for Data Analysis'),
    )
    expect(results).toEqual(titles.map((t) => published.find((c) => c.title === t)!.slug))
  })

  it('category', async () => {
    expect(sorted(await find({ category: 'intensive' }))).toEqual(
      slugsWhere((c) => c.category === 'intensive'),
    )
  })

  it('subject', async () => {
    expect(sorted(await find({ subject: 'data-engineering' }))).toEqual(
      slugsWhere((c) => c.subject === 'data-engineering'),
    )
  })

  it('level + category', async () => {
    expect(sorted(await find({ level: 'beginner', category: 'short_term' }))).toEqual(
      slugsWhere((c) => c.level === 'beginner' && c.category === 'short_term'),
    )
  })

  it('duration buckets', async () => {
    expect(sorted(await find({ duration: 'short' }))).toEqual(
      slugsWhere((c) => c.durationWeeks <= 6),
    )
    expect(sorted(await find({ duration: 'medium' }))).toEqual(
      slugsWhere((c) => c.durationWeeks >= 7 && c.durationWeeks <= 17),
    )
    expect(sorted(await find({ duration: 'long' }))).toEqual(
      slugsWhere((c) => c.durationWeeks >= 18),
    )
  })

  it('language: no Hindi courses yet', async () => {
    expect(await find({ language: 'hindi' })).toEqual([])
  })

  const bookable = (c: (typeof published)[number]) =>
    c.batches.filter((b) => b.status === 'open' || b.status === 'scheduled')

  it('fee uses bookable batches only', async () => {
    expect(sorted(await find({ fee: 'under10k' }))).toEqual(
      slugsWhere((c) => bookable(c).some((b) => b.feeRupees < 10_000)),
    )
    expect(sorted(await find({ fee: 'over30k' }))).toEqual(
      slugsWhere((c) => bookable(c).some((b) => b.feeRupees > 30_000)),
    )
  })

  it('schedule + fee must hold for the same batch', async () => {
    const isWeekendOnly = (days: string[]) => days.every((d) => d === 'sat' || d === 'sun')
    expect(sorted(await find({ schedule: 'weekend', fee: 'under10k' }))).toEqual(
      slugsWhere((c) => bookable(c).some((b) => isWeekendOnly(b.weekdays) && b.feeRupees < 10_000)),
    )
  })

  it('availability: open now excludes scheduled-only courses', async () => {
    expect(sorted(await find({ availability: 'open' }))).toEqual(
      slugsWhere((c) => c.batches.some((b) => b.status === 'open')),
    )
  })

  it('search and filters combine', async () => {
    expect(await find({ q: 'python', category: 'intensive' })).toEqual(
      expect.arrayContaining(['python-dsa-interview-prep', 'data-engineering-with-pyspark']),
    )
    expect(await find({ q: 'python', category: 'intensive' })).not.toContain(
      'python-with-machine-learning',
    )
  })
})

describe('compare lookup', () => {
  it('returns published courses in the order asked, skipping drafts and unknown slugs', async () => {
    const result = await findCoursesBySlugs(payload, [
      'sql-for-data-analysis',
      draft.slug,
      'nope',
      'java-programming',
    ])
    expect(result.map((c) => c.slug)).toEqual(['sql-for-data-analysis', 'java-programming'])
  })
})
