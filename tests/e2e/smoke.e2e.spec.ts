import { expect, test } from '@playwright/test'

import { resetUsers } from './helpers/db'

test.describe('public site', () => {
  test('home page renders', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/Aptech Learning/)
    await expect(
      page.getByRole('banner').getByRole('link', { name: 'Aptech Learning', exact: true }),
    ).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    // The one main action and the help button are on every page, even with an empty catalog.
    await expect(
      page.getByRole('banner').getByRole('link', { name: 'Reserve a seat' }),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: 'Talk to Advisor' }).first()).toBeVisible()
  })
})

test.describe.serial('admin panel', () => {
  const admin = { email: 'admin@learnhub.test', password: 'Test-password-123!' }

  test.beforeAll(async () => {
    await resetUsers()
  })

  test('a fresh install asks for the first admin account', async ({ page }) => {
    await page.goto('/admin')
    await expect(page).toHaveURL(/\/admin\/create-first-user/)
    // Wait for the admin UI to hydrate before typing (dev server compiles on first visit).
    await page.waitForLoadState('networkidle')

    await page.fill('#field-email', admin.email)
    await page.fill('#field-password', admin.password)
    await page.fill('#field-confirm-password', admin.password)
    await page.fill('#field-name', 'Ada Admin')
    await page.click('button[type="submit"]')

    await expect(page).toHaveURL(/\/admin$/, { timeout: 30_000 })
    await expect(page.locator('span[title="Dashboard"]').first()).toBeVisible()
  })

  test('the admin can sign in again', async ({ page }) => {
    await page.goto('/admin/login')
    await page.waitForLoadState('networkidle')
    await page.fill('#field-email', admin.email)
    await page.fill('#field-password', admin.password)
    await page.click('button[type="submit"]')

    await expect(page).toHaveURL(/\/admin$/, { timeout: 30_000 })
    await expect(page.locator('span[title="Dashboard"]').first()).toBeVisible()
  })
})
