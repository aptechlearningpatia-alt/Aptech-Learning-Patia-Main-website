import { expect, test } from '@playwright/test'

import { seedSampleCatalog, seedSampleContent } from './helpers/db'

test.describe('content and trust pages', () => {
  test.beforeAll(async () => {
    await seedSampleCatalog()
    await seedSampleContent()
  })

  test('instructors list links to a profile with the courses they lead', async ({ page }) => {
    // Until M33 decides its fate, the footer is the way in.
    await page.goto('/')
    await page.getByRole('contentinfo').getByRole('link', { name: 'Instructors' }).click()
    await expect(page).toHaveURL(/\/instructors$/)
    await page.getByRole('link', { name: 'Ananya Rao' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ananya Rao')
    await expect(page.getByRole('heading', { name: 'Python with Machine Learning' })).toBeVisible()
  })

  test('a learning path shows its stops in order with real courses', async ({ page }) => {
    // Until M33 decides their fate, the footer is the way in.
    await page.goto('/')
    await page.getByRole('contentinfo').getByRole('link', { name: 'Learning paths' }).click()
    await expect(page).toHaveURL(/\/learning-paths$/)
    await page.getByRole('link', { name: 'Career switcher into data' }).first().click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Career switcher into data')
    const stops = page.getByRole('main').getByRole('listitem')
    await expect(stops.nth(0)).toContainText('Python')
    await expect(stops.nth(1)).toContainText('SQL')
    await expect(page.getByRole('link', { name: 'SQL for Data Analysis' })).toBeVisible()
  })

  test('sample learner stories are labelled as samples', async ({ page }) => {
    await page.goto('/stories')
    await expect(page.getByText('Sample story')).toHaveCount(3)
  })

  test('the footer lists the policies and they open', async ({ page }) => {
    await page.goto('/')
    const policies = page.getByRole('navigation', { name: 'Policies' })
    await policies.getByRole('link', { name: 'Privacy', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy policy')
    await expect(page.getByText(/Last updated/)).toBeVisible()
  })

  test('articles show when they were last updated', async ({ page }) => {
    await page.goto('/articles')
    await page.getByRole('link', { name: /Switching careers into data/ }).click()
    await expect(page).toHaveURL(/\/articles\/switching-careers-into-data$/)
    await expect(page.getByRole('main').getByText(/^Updated \d+ \w+ \d{4}$/)).toBeVisible()
    await expect(page.getByRole('heading', { name: '1. SQL first' })).toBeVisible()
  })

  test('the syllabus downloads as a PDF of the course', async ({ page, request }) => {
    await page.goto('/courses/sql-for-data-analysis')
    const href = await page
      .getByRole('link', { name: 'Download the syllabus (PDF)' })
      .getAttribute('href')
    const response = await request.get(href!)
    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toBe('application/pdf')
    const pdf = await response.body()
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    expect(pdf.toString('latin1')).toContain('SQL for Data Analysis syllabus') // document title
  })

  test('the contact consent links to the privacy policy', async ({ page }) => {
    await page.goto('/contact')
    await page.locator('form').getByRole('link', { name: 'privacy policy', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy policy')
  })
})
