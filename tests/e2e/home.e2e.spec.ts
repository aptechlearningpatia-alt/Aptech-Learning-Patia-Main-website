import { expect, test } from '@playwright/test'

import { instalmentPreview, programmeHref } from '../../src/modules/catalog/programmes'
import { LEVEL_FEES, programmes } from '../../src/seed/programmes-data'
import { expectAccessible } from './helpers/axe'
import {
  courseId,
  seedSampleCatalog,
  setPageContent,
  updateCourse,
  updateSiteSettings,
} from './helpers/db'
import { everyText } from './helpers/text'

/**
 * The home page (M37, D134; content from the admin since M42, D141): the
 * courses staff chose, the career services, how it works and FAQs, all from
 * the admin, with no prices.
 */
type Programme = (typeof programmes)[number]
// The sample Full Stack programme is a draft (D111): three are published.
const [ai, data, cloud] = programmes.filter((p) => !p.draft) as [Programme, Programme, Programme]

test.describe('home page', () => {
  test.beforeAll(async () => {
    await seedSampleCatalog()
    await setPageContent({})
    await updateSiteSettings({ homeProgrammes: [] })
  })

  test.afterAll(async () => {
    await setPageContent({})
    await updateSiteSettings({ homeProgrammes: [] })
  })

  test('shows the first four published courses, or the ones staff chose, in their order', async ({
    page,
  }) => {
    const cards = page.getByRole('main').getByRole('list').first().getByRole('listitem')
    await page.goto('/')
    await expect(cards).toHaveCount(4)
    await expect(cards.first().getByRole('link').first()).toHaveAttribute(
      'href',
      programmeHref(ai.slug),
    )
    await expect(page.getByRole('link', { name: /^See all/ })).toHaveCount(0)

    await updateSiteSettings({
      homeProgrammes: [await courseId(cloud.slug), await courseId(data.slug)],
    })
    await page.goto('/')
    await expect(cards).toHaveCount(2)
    await expect(page.getByRole('link', { name: 'See all 4 courses' })).toBeVisible()
    await expect(cards.nth(0).getByRole('link').first()).toHaveAttribute(
      'href',
      programmeHref(cloud.slug),
    )
    await expect(cards.nth(1).getByRole('link').first()).toHaveAttribute(
      'href',
      programmeHref(data.slug),
    )
    await updateSiteSettings({ homeProgrammes: [] })
  })

  test('a renamed or unpublished course changes everywhere without a deploy', async ({ page }) => {
    await updateCourse(ai.slug, { title: 'Applied AI Engineering' })
    await page.goto('/')
    await expect(page.getByRole('main').getByText('Applied AI Engineering').first()).toBeVisible()
    await expect(
      page.getByRole('contentinfo').getByRole('link', { name: 'Applied AI Engineering' }),
    ).toBeVisible()

    await updateCourse(cloud.slug, { _status: 'draft' })
    await page.goto('/')
    await expect(page.getByRole('link', { name: cloud.title })).toHaveCount(0)
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Explore the course' }),
    ).toHaveCount(3)
    await updateCourse(ai.slug, { title: ai.title })
    await updateCourse(cloud.slug, { _status: 'published' })
  })

  test('the words come from Page content, with built-in text while a field is empty', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Get job-ready in')
    await expect(page.getByRole('heading', { level: 2, name: 'Career services' })).toBeVisible()

    await setPageContent({
      home: {
        hero: { badge: 'Admissions open', title: 'Start your *tech career* with', lede: null },
        services: {
          show: true,
          title: 'How we help',
          lede: '{count} ways to get ready.',
          cards: [
            {
              title: 'Portfolio review',
              body: 'We look at your projects with you.',
              action: 'advisor',
              icon: 'star',
            },
          ],
        },
        how: { show: false, steps: [] },
        faq: {
          show: true,
          title: 'Questions',
          items: [{ question: 'How long are the levels?', answer: 'In weeks: {levels}.' }],
        },
      },
    })
    await page.goto('/')
    await expect(page.getByText('Admissions open')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Start your tech career with',
    )
    const services = page.getByRole('region', { name: 'How we help' })
    await expect(services.getByText('1 ways to get ready.')).toBeVisible()
    await expect(services.getByRole('article')).toHaveCount(1)
    await expect(
      services.getByRole('article', { name: 'Portfolio review' }).getByRole('link', {
        name: 'Talk to Advisor',
      }),
    ).toBeVisible()
    // Switched off: left out.
    await expect(page.getByRole('heading', { level: 2, name: 'How it works' })).toHaveCount(0)
    const faq = page.getByRole('region', { name: 'Questions' })
    await faq.getByText('How long are the levels?').click()
    await expect(faq).toContainText(/In weeks: Internship \d+ weeks/)
    await setPageContent({})
  })

  test('career services book a slot in a dialog or open Talk to Advisor', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    const services = page.getByRole('region', { name: 'Career services' })
    await services
      .getByRole('article', { name: 'Resume building' })
      .getByRole('button', { name: 'Book a slot' })
      .click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await services
      .getByRole('article', { name: 'Career counselling' })
      .getByRole('link', { name: 'Talk to Advisor' })
      .click()
    await expect(page.getByRole('dialog', { name: 'Talk to Advisor' })).toBeVisible()
  })

  test('no price anywhere on the home page', async ({ page, context, baseURL }) => {
    const amounts = Object.values(LEVEL_FEES).flatMap((rupees) =>
      [rupees, instalmentPreview(rupees * 100) / 100].flatMap((n) => [
        String(n),
        new Intl.NumberFormat('en-IN').format(n),
      ]),
    )
    for (const theme of ['light', 'dark'] as const) {
      await context.addCookies([{ name: 'theme', value: theme, url: baseURL! }])
      for (const width of [1280, 360]) {
        await page.setViewportSize({ width, height: 900 })
        await page.goto('/')
        const where = `${theme} theme, ${width}px`
        const all = await everyText(page)
        expect(all, where).not.toContain('₹')
        expect(all, where).not.toMatch(/\b(?:Rs\.?|INR)\s?\d/i)
        expect(all, where).not.toMatch(/\d{1,3}(?:,\d{2})*,\d{3}\b/)
        for (const amount of amounts) expect(all, where).not.toContain(amount)
        for (const ld of await page.locator('script[type="application/ld+json"]').allTextContents())
          expect(ld, where).not.toMatch(/"(?:offers|price|lowPrice|highPrice|priceCurrency)"/)
        expect(await page.content(), where).not.toMatch(/feePaise|feeRupees/)
      }
    }
  })

  test('stays accessible with every question open, in both themes', async ({
    page,
    context,
    baseURL,
  }) => {
    for (const theme of ['light', 'dark'] as const) {
      await context.addCookies([{ name: 'theme', value: theme, url: baseURL! }])
      await page.goto('/')
      for (const summary of await page.locator('#faq summary').all()) await summary.click()
      await expect(page.locator('#faq details[open]')).toHaveCount(6)
      await expectAccessible(page)
    }
  })

  test.describe('on a 360px phone', () => {
    // The course cards float; reduced motion keeps them still enough to tap.
    test.use({ viewport: { width: 360, height: 740 }, contextOptions: { reducedMotion: 'reduce' } })

    test('every home course is one tap from its page, and nothing scrolls sideways', async ({
      page,
    }) => {
      for (const p of [ai, data, cloud]) {
        await page.goto('/')
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          360,
        )
        await page
          .getByRole('main')
          .getByRole('link', { name: 'Explore the course' })
          .and(page.locator(`[href="${programmeHref(p.slug)}"]`))
          // Scrolling it into view under the sticky header never reads as "stable" to Playwright.
          .click({ force: true })
        await expect(page).toHaveURL(new RegExp(`${programmeHref(p.slug)}$`))
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(p.title)
      }
    })
  })
})

test.describe('home page before any programme is published', () => {
  test('still works, with "Not sure yet" in Talk to Advisor', async ({ page }) => {
    const { clearCollections } = await import('../helpers/test-db')
    const { getPayload } = await import('payload')
    const { default: config } = await import('../../src/payload.config')
    await clearCollections(await getPayload({ config }), [
      'class-sessions',
      'batches',
      'stories',
      'articles',
      'courses',
    ])
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Explore the course' })).toHaveCount(0)
    await page.getByRole('link', { name: 'Talk to Advisor' }).first().click()
    await expect(
      page.getByRole('dialog', { name: 'Talk to Advisor' }).getByLabel('Course').locator('option'),
    ).toHaveText(['Not sure yet'])
    await seedSampleCatalog()
  })
})
