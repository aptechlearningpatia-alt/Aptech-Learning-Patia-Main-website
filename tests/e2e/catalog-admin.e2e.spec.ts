import { expect, test } from '@playwright/test'

import { createCatalogFixture, createUser, getCourse, resetUsers } from './helpers/db'

const PASSWORD = 'Test-password-123!'
const staff = { email: 'staff@catalog.test', name: 'Sam Staff', role: 'staff' as const }

test.describe.serial('catalog in the admin panel', () => {
  let ids: { courseId: number; batchId: number }

  test.beforeAll(async () => {
    await resetUsers()
    await createUser({ ...staff, password: PASSWORD })
    ids = await createCatalogFixture()
  })

  test.beforeEach(async ({ page }) => {
    await page.goto('/admin/login')
    await page.waitForLoadState('networkidle')
    await page.fill('#field-email', staff.email)
    await page.fill('#field-password', PASSWORD)
    await page.click('button[type="submit"]')
    await expect(page.locator('span[title="Dashboard"]').first()).toBeVisible({ timeout: 30_000 })
  })

  test('staff can edit and publish a course', async ({ page }) => {
    await page.goto(`/admin/collections/courses/${ids.courseId}`)
    const overview = page.locator('#field-overview')
    await expect(overview).toHaveValue('Original overview.', { timeout: 30_000 })

    await overview.fill('Updated from the admin panel.')
    await page.getByRole('button', { name: /publish changes/i }).click()
    await expect(
      page.getByText(/updated successfully|published successfully/i).first(),
    ).toBeVisible()

    expect((await getCourse(ids.courseId)).overview).toBe('Updated from the admin panel.')
  })

  test('a batch shows its generated class sessions', async ({ page }) => {
    await page.goto(`/admin/collections/batches/${ids.batchId}`)
    await expect(page.locator('#field-code')).toHaveValue('E2E-BATCH', { timeout: 30_000 })
    await expect(page.getByText('E2E-BATCH · 2026-11-02').first()).toBeVisible()
    await expect(page.getByText('E2E-BATCH · 2026-11-13').first()).toBeVisible()
  })
})
