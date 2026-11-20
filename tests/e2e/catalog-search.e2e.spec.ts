import { expect, type Page, test } from '@playwright/test'

import { seedSampleCatalog } from './helpers/db'

const resultTitles = (page: Page) =>
  page
    .getByRole('region', { name: 'Course results' })
    .getByRole('article')
    .getByRole('heading')
    .allTextContents()

const resultsHeading = (page: Page) => page.locator('#results-heading')

test.describe('catalog search, filters and compare', () => {
  test.beforeAll(async () => {
    await seedSampleCatalog()
  })

  test('a shared filter URL shows the same results to someone else', async ({ page, browser }) => {
    const url = '/courses?schedule=weekend&fee=under10k'
    await page.goto(url)
    const mine = await resultTitles(page)
    expect(mine.length).toBeGreaterThan(0)

    const otherVisitor = await browser.newContext()
    const theirPage = await otherVisitor.newPage()
    await theirPage.goto(url)
    expect(await resultTitles(theirPage)).toEqual(mine)
    await otherVisitor.close()
  })

  test('choosing filters in the form updates the URL and the results', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/courses')
    const sidebar = page.locator('#filters')
    await sidebar.getByLabel('Course type').selectOption('intensive')
    await expect(page).toHaveURL(/category=intensive/)
    await sidebar.getByLabel('Level').selectOption('intermediate')
    await expect(page).toHaveURL(
      /category=intensive.*level=intermediate|level=intermediate.*category=intensive/,
    )
    const viaForm = await resultTitles(page)

    await page.goto('/courses?category=intensive&level=intermediate')
    expect(await resultTitles(page)).toEqual(viaForm)
  })

  test('filters work without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width: 1280, height: 900 },
    })
    const page = await context.newPage()
    await page.goto('/courses')
    const sidebar = page.locator('#filters')
    await sidebar.getByLabel('Subject').selectOption('data-engineering')
    await sidebar.getByRole('button', { name: 'Show courses' }).click()
    await expect(page).toHaveURL(/subject=data-engineering/)
    expect((await resultTitles(page)).sort()).toEqual([
      'Data Engineering with PySpark',
      'Snowflake Data Warehousing',
    ])
    await context.close()
  })

  test('searching by keyword finds the course', async ({ page }) => {
    await page.goto('/courses')
    await page.getByRole('searchbox', { name: 'Search courses' }).fill('AZ-900')
    await page.getByRole('button', { name: 'Search' }).click()
    await expect(page).toHaveURL(/q=AZ-900/)
    await expect(resultsHeading(page)).toHaveText('1 course')
    expect(await resultTitles(page)).toEqual(['Azure Cloud Fundamentals'])
  })

  test('a search keeps the filters already chosen', async ({ page }) => {
    await page.goto('/courses?category=short_term')
    await page.getByRole('searchbox', { name: 'Search courses' }).fill('python')
    await page.getByRole('button', { name: 'Search' }).click()
    await expect(page).toHaveURL(/category=short_term/)
    expect(await resultTitles(page)).toEqual(['Python Programming Foundations'])
  })

  test('active filters can be removed one at a time', async ({ page }) => {
    await page.goto('/courses?category=intensive&level=intermediate')
    const before = await resultTitles(page)
    await page
      .getByRole('list', { name: 'Active filters' })
      .getByRole('link', { name: /Intermediate/ })
      .click()
    await expect(page).not.toHaveURL(/level=/)
    await expect(page).toHaveURL(/category=intensive/)
    expect((await resultTitles(page)).length).toBeGreaterThanOrEqual(before.length)
  })

  test('no results explains what to do next', async ({ page }) => {
    await page.goto('/courses?q=underwater+basket+weaving')
    await expect(page.getByText('No courses match these filters.')).toBeVisible()
    await page.getByRole('link', { name: 'Show all courses' }).click()
    await expect(page).toHaveURL(/\/courses$/)
  })

  test('compare two courses side by side, then remove one', async ({ page }) => {
    await page.goto('/courses')
    await page.getByRole('link', { name: 'Add SQL for Data Analysis to compare' }).click()
    await expect(page.getByText('Add one more course to compare.')).toBeVisible()
    await page.getByRole('link', { name: 'Add Java Programming to compare' }).click()
    await page.getByRole('link', { name: 'Compare courses' }).click()

    await expect(page).toHaveURL(
      /\/courses\/compare\?courses=sql-for-data-analysis,java-programming/,
    )
    const table = page.getByRole('table')
    await expect(table.getByRole('columnheader')).toHaveText([
      /SQL for Data Analysis/,
      /Java Programming/,
    ])
    await expect(table.getByRole('row', { name: /Fee/ })).toContainText('From ₹6,999')

    await table.getByRole('link', { name: 'Remove Java Programming' }).click()
    await expect(page.getByRole('heading', { name: 'Compare courses' })).toBeVisible()
    await expect(page.getByText('Choose two or three courses')).toBeVisible()
  })

  test('the compare list stops at three courses', async ({ page }) => {
    await page.goto(
      '/courses?compare=sql-for-data-analysis,java-programming,azure-cloud-fundamentals',
    )
    await expect(page.getByText('Comparing 3 of 3')).toBeVisible()
    await expect(page.getByText('Compare list is full (3 courses)').first()).toBeVisible()
  })

  test.describe('on a 360px phone', () => {
    test.use({ viewport: { width: 360, height: 740 } })

    test('filters open from a panel and nothing scrolls sideways', async ({ page }) => {
      await page.goto('/courses')
      await page.getByText(/^Filters/).click()
      await page.locator('#filters-mobile').getByLabel('Fee').selectOption('over30k')
      await expect(page).toHaveURL(/fee=over30k/)
      await expect(page.getByText('Filters (1)')).toBeVisible()

      for (const path of [
        '/courses?fee=over30k',
        '/courses/compare?courses=sql-for-data-analysis,java-programming',
      ]) {
        await page.goto(path)
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        )
        expect(overflow, path).toBeLessThanOrEqual(0)
      }
    })
  })
})
