import { expect, test } from '@playwright/test'

import { programmeHref } from '../../src/modules/catalog/programmes'
import { programmes } from '../../src/seed/programmes-data'
import { courseId, seedSampleCatalog, updateSiteSettings } from './helpers/db'

/** The public site's frame and addresses (M37, D141, D145): programmes only, from live data. */
const published = programmes.filter((p) => !p.draft)
const draft = programmes.find((p) => p.draft)!

test.describe('public site', () => {
  test.beforeAll(async () => {
    await seedSampleCatalog()
  })

  test.afterAll(async () => {
    await updateSiteSettings({ redirects: [] })
  })

  test.describe('on a 360px phone', () => {
    test.use({ viewport: { width: 360, height: 740 } })

    test('the page never scrolls sideways', async ({ page }) => {
      for (const path of [
        '/',
        '/programmes',
        programmeHref(published[0]!.slug),
        '/programme-finder',
        '/resources',
        '/articles',
        '/about',
        '/contact',
        '/privacy',
      ]) {
        await page.goto(path)
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        )
        expect(overflow, path).toBeLessThanOrEqual(0)
      }
    })

    test('the mobile menu opens and its links work', async ({ page }) => {
      await page.goto('/')
      await page.getByLabel('Menu').click()
      await page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('link', { name: 'Programmes', exact: true })
        .click()
      await expect(page).toHaveURL(/\/programmes$/)
    })
  })

  test('/programmes lists every published programme; a draft is a 404 and not listed', async ({
    page,
  }) => {
    await page.goto('/programmes')
    for (const p of published)
      await expect(
        page
          .getByRole('main')
          .getByRole('link', { name: new RegExp(p.title) })
          .first(),
      ).toBeVisible()
    await expect(page.getByRole('main').getByText(draft.title)).toHaveCount(0)
    expect((await page.goto(programmeHref(draft.slug)))?.status()).toBe(404)
  })

  test('unknown pages are 404s with a title, and the older catalogue moves to /programmes', async ({
    page,
    request,
  }) => {
    expect((await page.goto('/no-such-page'))?.status()).toBe(404)
    await expect(page).toHaveTitle(/.+/)
    const courses = await request.get('/courses', { maxRedirects: 0 })
    expect(courses.status()).toBe(308)
    expect(courses.headers()['location']).toMatch(/\/programmes$/)
  })

  test('old website addresses move permanently to their new pages (Site settings → Old addresses)', async ({
    request,
  }) => {
    const ai = published[0]!
    await updateSiteSettings({
      redirects: [
        { from: '/ai-and-machine-learning-program.php', course: await courseId(ai.slug) },
        { from: '/contact-us.php', to: '/contact' },
        { from: '/full-stack.php', course: await courseId(draft.slug) },
      ],
    })
    const go = async (path: string) => {
      const response = await request.get(path, { maxRedirects: 0 })
      return [response.status(), response.headers()['location'] ?? '']
    }
    const [status, location] = await go('/ai-and-machine-learning-program.php')
    expect(status).toBe(308)
    expect(location).toMatch(new RegExp(`${programmeHref(ai.slug)}$`))
    expect((await go('/Contact-Us.php'))[1]).toMatch(/\/contact$/)
    // A course that isn't published leads to the list of programmes.
    expect((await go('/full-stack.php'))[1]).toMatch(/\/programmes$/)
    expect((await go('/never-listed.php'))[0]).toBe(404)
  })

  test('private class links never reach the public pages', async ({ page }) => {
    for (const path of ['/', '/programmes', ...published.map((p) => programmeHref(p.slug))]) {
      await page.goto(path)
      expect(await page.content(), path).not.toContain('meet.example.com')
    }
  })
})
