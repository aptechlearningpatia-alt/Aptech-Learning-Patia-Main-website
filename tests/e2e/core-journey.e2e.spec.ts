import { expect, type Page, test } from '@playwright/test'

import { mailpitLink, mailpitMessages } from '../helpers/mailpit'
import { expectAccessible } from './helpers/axe'
import { createCheckoutFixture, createUser, newestIdFor, resetUsers } from './helpers/db'

/** R1's core journey: discover → register → enroll → pay → learn → get help (and staff answer). */
const run = Date.now()
const PASSWORD = 'correct-horse-battery'
const learner = `journey.${run}@e2e.test`
const staff = `staff.${run}@e2e.test`

async function adminSignIn(page: Page, email: string) {
  await page.goto('/admin/login')
  await page.waitForLoadState('networkidle')
  await page.fill('#field-email', email)
  await page.fill('#field-password', PASSWORD)
  await page.click('button[type="submit"]')
  await expect(page.locator('span[title="Dashboard"]').first()).toBeVisible({ timeout: 30_000 })
}

test.describe.serial('core journey', () => {
  test.beforeAll(async () => {
    await resetUsers()
    await createUser({
      email: `admin.${run}@e2e.test`,
      name: 'Admin',
      role: 'admin',
      password: PASSWORD,
    })
    await createUser({ email: staff, name: 'Sana Staff', role: 'staff', password: PASSWORD })
    await createCheckoutFixture()
  })

  test('a visitor becomes a learner, pays, finds their class and gets help', async ({
    page,
    browser,
  }) => {
    // Discover.
    await page.goto('/courses')
    await page.getByRole('link', { name: 'Checkout Course' }).first().click()
    await page.locator('#batch-chk-a').getByRole('link', { name: 'Enroll' }).click()
    await expect(page).toHaveURL(/\/login\?next=/)

    // Register and confirm.
    await page.getByRole('link', { name: 'Create an account' }).click()
    await page.getByLabel('Your name').fill('Jaya Journey')
    await page.getByLabel('Email', { exact: true }).fill(learner)
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
    await page.getByLabel(/I accept the/).check()
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByText(`Check your inbox at ${learner}.`, { exact: false })).toBeVisible()
    await expect
      .poll(() => mailpitLink(learner, '/verify-email?token='), { timeout: 20_000 })
      .toBeTruthy()
    const verify = new URL((await mailpitLink(learner, '/verify-email?token='))!)
    await page.goto(verify.pathname + verify.search)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Email confirmed')

    // Sign in: a new learner lands on an empty My learning.
    await page.goto('/login')
    await page.getByLabel('Email', { exact: true }).fill(learner)
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('My learning')
    await expect(page.getByText('You’re not enrolled in a batch yet.')).toBeVisible()
    await expectAccessible(page)

    // Enroll and pay.
    await page.getByRole('link', { name: 'Browse courses' }).click()
    await page.getByRole('link', { name: 'Checkout Course' }).first().click()
    await page.locator('#batch-chk-a').getByRole('link', { name: 'Enroll' }).click()
    await page.getByLabel('Phone number').fill('+91 98765 43210')
    await page.getByLabel(/I agree to the Terms of use/).check()
    await page.getByRole('button', { name: /^Pay ₹/ }).click()
    await page.getByRole('button', { name: 'Succeed' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You’re enrolled')

    // Learn.
    await page.getByRole('link', { name: 'Open My learning' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Checkout Course')
    await expect(page.getByRole('heading', { name: 'Coming up' })).toBeVisible()
    await expect(page.getByText('Next', { exact: true }).first()).toBeVisible()
    await expectAccessible(page)
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: 'Next class' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Payments' })).toBeVisible()
    await expect(page.getByRole('link', { name: /^Receipt RC-/ })).toBeVisible()
    await expectAccessible(page)

    // Ask for help.
    await page.getByRole('link', { name: 'Help', exact: true }).click()
    await page.getByRole('link', { name: 'Ask for help' }).first().click()
    await page.getByLabel('What is it about?').selectOption('classes')
    await page.getByLabel('Subject', { exact: true }).fill('Can I switch to the weekend batch?')
    await page.getByLabel('Your message').fill('My office hours changed. Is there a weekend batch?')
    await page.getByRole('button', { name: 'Send request' }).click()
    await expect(page.getByText('Request sent.', { exact: false })).toBeVisible()
    await expectAccessible(page)
    const threadUrl = page.url()

    // Staff answer from the admin panel.
    const staffContext = await browser.newContext()
    const desk = await staffContext.newPage()
    await adminSignIn(desk, staff)
    await desk.goto(
      `/admin/collections/support-requests/${await newestIdFor('support-requests', learner)}`,
    )
    const reply = desk.getByRole('group', { name: 'Reply' })
    await reply
      .getByLabel('Message')
      .fill('Yes: the weekend batch starts next month. We can move you.')
    await reply.getByRole('button', { name: 'Send', exact: true }).click()
    await expect(desk.getByText('Reply sent. The learner has been emailed.')).toBeVisible()
    await staffContext.close()

    // The learner sees the answer here and by email.
    await page.goto(threadUrl)
    await expect(
      page.getByText('Yes: the weekend batch starts next month.', { exact: false }),
    ).toBeVisible()
    await expect(page.getByText('In progress', { exact: false })).toBeVisible()
    await expect
      .poll(async () => (await mailpitMessages(learner)).map((m) => m.Subject), { timeout: 20_000 })
      .toContain(
        `Re: Can I switch to the weekend batch? (${new URL(threadUrl).pathname.split('/').pop()})`,
      )
  })
})
