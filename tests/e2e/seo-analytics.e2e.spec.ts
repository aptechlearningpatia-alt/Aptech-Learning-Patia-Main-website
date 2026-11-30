import { expect, test } from '@playwright/test'

import { batchPath, enrolPath, programmeHref } from '../../src/modules/catalog/programmes'
import { programmes } from '../../src/seed/programmes-data'
import { countAnalyticsEvents, seedSampleCatalog, seedSampleContent } from './helpers/db'

/** The schema.org properties a programme's Course data may use, per type (D69): nothing else, no prices. */
const VOCABULARY: Record<string, string[]> = {
  Course: [
    '@context',
    '@type',
    'name',
    'alternateName',
    'description',
    'url',
    'provider',
    'inLanguage',
    'image',
    'educationalLevel',
    'teaches',
    'syllabusSections',
    'hasCourseInstance',
  ],
  CourseInstance: ['@type', 'name', 'url', 'courseMode', 'startDate', 'endDate', 'courseSchedule'],
  Schedule: [
    '@type',
    'repeatFrequency',
    'byDay',
    'startTime',
    'endTime',
    'duration',
    'scheduleTimezone',
    'startDate',
    'endDate',
  ],
  Syllabus: ['@type', 'name', 'description'],
  Organization: ['@type', 'name', 'url'],
}

/** Every node in JSON-LD that has an @type, depth first. */
function typedNodes(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.flatMap(typedNodes)
  if (!value || typeof value !== 'object') return []
  const node = value as Record<string, unknown>
  return [...('@type' in node ? [node] : []), ...Object.values(node).flatMap(typedNodes)]
}

test.describe('SEO, installability and analytics', () => {
  test.beforeAll(async () => {
    await seedSampleCatalog()
    await seedSampleContent()
  })

  test('the sitemap lists published pages and never drafts', async ({ request }) => {
    const xml = await (await request.get('/sitemap.xml')).text()
    expect(xml).toContain('/privacy</loc>')
    expect(xml).toContain('/about</loc>')
    expect(xml).toContain('/articles/switching-careers-into-data</loc>')
    // Programmes at their own address; drafts, older courses, batch pages and hidden pages never.
    for (const p of programmes)
      if (p.draft) expect(xml).not.toContain(`${programmeHref(p.slug)}</loc>`)
      else expect(xml).toContain(`${programmeHref(p.slug)}</loc>`)
    expect(xml).not.toContain('/courses/')
    expect(xml).not.toContain('/stories</loc>')
    expect(xml).not.toContain('/refund-policy</loc>')
  })

  test('robots.txt keeps the admin out and points to the sitemap', async ({ request }) => {
    const robots = await (await request.get('/robots.txt')).text()
    expect(robots).toContain('Disallow: /admin')
    expect(robots).toMatch(/Sitemap: .*\/sitemap\.xml/)
  })

  test('the social card image renders', async ({ request, page }) => {
    await page.goto('/')
    const image = await page.locator('meta[property="og:image"]').getAttribute('content')
    const response = await request.get(new URL(image!).pathname)
    expect(response.headers()['content-type']).toBe('image/png')
  })

  test('the site is installable: a manifest with app icons', async ({ request }) => {
    const manifest = await (await request.get('/manifest.webmanifest')).json()
    expect(manifest.display).toBe('standalone')
    for (const icon of manifest.icons) {
      const response = await request.get(icon.src)
      expect(response.headers()['content-type'], icon.src).toBe('image/png')
    }
  })

  test('programme pages have their own address, social card and Course structured data — without prices', async ({
    page,
    request,
  }) => {
    const ai = programmes.find((p) => p.slug === 'ai-and-machine-learning')!
    const path = programmeHref(ai.slug)
    // A plan picked in the address doesn't make a new page.
    await page.goto(`${path}?level=advanced&type=weekend`)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      new RegExp(`${path}$`),
    )
    await expect(page).toHaveTitle(`${ai.fullName} | Aptech Learning`)
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', ai.overview)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', ai.fullName)
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      'content',
      new RegExp(`${path}$`),
    )
    const image = await page.locator('meta[property="og:image"]').getAttribute('content')
    expect(image).toMatch(/\/programmes\/ai-and-machine-learning\/opengraph-image/)
    const card = await request.get(new URL(image!).pathname)
    expect(card.headers()['content-type']).toBe('image/png')

    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents()
    expect(blocks).toHaveLength(1)
    expect(blocks[0]).not.toMatch(/"(?:offers|price|lowPrice|highPrice|priceCurrency)"/)
    const ld = JSON.parse(blocks[0]!)
    expect(ld).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Course',
      name: ai.fullName,
      alternateName: ai.title,
      description: ai.overview,
      url: expect.stringMatching(/^https?:\/\/[^/]+\/programmes\/ai-and-machine-learning$/),
      provider: { '@type': 'Organization', name: 'Aptech Learning' },
      inLanguage: 'en',
      educationalLevel: ['Internship', 'Intermediate', 'Advanced'],
    })
    expect(ld.syllabusSections.map((s: { name: string }) => s.name)).toEqual(
      ai.phases.map((p) => p.title),
    )
    expect(ld.teaches).toEqual(expect.arrayContaining(ai.phases[0]!.skills))

    // One instance per batch a visitor can pick, each with its dates and weekly schedule.
    expect(ld.hasCourseInstance).toHaveLength(9)
    for (const instance of ld.hasCourseInstance) {
      expect(instance.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(instance.endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(instance.endDate >= instance.startDate, instance.url).toBe(true)
    }
    const weekday = ld.hasCourseInstance.find((i: { url: string }) =>
      i.url.endsWith(batchPath(ai.slug, 'AIML-BEG-WKD')),
    )
    expect(weekday.courseSchedule).toMatchObject({
      '@type': 'Schedule',
      repeatFrequency: 'P1W',
      byDay: [
        'https://schema.org/Monday',
        'https://schema.org/Wednesday',
        'https://schema.org/Friday',
      ],
      startTime: '19:00',
      endTime: '21:00',
      duration: 'PT2H',
      scheduleTimezone: 'Asia/Kolkata',
    })

    // Only schema.org vocabulary: each node's properties belong to its type (or Thing, CreativeWork, Event).
    for (const node of typedNodes(ld)) {
      const type = node['@type'] as string
      expect(Object.keys(VOCABULARY), `@type ${type}`).toContain(type)
      for (const key of Object.keys(node)) expect(VOCABULARY[type], `${type}.${key}`).toContain(key)
    }
  })

  test('old course and batch addresses move permanently to the programme; older courses leave the site', async ({
    request,
  }) => {
    const get = (path: string) => request.get(path, { maxRedirects: 0 })
    const moved = await get('/courses/ai-and-machine-learning')
    expect(moved.status()).toBe(308)
    expect(moved.headers().location).toMatch(/\/programmes\/ai-and-machine-learning$/)
    // A batch page carried a fee: it now leads to the course page (D135).
    const batch = await get(batchPath('ai-and-machine-learning', 'AIML-BEG-WKD'))
    expect(batch.status()).toBe(308)
    expect(batch.headers().location).toMatch(/\/programmes\/ai-and-machine-learning$/)
    // No online enrolment: the enrol address leads back to the course.
    const enrol = await get(enrolPath('ai-and-machine-learning', 'AIML-BEG-WKD'))
    expect([307, 308]).toContain(enrol.status())
    // An older course is only for its own learners.
    expect((await get('/courses/sql-for-data-analysis')).status()).toBe(307)
    expect((await get('/programmes')).status()).toBe(200)
    // Cannot: an older course or an unknown slug is no programme.
    expect((await get('/programmes/sql-for-data-analysis')).status()).toBe(404)
    expect((await get('/programmes/no-such-programme')).status()).toBe(404)
  })

  test('viewing a programme records an anonymous course_view event', async ({ page }) => {
    const path = programmeHref('cloud-and-devops')
    const before = await countAnalyticsEvents('course_view', path)
    await page.goto(path)
    await expect
      .poll(() => countAnalyticsEvents('course_view', path), { timeout: 15_000 })
      .toBe(before + 1)
  })

  test('the analytics endpoint refuses other sites and unknown events', async ({ request }) => {
    const foreign = await request.post('/analytics/event', {
      headers: { Origin: 'https://evil.example.com' },
      data: { name: 'course_view', path: '/' },
    })
    expect(foreign.status()).toBe(403)
    const unknown = await request.post('/analytics/event', {
      data: { name: 'payment_succeeded', path: '/' },
    })
    expect(unknown.status()).toBe(400)
  })
})
