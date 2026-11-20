import { expect, type Page, test } from '@playwright/test'

import { mailpitMessages } from '../helpers/mailpit'
import { expectAccessible } from './helpers/axe'
import {
  createTeachingFixture,
  createUnit,
  createUser,
  firstSession,
  resetUsers,
} from './helpers/db'

/** M16 + M17: a learner practises after class; their instructor reviews it; progress and the streak follow. */
const run = Date.now()
const PASSWORD = 'correct-horse-battery'
const emails = {
  instructor: `pia.${run}@e2e.test`,
  learner: `leo.${run}@e2e.test`,
  staff: `sam.${run}@e2e.test`,
}

async function signIn(page: Page, email: string) {
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/login'))
}

test.describe.serial('practice', () => {
  test.beforeAll(async () => {
    await resetUsers()
    await createUser({
      email: `admin.${run}@e2e.test`,
      name: 'Admin',
      role: 'admin',
      password: PASSWORD,
    })
    await createTeachingFixture(emails, PASSWORD)
    await firstSession('CHK-A', -120)
    await createUnit('CHK-A', 1, 'How the web works')
  })

  test('a learner saves a draft, submits, gets feedback and resubmits; progress follows', async ({
    page,
    browser,
  }) => {
    await signIn(page, emails.learner)
    await expect(page.getByText('0 of 1 required practice units done (0%)')).toBeVisible()
    await page.getByRole('link', { name: 'Class 1: How the web works' }).first().click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('How the web works')
    await expectAccessible(page)

    // A draft survives a reload; an incomplete submit is refused and stays a draft.
    await page.getByLabel('Your answer to question 1').fill('Not found')
    await page.getByRole('button', { name: 'Save draft' }).click()
    await expect(page.getByRole('status')).toContainText(/^Draft saved, /)
    await page.reload()
    await expect(page.getByLabel('Your answer to question 1')).toHaveValue('Not found')
    await page.getByRole('button', { name: 'Submit answer' }).click()
    await expect(page.getByText(/Answer every question/)).toBeVisible()

    await page.getByLabel('Your answer to question 2').fill('GET and POST')
    await page.getByRole('button', { name: 'Submit answer' }).click()
    await expect(page.getByTestId('practice-confirmation')).toContainText(/Reference PS-\d{6}/)
    await expect(page.getByTestId('streak-message')).toHaveText(
      'Day 1 of your study streak has started.',
    )
    await expect(page.getByText('Submitted, awaiting review').first()).toBeVisible()
    const unitUrl = page.url()

    // The instructor asks for changes.
    const teacher = await (await browser.newContext()).newPage()
    await signIn(teacher, emails.instructor)
    await teacher.goto('/teach/chk-a/practice')
    await expect(teacher.getByRole('heading', { name: '1 waiting for review' })).toBeVisible()
    await expectAccessible(teacher)
    await teacher.getByRole('link', { name: /^Review leo/ }).click()
    await expectAccessible(teacher)
    await teacher.getByLabel('Ask for changes').check()
    await teacher.getByLabel(/^Feedback/).fill('Say what a 404 tells the browser.')
    await teacher.getByRole('button', { name: 'Save review' }).click()
    await expect(
      teacher.getByText('Changes requested. The learner has been emailed and can submit again.'),
    ).toBeVisible()

    await expect
      .poll(async () => (await mailpitMessages(emails.learner)).map((m) => m.Subject), {
        timeout: 30_000,
      })
      .toContain('Feedback on your practice: Class 1, How the web works')

    // The learner sees the feedback, edits and resubmits.
    await page.goto(unitUrl)
    await expect(page.getByText('Say what a 404 tells the browser.')).toBeVisible()
    await page.getByLabel('Your answer to question 1').fill('The page does not exist on the server')
    await page.getByRole('button', { name: 'Submit answer' }).click()
    await expect(page.getByText('Submitted, awaiting review').first()).toBeVisible()

    // Accepted: the unit counts towards progress.
    await teacher.goto('/teach/chk-a/practice')
    await teacher.getByRole('link', { name: /^Review leo/ }).click()
    await teacher.getByRole('button', { name: 'Save review' }).click()
    await expect(teacher.getByText('Accepted. The learner has been emailed.')).toBeVisible()
    await page.goto('/dashboard')
    await expect(page.getByText('1 of 1 required practice units done (100%)')).toBeVisible()
    await expect(page.getByRole('heading', { name: '1-day study streak' })).toBeVisible()
    await expectAccessible(page)
  })
})
