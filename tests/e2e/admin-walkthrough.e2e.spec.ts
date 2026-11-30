import { expect, type Page, test } from '@playwright/test'

import {
  createUser,
  resetUsers,
  seedSampleCatalog,
  seedSampleContent,
  seedSampleProgrammes,
} from './helpers/db'

/**
 * M43: a walk through the whole admin panel. Every collection list, a new
 * document form and every global open without an error for the admin; staff
 * reach the content they run day to day (courses, Page content, blog topics)
 * and not Site settings or users' roles. The detailed staff journeys (offline
 * payments, refunds, enrolling) are in staff-money and catalog-admin.
 */
const PASSWORD = 'Test-password-123!'
const admin = { email: 'admin@walk.test', name: 'Ada Admin', role: 'admin' as const }
const staff = { email: 'staff@walk.test', name: 'Sam Staff', role: 'staff' as const }

async function signIn(page: Page, email: string) {
  await page.goto('/admin/login')
  await page.waitForLoadState('networkidle')
  await page.fill('#field-email', email)
  await page.fill('#field-password', PASSWORD)
  await page.click('button[type="submit"]')
  await expect(page.locator('span[title="Dashboard"]').first()).toBeVisible({ timeout: 30_000 })
}

/** The panel's error screens and messages. */
const BROKEN = /something went wrong|unauthorized|not found|an error occurred|unable to load/i

async function expectOpens(page: Page, path: string) {
  const response = await page.goto(path)
  expect(response?.status(), path).toBeLessThan(400)
  await page.waitForLoadState('networkidle')
  await expect(page.locator('.template-default, .template-minimal').first(), path).toBeVisible({
    timeout: 30_000,
  })
  // Error screens are headings; failed requests show as toasts.
  await expect(page.getByRole('heading', { name: BROKEN }), path).toHaveCount(0)
  await expect(page.locator('.toast-error'), path).toHaveCount(0)
}

test.describe.serial('admin panel walkthrough', () => {
  let collections: string[] = []
  let globals: string[] = []

  test.beforeAll(async () => {
    await resetUsers()
    for (const user of [admin, staff])
      await createUser({ ...user, password: PASSWORD, verified: true })
    await seedSampleCatalog()
    await seedSampleContent()
    await seedSampleProgrammes()
    const { default: config } = await import('../../src/payload.config')
    const resolved = await config
    // Collections hidden from everyone in the panel (shown inside others, e.g. support messages) have no list.
    collections = resolved.collections
      .filter((c) => !c.slug.startsWith('payload-') && c.admin?.hidden !== true)
      .map((c) => c.slug)
    globals = resolved.globals.map((g) => g.slug).filter((slug) => !slug.startsWith('payload-'))
  })

  test('the admin opens every collection, a new document form and every global', async ({
    page,
  }) => {
    test.setTimeout(600_000)
    await signIn(page, admin.email)
    for (const slug of collections) {
      await expectOpens(page, `/admin/collections/${slug}`)
    }
    for (const slug of ['courses', 'batches', 'article-topics', 'pages', 'articles', 'instructors'])
      await expectOpens(page, `/admin/collections/${slug}/create`)
    for (const slug of globals) await expectOpens(page, `/admin/globals/${slug}`)
  })

  test('the admin changes Page content and the home page shows it', async ({ page }) => {
    await signIn(page, admin.email)
    await page.goto('/admin/globals/page-content')
    const title = page.locator('#field-home__hero__title')
    await expect(title).toBeVisible({ timeout: 30_000 })
    await title.fill('Learn *with us* in')
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText(/updated successfully/i).first()).toBeVisible()
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Learn with us in')
  })

  test('staff run the content but not Site settings', async ({ page }) => {
    await signIn(page, staff.email)
    for (const path of [
      '/admin/collections/courses',
      '/admin/collections/article-topics',
      '/admin/collections/inquiries',
      '/admin/globals/page-content',
    ])
      await expectOpens(page, path)
    await page.goto('/admin/globals/site-settings')
    await page.waitForLoadState('networkidle')
    // Read-only at most: no way to save.
    await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0)
  })

  test('the outside scheduler runs background jobs only with the secret', async ({ request }) => {
    const run = '/api/payload-jobs/run?allQueues=true&limit=5'
    expect([401, 403]).toContain((await request.get(run)).status())
    expect([401, 403]).toContain(
      (await request.get(run, { headers: { Authorization: 'Bearer wrong-secret' } })).status(),
    )
    const ok = await request.get(run, {
      headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    })
    expect(ok.status()).toBe(200)
  })
})
