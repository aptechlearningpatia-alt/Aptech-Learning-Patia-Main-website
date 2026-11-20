import { describe, expect, it } from 'vitest'

import { SLUG_PATTERN, slugify } from './slug'

describe('slugify', () => {
  it('produces lowercase dash-separated slugs', () => {
    expect(slugify('Python with Machine Learning')).toBe('python-with-machine-learning')
    expect(slugify('  Full-Stack   Web Dev  ')).toBe('full-stack-web-dev')
  })

  it('spells out & and + and drops other punctuation', () => {
    expect(slugify('Data Science & AI')).toBe('data-science-and-ai')
    expect(slugify('C++ (Advanced)!')).toBe('c-plus-plus-advanced')
  })

  it('strips accents', () => {
    expect(slugify('Café Résumé')).toBe('cafe-resume')
  })

  it('always matches SLUG_PATTERN and stays short', () => {
    const slug = slugify('A'.repeat(50) + ' ' + 'B'.repeat(50))
    expect(slug.length).toBeLessThanOrEqual(80)
    expect(slug).toMatch(SLUG_PATTERN)
  })
})
