import { expect, type Page, test } from '@playwright/test'

import { createUser, resetUsers } from './helpers/db'

const PASSWORD = 'Test-password-123!'
const users = {
  admin: { email: 'admin@roles.test', name: 'Ada Admin', role: 'admin' as const },
  staff: { email: 'staff@roles.test', name: 'Sam Staff', role: 'staff' as const },
  student: { email: 'student@roles.test', name: 'Stu Student', role: 'student' as const },
}

async function signIn(page: Page, email: string) {
  await page.goto('/admin/login')
  await page.waitForLoadState('networkidle')
  await page.fill('#field-email', email)
  await page.fill('#field-password', PASSWORD)
  await page.click('button[type="submit"]')
}

test.describe.serial('admin panel by role', () => {
  test.beforeAll(async () => {
    await resetUsers()
    for (const u of Object.values(users))
      await createUser({ ...u, password: PASSWORD, verified: true })
  })

  test('a student cannot use the admin panel', async ({ page }) => {
    await signIn(page, users.student.email)
    await expect(page.getByText(/unauthorized/i).first()).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('span[title="Dashboard"]')).toHaveCount(0)
  })

  test('staff can enter but do not see the audit log or site settings', async ({ page }) => {
    await signIn(page, users.staff.email)
    await expect(page.locator('span[title="Dashboard"]').first()).toBeVisible({ timeout: 30_000 })

    const nav = page.locator('nav')
    await expect(nav.getByRole('link', { name: 'Users', exact: true })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Audit log' })).toHaveCount(0)
    await expect(nav.getByRole('link', { name: 'Site settings' })).toHaveCount(0)
  })

  test('an admin sees the audit log and site settings', async ({ page }) => {
    await signIn(page, users.admin.email)
    await expect(page.locator('span[title="Dashboard"]').first()).toBeVisible({ timeout: 30_000 })

    const nav = page.locator('nav')
    await expect(nav.getByRole('link', { name: 'Audit log' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Site settings' })).toBeVisible()
  })
})
