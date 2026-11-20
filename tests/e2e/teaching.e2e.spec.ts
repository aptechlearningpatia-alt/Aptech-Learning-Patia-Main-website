import { expect, type Page, test } from '@playwright/test'

import { mailpitMessages } from '../helpers/mailpit'
import { expectAccessible } from './helpers/axe'
import { createTeachingFixture, createUser, resetUsers } from './helpers/db'

/** M13: an instructor posts an announcement and moves a class; learners hear about both. */
const run = Date.now()
const PASSWORD = 'correct-horse-battery'
const emails = {
  instructor: `ira.${run}@e2e.test`,
  learner: `lena.${run}@e2e.test`,
  staff: `sid.${run}@e2e.test`,
}

async function signIn(page: Page, email: string) {
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/login'))
}

const inAMonth = () => new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)

test.describe.serial('teaching', () => {
  test.beforeAll(async () => {
    await resetUsers()
    await createUser({
      email: `admin.${run}@e2e.test`,
      name: 'Admin',
      role: 'admin',
      password: PASSWORD,
    })
    await createTeachingFixture(emails, PASSWORD)
  })

  test('an instructor runs their batch and learners are told', async ({ page, browser }) => {
    await signIn(page, emails.instructor)
    await expect(page).toHaveURL(/\/teach$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Teaching')
    await expectAccessible(page)
    await page.getByRole('link', { name: 'Open' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Checkout Course')
    await expect(page.getByRole('complementary')).toContainText('lena')

    // Announcement.
    const announcements = page.getByRole('region', { name: 'Announcements' })
    await announcements.getByLabel('Title').fill('Bring a laptop')
    await announcements.getByLabel('Message').fill('We code live in the first class.')
    await announcements.getByRole('button', { name: 'Post announcement' }).click()
    await expect(page.getByText('Posted. Learners are being emailed.')).toBeVisible()

    // Move the first class.
    await page.getByText('Topic, move or cancel').first().click()
    const first = page
      .locator('li')
      .filter({ has: page.getByText('Topic, move or cancel') })
      .first()
    await first.getByLabel('New date').fill(inAMonth())
    await first.getByLabel(/Reason \(optional/).fill('Instructor travelling')
    await first.getByRole('button', { name: 'Move class' }).click()
    await expect(page.getByText('Class moved. Learners are being emailed.')).toBeVisible()
    await expectAccessible(page)

    await expect
      .poll(async () => (await mailpitMessages(emails.learner)).map((m) => m.Subject), {
        timeout: 30_000,
      })
      .toEqual(
        expect.arrayContaining([
          'Checkout Course: Bring a laptop',
          expect.stringMatching(/^Class moved: Checkout Course/),
        ]),
      )

    // The learner sees both in their batch space.
    const learnerContext = await browser.newContext()
    const learnerPage = await learnerContext.newPage()
    await signIn(learnerPage, emails.learner)
    await learnerPage.getByRole('link', { name: 'Open', exact: true }).click()
    await expect(learnerPage.getByRole('heading', { name: 'Bring a laptop' })).toBeVisible()
    await learnerPage.locator('summary', { hasText: 'Full schedule' }).click()
    await expect(learnerPage.getByRole('cell', { name: 'Moved', exact: true })).toBeVisible()
    await learnerContext.close()
  })

  test('instructors can’t open batches they don’t teach; learners can’t open the teaching area', async ({
    page,
    browser,
  }) => {
    const other = `other.${run}@e2e.test`
    await createUser({ email: other, name: 'Other', role: 'instructor', password: PASSWORD })
    await signIn(page, other)
    await expect(page.getByText('No batches are assigned to you yet.')).toBeVisible()
    await page.goto('/teach/chk-a')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText("This page doesn't exist")

    const learnerContext = await browser.newContext()
    const learnerPage = await learnerContext.newPage()
    await signIn(learnerPage, emails.learner)
    await learnerPage.goto('/teach')
    await expect(learnerPage).toHaveURL(/\/dashboard$/)
    await learnerPage.goto('/teach/chk-a')
    await expect(learnerPage.getByRole('heading', { level: 1 })).toHaveText(
      "This page doesn't exist",
    )
    await learnerContext.close()
  })
})
