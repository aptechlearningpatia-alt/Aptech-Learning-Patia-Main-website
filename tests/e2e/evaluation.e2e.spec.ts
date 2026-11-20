import { expect, type Page, test } from '@playwright/test'

import { mailpitMessages } from '../helpers/mailpit'
import { expectAccessible } from './helpers/axe'
import { createCareerTest, createUser, resetUsers, seedSampleProgrammes } from './helpers/db'

/**
 * M35: a visitor takes a career test without an account, signs in to see the
 * result; staff mark the written answer and decide; the student sees the
 * final score, the decision and the recommended level.
 */
const run = Date.now()
const PASSWORD = 'correct-horse-battery'
const TITLE = `ML readiness ${run}`
const emails = { student: `meera.${run}@e2e.test`, staff: `sam.${run}@e2e.test` }
let slug: string

async function logIn(page: Page, email: string) {
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in' }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/login'))
}

test.describe.serial('career evaluation', () => {
  test.beforeAll(async () => {
    await resetUsers()
    await createUser({
      email: `admin.${run}@e2e.test`,
      name: 'Admin',
      role: 'admin',
      password: PASSWORD,
    })
    await createUser({ email: emails.staff, name: 'Sam Staff', role: 'staff', password: PASSWORD })
    await createUser({
      email: emails.student,
      name: 'Meera Das',
      role: 'student',
      password: PASSWORD,
      verified: true,
    })
    await seedSampleProgrammes()
    slug = await createCareerTest(TITLE)
  })

  test('a visitor takes the test, then signs in to see the result', async ({ page }) => {
    await page.goto('/career-evaluation')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('where you stand')
    await page.getByRole('link', { name: `Open ${TITLE}` }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE)
    await page.getByRole('button', { name: 'Start the test' }).click()

    await expect(page.getByTestId('time-left')).toHaveText(/^(20:00|19:\d\d)$/)
    await expect(page.getByText('What does len([1, 2]) return?')).toBeVisible()
    await expect(page.getByText('Mentions noise.')).toHaveCount(0)

    // Each answer saves as it changes and survives a reload.
    const saved = page.getByTestId('save-state')
    await page.getByRole('radio', { name: '2', exact: true }).check()
    await expect(saved).toHaveText('Answers saved')
    await page
      .getByLabel('Your answer to question 3')
      .fill('The model learns the noise in its training data.')
    await page.getByLabel('Your answer to question 3').blur()
    await expect(saved).toHaveText('Answers saved')
    await page.reload()
    await expect(page.getByRole('radio', { name: '2', exact: true })).toBeChecked()
    await expect(page.getByLabel('Your answer to question 3')).toHaveValue(/learns the noise/)
    await expectAccessible(page)

    // An unanswered question gets one warning; the second press submits.
    await page.getByRole('button', { name: 'Submit my test' }).click()
    await expect(page.getByText('1 question has no answer.', { exact: false })).toBeVisible()
    await page.getByRole('button', { name: 'Submit my test' }).click()

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your answers are in')
    await expect(page.getByText(/You scored/)).toHaveCount(0)
    await expectAccessible(page)
    await page.getByRole('link', { name: 'Log in to see my result' }).click()
    await logIn(page, emails.student)

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Your written answers are being reviewed',
    )
    await expect(page.getByText('Multiple-choice marks so far: 1.')).toBeVisible()
  })

  test('staff mark the written answer and decide; the student is emailed', async ({ page }) => {
    await page.goto('/login')
    await logIn(page, emails.staff)
    await page.goto('/teach/evaluations')
    await page.getByRole('link', { name: `Candidates for ${TITLE}` }).click()
    await page.getByRole('link', { name: 'Meera Das' }).click()
    await expect(page.getByText('Mentions noise.')).toBeVisible()

    await page.getByLabel('Question 3 (out of 5)').selectOption('4')
    await page.getByRole('button', { name: 'Save marks' }).click()
    await expect(page.getByText('Marks saved.')).toBeVisible()

    await page.reload()
    await page.getByLabel('Ready for the Junior ML engineer role?').selectOption('ready')
    await page
      .getByLabel('Note for the candidate (they see this)')
      .fill('Strong basics. Start with projects.')
    await page.getByRole('button', { name: 'Save decision' }).click()
    await expect(page.getByText('Decision saved.')).toBeVisible()
    await expectAccessible(page)

    await expect
      .poll(async () => (await mailpitMessages(emails.student)).map((m) => m.Subject))
      .toContain(`Your result is ready: ${TITLE}`)
  })

  test('the student sees the final score, the decision and the recommended level', async ({
    page,
  }) => {
    await page.goto('/login')
    await logIn(page, emails.student)
    await page.goto('/career-evaluation')
    await expect(page.getByRole('heading', { name: 'Your results' })).toBeVisible()
    await page.getByRole('link', { name: 'See your result' }).click()

    // 1 + 4 of 7 marks = 71%: the Advanced band.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You scored 71%')
    await expect(
      page.getByText('Our team marked you ready for the Junior ML engineer role.'),
    ).toBeVisible()
    await expect(page.getByText('Strong basics. Start with projects.')).toBeVisible()
    await expect(
      page.getByText('We recommend AI & Machine Learning at the Advanced level.'),
    ).toBeVisible()
    await expect(
      page.getByText(/Your rank and the chart appear once at least 5 people/),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: 'See the plan and batches' })).toHaveAttribute(
      'href',
      /\/programmes\/ai-and-machine-learning\?level=advanced#plan/,
    )
    await expectAccessible(page)

    // The test page now leads back to the result instead of offering a second attempt.
    await page.goto(`/career-evaluation/${slug}`)
    await expect(page.getByRole('button', { name: 'Start the test' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'See your result' })).toBeVisible()
  })
})
