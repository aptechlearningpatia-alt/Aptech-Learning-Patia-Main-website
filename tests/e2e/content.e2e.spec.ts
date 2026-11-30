import { expect, test } from '@playwright/test'

import {
  seedSampleCatalog,
  seedSampleContent,
  seedSampleProgrammes,
  updateSiteSettings,
} from './helpers/db'

/** Content and trust pages (M6, M32; switches and topics from the admin since M42, D141, D143). */
test.describe('content and trust pages', () => {
  test.beforeAll(async () => {
    await seedSampleCatalog()
    await seedSampleContent()
    await seedSampleProgrammes() // puts the career articles and their topics back
    await updateSiteSettings({ showPeoplePages: false })
  })

  test.afterAll(async () => {
    await updateSiteSettings({ showPeoplePages: false })
  })

  test('Stories and Mentors show only while Site settings switch them on', async ({ page }) => {
    for (const path of ['/stories', '/instructors'])
      expect((await page.goto(path))?.status(), path).toBe(404)

    await updateSiteSettings({ showPeoplePages: true })
    expect((await page.goto('/stories'))?.status()).toBe(200)
    await expect(page.getByText('Sample story').first()).toBeVisible()
    expect((await page.goto('/instructors'))?.status()).toBe(200)
    await page.getByRole('link', { name: 'Ananya Rao' }).first().click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ananya Rao')
    await updateSiteSettings({ showPeoplePages: false })
  })

  test('the footer lists every published policy, and drafts stay off the site', async ({
    page,
  }) => {
    await page.goto('/')
    const policies = page.getByRole('navigation', { name: 'Policies' })
    await expect(policies.getByRole('link')).toHaveText(['Privacy policy', 'Terms of use'])
    await policies.getByRole('link', { name: 'Privacy policy' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy policy')
    await expect(page.getByText(/Last updated/)).toBeVisible()
    // The refund policy is a draft (D135): not on the site.
    expect((await page.goto('/refund-policy'))?.status()).toBe(404)
  })

  test('articles show when they were published (and updated, when that was later)', async ({
    page,
  }) => {
    await page.goto('/articles/switching-careers-into-data')
    await expect(
      page
        .getByRole('main')
        .getByText(/^(Published|Updated) \d+ \w+ \d{4}$/)
        .first(),
    ).toBeVisible()
    await expect(page.getByRole('heading', { name: '1. SQL first' })).toBeVisible()
  })

  test('the blog filter lists the topics from the admin and keeps the choice in the address', async ({
    page,
  }) => {
    await page.goto('/articles')
    const filter = page.getByRole('navigation', { name: /topic/i })
    await filter.getByRole('link', { name: /^Interview prep/ }).click()
    await expect(page).toHaveURL(/[?&]topic=interview-prep/)
    await expect(
      page
        .getByRole('main')
        .getByText(/Interview prep/)
        .first(),
    ).toBeVisible()
    // An unknown topic shows everything.
    await page.goto('/articles?topic=not-a-topic')
    await expect(filter.getByRole('link', { name: /^All/ })).toHaveAttribute('aria-current', 'page')
  })

  test('the contact consent links to the privacy policy', async ({ page }) => {
    await page.goto('/contact')
    await page.locator('form').getByRole('link', { name: 'privacy policy', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy policy')
  })
})
