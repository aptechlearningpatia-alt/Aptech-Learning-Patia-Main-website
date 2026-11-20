import { expect, type Page, test } from '@playwright/test'

import { mailpitMessages } from '../helpers/mailpit'
import { expectAccessible } from './helpers/axe'
import {
  closeHackathon,
  createHackathon,
  createTeachingFixture,
  createUser,
  resetUsers,
} from './helpers/db'

/** M18: a learner joins and submits; the reviewer scores; staff rank and publish; results are public. */
const run = Date.now()
const PASSWORD = 'correct-horse-battery'
const TITLE = `Fix the checkout bug ${run}`
const emails = {
  instructor: `pia.${run}@e2e.test`,
  learner: `leo.${run}@e2e.test`,
  staff: `sam.${run}@e2e.test`,
}
let slug: string

async function signIn(page: Page, email: string) {
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/login'))
}

test.describe.serial('hackathons', () => {
  test.beforeAll(async () => {
    await resetUsers()
    await createUser({
      email: `admin.${run}@e2e.test`,
      name: 'Admin',
      role: 'admin',
      password: PASSWORD,
    })
    await createTeachingFixture(emails, PASSWORD)
    slug = await createHackathon(TITLE, emails.instructor)
  })

  test('visitors see the event but not its questions', async ({ page }) => {
    await page.goto('/')
    // In the footer until M33 decides where hackathons live.
    await page.getByRole('contentinfo').getByRole('link', { name: 'Hackathons' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hackathons')
    await expect(page.getByRole('heading', { name: 'Open now' })).toBeVisible()
    await page.getByRole('link', { name: TITLE }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE)
    await expect(page.getByRole('heading', { name: "How it's judged" })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Sign in to join' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Questions' })).toHaveCount(0)
    await expect(page.getByText('Which line has the bug?')).toHaveCount(0)
  })

  test('a learner joins, saves a draft and submits once; the deadline then closes entries', async ({
    page,
  }) => {
    await signIn(page, emails.learner)
    await page.goto(`/hackathons/${slug}`)
    await page.getByRole('button', { name: 'Join this event' }).click()
    await expect(
      page.getByRole('link', { name: "You're taking part. Your answers go in the form below." }),
    ).toBeVisible()
    await expect(page.getByText('Which line has the bug?')).toBeVisible()

    await page.getByLabel('Your answer to question 1').fill('Line 12')
    await page.getByRole('button', { name: 'Save draft' }).click()
    await expect(page.getByRole('status')).toContainText(/^Draft saved, /)
    await page.reload()
    await expect(page.getByLabel('Your answer to question 1')).toHaveValue('Line 12')
    await page.getByRole('button', { name: 'Submit answer' }).click()
    await expect(page.getByText(/Answer every question/)).toBeVisible()

    await page.getByLabel('Your answer to question 2').fill('The loop skipped the last item.')
    await page.getByRole('button', { name: 'Submit answer' }).click()
    await expect(page.getByTestId('entry-confirmation')).toContainText(/Reference HK-\d{6}/)
    await expect(page.getByText('Your submission is final and waiting for review.')).toBeVisible()
    await expectAccessible(page)

    await page.goto('/dashboard')
    const events = page.getByRole('region', { name: 'Hackathons for you' })
    await expect(events.getByRole('link', { name: TITLE })).toBeVisible()
    await expect(events.getByText('Submitted')).toBeVisible()

    await closeHackathon(slug)
    await page.goto(`/hackathons/${slug}`)
    await expect(
      page.getByText('Entries are closed and being reviewed. Results will be published here.'),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Submit answer' })).toHaveCount(0)
  })

  test('the reviewer scores, staff rank and publish; results appear with initials only', async ({
    page,
    browser,
  }) => {
    // The assigned instructor scores the entry.
    await signIn(page, emails.instructor)
    await page.goto('/teach')
    await page.getByRole('link', { name: '1 hackathon to judge' }).click()
    await page.getByRole('link', { name: `Entries for ${TITLE}` }).click()
    await expect(page.getByRole('heading', { name: '1 entry' })).toBeVisible()
    await expectAccessible(page)
    await page.getByRole('link', { name: "Open leo's entry" }).click()
    await expect(page.getByText('The loop skipped the last item.')).toBeVisible()
    await page.getByLabel('Correctness (40%)').selectOption('9')
    await page.getByLabel('Approach (25%)').selectOption('8')
    await page.getByLabel('Explanation (20%)').selectOption('7')
    await page.getByLabel('Completeness and presentation (15%)').selectOption('10')
    await page.getByLabel(/^Feedback for the learner/).fill('Clear fix, well explained.')
    await page.getByRole('button', { name: 'Save scores' }).click()
    await expect(page.getByRole('status')).toHaveText('Scores saved.')
    await page.reload()
    await expect(page.getByLabel('Correctness (40%)')).toHaveValue('9')
    // Instructors don't rank or publish.
    await expect(page.getByRole('heading', { name: 'Result' })).toHaveCount(0)
    await expectAccessible(page)

    // Staff rank it, preview and publish.
    const desk = await (await browser.newContext()).newPage()
    await signIn(desk, emails.staff)
    await desk.goto(`/teach/hackathons/${slug}`)
    await desk.getByRole('link', { name: "Open leo's entry" }).click()
    await desk.getByLabel('Rank').fill('1')
    await desk.getByLabel('Award').fill('Winner')
    await desk.getByLabel('Published summary of their project').fill('Found and fixed the bug.')
    await desk.getByRole('button', { name: 'Save result' }).click()
    await expect(desk.getByRole('status')).toHaveText(
      'Result saved. It stays private until results are published.',
    )

    // Not public yet.
    await page.goto('/hackathons/results?q=checkout')
    await expect(page.getByText('No published results match that search.')).toBeVisible()

    await desk.goto(`/teach/hackathons/${slug}`)
    const preview = desk.getByRole('region', { name: 'Results preview' })
    await expect(preview.getByText('1st place, Winner')).toBeVisible()
    await expect(preview.getByText('L.', { exact: true })).toBeVisible()
    await expectAccessible(desk)
    await desk.getByRole('button', { name: 'Publish results' }).click()
    await expect(desk.getByRole('heading', { name: 'Published results' })).toBeVisible()
    await expect(desk.getByRole('status')).toContainText(/^Published /)

    // Public results: initials (no consent), searchable by event title.
    await page.goto('/hackathons/results?q=checkout')
    await expect(page.getByRole('heading', { name: '1 result' })).toBeVisible()
    await expect(page.getByText('L.', { exact: true })).toBeVisible()
    await expect(page.getByText('leo', { exact: true })).toHaveCount(0)
    await page.goto('/hackathons/results?q=nothing-like-this')
    await expect(page.getByText('No published results match that search.')).toBeVisible()

    await expect
      .poll(async () => (await mailpitMessages(emails.learner)).map((m) => m.Subject), {
        timeout: 30_000,
      })
      .toContain(`Results are out: ${TITLE}`)

    // The learner sees their place, score and feedback.
    const learner = await (await browser.newContext()).newPage()
    await signIn(learner, emails.learner)
    await learner.goto(`/hackathons/${slug}`)
    await expect(learner.getByText('You placed 1st.')).toBeVisible()
    await expect(learner.getByText('Your score: 85 out of 100')).toBeVisible()
    await expect(learner.getByText('Clear fix, well explained.')).toBeVisible()
    await expectAccessible(learner)
  })
})
