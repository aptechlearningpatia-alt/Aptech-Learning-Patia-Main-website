import { expect, test } from '@playwright/test'

import { courses } from '../../src/seed/catalog-data'
import { seedSampleCatalog } from './helpers/db'

const published = courses.filter((c) => !c.draft)
const draft = courses.find((c) => c.draft)!

test.describe('public site', () => {
  test.beforeAll(async () => {
    await seedSampleCatalog()
  })

  test.describe('on a 360px phone', () => {
    test.use({ viewport: { width: 360, height: 740 } })

    // Programmes are two clicks from home (home.e2e); the older courses stay reachable
    // through the footer's "All courses" until M33 decides their fate.
    test('every published course is still reachable from home in three clicks or fewer (until M33)', async ({
      page,
    }) => {
      test.setTimeout(120_000)
      for (const course of published) {
        await page.goto('/')
        await page.getByRole('contentinfo').getByRole('link', { name: 'All courses' }).click() // 1
        await expect(page).toHaveURL(/\/courses$/)
        await page.getByRole('link', { name: course.title, exact: true }).click() // 2
        await expect(page).toHaveURL(new RegExp(`/courses/${course.slug}$`))
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(course.title)
      }
    })

    test('the page never scrolls sideways', async ({ page }) => {
      for (const path of [
        '/',
        '/courses',
        `/courses/${published[0]!.slug}`,
        '/programmes/ai-and-machine-learning',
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
        .getByRole('link', { name: 'Stories', exact: true })
        .click()
      await expect(page).toHaveURL(/\/stories$/)
    })
  })

  test('the catalog filters by category', async ({ page }) => {
    await page.goto('/courses?category=intensive')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Intensive programs')
    const titles = await page
      .getByRole('region', { name: 'Course results' })
      .getByRole('article')
      .getByRole('heading')
      .allTextContents()
    expect(titles.sort()).toEqual(
      published
        .filter((c) => c.category === 'intensive')
        .map((c) => c.title)
        .sort(),
    )
  })

  test('a draft course is a 404 and is not listed', async ({ page }) => {
    const response = await page.goto(`/courses/${draft.slug}`)
    expect(response?.status()).toBe(404)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText("This page doesn't exist")

    await page.goto('/courses')
    await expect(page.getByText(draft.title)).toHaveCount(0)
  })

  test('unknown pages and batches are 404s', async ({ page }) => {
    expect((await page.goto('/no-such-page'))?.status()).toBe(404)
    expect((await page.goto(`/courses/${published[0]!.slug}/batches/nope`))?.status()).toBe(404)
  })

  test('course pages show every batch with its status, fee and schedule', async ({ page }) => {
    await page.goto('/courses/react-front-end-bootcamp')
    const batches = page.getByTestId('batch')
    await expect(batches).toHaveCount(2)
    await expect(batches.filter({ hasText: 'Open for enrollment' })).toContainText('₹14,999')
    await expect(batches.filter({ hasText: 'Cancelled' })).toContainText(
      'This batch was cancelled.',
    )
  })

  test('private class links never reach the public pages', async ({ page }) => {
    for (const path of [
      '/',
      '/courses',
      '/courses/python-with-machine-learning',
      '/courses/python-with-machine-learning/batches/pyml-eve-a',
      // Programme batches have class links too (seed: https://meet.example.com/aiml-…).
      '/programmes/ai-and-machine-learning',
    ]) {
      await page.goto(path)
      expect(await page.content(), path).not.toContain('meet.example.com')
    }
  })

  test.describe('for a visitor in New York', () => {
    test.use({ timezoneId: 'America/New_York' })

    test('an IST batch shows IST and the visitor’s own time', async ({ page }) => {
      await page.goto('/courses/python-with-machine-learning')
      const batch = page.getByTestId('batch').filter({ hasText: 'Mon, Wed and Fri' })
      await expect(batch).toContainText('7:30 pm IST')
      await expect(batch.getByTestId('viewer-time')).toContainText(
        /First class in your time: .* (EST|EDT)/,
      )
    })

    test('a New York batch shows no duplicate local time', async ({ page }) => {
      await page.goto('/courses/python-with-machine-learning/batches/pyml-us-a')
      await expect(page.getByText(/Tue and Thu, 7 pm (EST|EDT)/)).toBeVisible()
      await expect(page.getByTestId('viewer-time')).toHaveCount(0)
    })
  })

  test.describe('for a visitor in India', () => {
    test.use({ timezoneId: 'Asia/Kolkata' })

    test('a New York batch also shows the time in IST', async ({ page }) => {
      await page.goto('/courses/python-with-machine-learning/batches/pyml-us-a')
      await expect(page.getByTestId('viewer-time')).toContainText('IST')
    })
  })
})
