import { describe, expect, it } from 'vitest'

import { buildSearchText, escapeLike, normalizeQuery } from './search'

describe('buildSearchText', () => {
  it('includes names, keywords, outcomes, syllabus and projects', () => {
    const text = buildSearchText(
      {
        title: 'JavaScript Essentials',
        overview: 'Learn the language of the web.',
        searchKeywords: 'JS, frontend',
        outcomes: [{ item: 'Use the DOM' }],
        prerequisites: [{ item: 'Basic computer skills' }],
        modules: [{ title: 'Async', topics: [{ item: 'Promises' }, { item: 'fetch' }] }],
        projects: [{ title: 'Weather dashboard', description: 'Uses a public API.' }],
      },
      { subject: 'Programming foundations', category: 'Short-term courses' },
    )
    for (const expected of [
      'JavaScript Essentials',
      'Programming foundations',
      'Short-term courses',
      'JS, frontend',
      'Use the DOM',
      'Promises',
      'Weather dashboard',
    ]) {
      expect(text).toContain(expected)
    }
  })

  it('skips empty parts', () => {
    expect(buildSearchText({ title: 'T', overview: '  ' })).toBe('T')
  })
})

describe('escapeLike', () => {
  it('escapes LIKE wildcards', () => {
    expect(escapeLike('100%_off\\')).toBe('100\\%\\_off\\\\')
  })
})

describe('normalizeQuery', () => {
  it('trims, collapses spaces and caps length', () => {
    expect(normalizeQuery('  data   science ')).toBe('data science')
    expect(normalizeQuery(undefined)).toBe('')
    expect(normalizeQuery('a'.repeat(300))).toHaveLength(100)
  })
})
