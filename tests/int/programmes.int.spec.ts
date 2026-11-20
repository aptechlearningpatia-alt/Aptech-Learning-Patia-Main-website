import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import { levelWeeks } from '@/modules/catalog/programmes'
import { seedProgrammes } from '@/seed/programmes'

import { clearCollections } from '../helpers/test-db'

let payload: Payload

const count = async (
  collection: 'courses' | 'batches' | 'instructors' | 'stories' | 'articles' | 'media',
) => (await payload.count({ collection, overrideAccess: true })).totalDocs

describe('sample programmes (M20)', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    await clearCollections(payload, [
      'class-sessions',
      'batches',
      'stories',
      'articles',
      'courses',
      'instructors',
      'subjects',
      'categories',
      'media',
    ])
  })

  it('seeds four programmes with every level and batch type, and runs twice without duplicates', async () => {
    const first = await seedProgrammes(payload)
    expect(first.courses).toEqual({ created: 4, skipped: 0 })
    expect(first.batches).toEqual({ created: 36, skipped: 0 })

    const totals = {
      courses: await count('courses'),
      batches: await count('batches'),
      instructors: await count('instructors'),
      stories: await count('stories'),
      articles: await count('articles'),
      media: await count('media'),
    }

    const second = await seedProgrammes(payload)
    for (const counts of Object.values(second)) expect(counts.created).toBe(0)
    expect({
      courses: await count('courses'),
      batches: await count('batches'),
      instructors: await count('instructors'),
      stories: await count('stories'),
      articles: await count('articles'),
      media: await count('media'),
    }).toEqual(totals)
  })

  it('gives each batch a level, a batch type, its level’s fee and dates that fit the level', async () => {
    const programme = (
      await payload.find({
        collection: 'courses',
        where: { slug: { equals: 'ai-and-machine-learning' } },
        overrideAccess: true,
      })
    ).docs[0]!
    expect(programme.tone).toBe('violet')
    expect(programme.phases).toHaveLength(5)

    const batches = (
      await payload.find({
        collection: 'batches',
        where: { course: { equals: programme.id } },
        limit: 20,
        overrideAccess: true,
      })
    ).docs
    expect(batches).toHaveLength(9)
    const beginnerWeekday = batches.find(
      (b) => b.level === 'beginner' && b.batchType === 'weekday',
    )!
    expect(beginnerWeekday.feePaise).toBe(3_499_900)
    expect(beginnerWeekday.weekdays).toEqual(['mon', 'wed', 'fri'])
    const weeks = levelWeeks(programme.phases, 'beginner')
    const days =
      (Date.parse(beginnerWeekday.endDate) - Date.parse(beginnerWeekday.startDate)) / 86_400_000 + 1
    expect(days).toBe(weeks * 7)
    expect(new Set(batches.map((b) => `${b.level}/${b.batchType}`)).size).toBe(9)
  })

  it('publishes sample stories only with consent and marks them as samples', async () => {
    const stories = (await payload.find({ collection: 'stories', overrideAccess: true })).docs
    expect(stories.length).toBeGreaterThan(0)
    for (const story of stories) {
      expect(story.isSample).toBe(true)
      expect(story.consent?.story).toBe(true)
    }
  })
})
