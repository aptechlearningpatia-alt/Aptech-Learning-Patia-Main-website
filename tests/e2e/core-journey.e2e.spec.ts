import { expect, type Page, test } from '@playwright/test'

import { programmes } from '../../src/seed/programmes-data'
import { mailpitLink, mailpitMessages } from '../helpers/mailpit'
import { logIn } from './helpers/auth'
import { expectAccessible } from './helpers/axe'
import {
  createCheckoutFixture,
  createUser,
  newestIdFor,
  newestInquiryFor,
  resetUsers,
  seedSampleProgrammes,
} from './helpers/db'

/**
 * The core journey as the site works now (D135): a visitor reserves a seat
 * (no online payment), creates an account, staff enrol them after the call and
 * record the office payment, the learner finds their class and asks for help,
 * and staff answer.
 */
const cloud = programmes.find((p) => p.slug === 'cloud-and-devops')!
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
    await createCheckoutFixture() // "Checkout Course", batch CHK-A at ₹12,000
    await seedSampleProgrammes()
  })

  test('a visitor reserves a seat, is enrolled by staff, finds their class and gets help', async ({
    page,
    browser,
  }) => {
    // Reserve a seat from the home page: four clicks to a saved lead.
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    await page.getByRole('banner').getByRole('link', { name: 'Reserve a seat' }).click() // 1
    const seat = page.getByRole('dialog', { name: 'Reserve a seat' })
    await seat.getByRole('button', { name: new RegExp(`^${cloud.title}`) }).click() // 2
    await seat.getByRole('button', { name: 'Weekend', exact: true }).click() // 3
    await seat.getByLabel('Full name').fill('Jaya Journey')
    await seat.getByLabel('Phone').fill('9876543210')
    await seat.getByLabel('Email (optional)').fill(learner)
    await seat.getByRole('checkbox').check()
    await seat.getByRole('button', { name: 'Reserve my seat' }).click() // 4
    await expect(page.getByText('Your seat request is in')).toBeVisible()
    await expect
      .poll(async () => (await newestInquiryFor(learner))?.type, { timeout: 20_000 })
      .toBe('seat_request')

    // The advisor calls; the visitor creates an account and confirms it.
    await page.goto('/register')
    const join = page.getByRole('dialog', { name: 'Create your account' })
    await join.getByLabel('Full name').fill('Jaya Journey')
    await join.getByLabel('Email', { exact: true }).fill(learner)
    await join.getByLabel('Phone').fill('9876543210')
    await join.getByLabel('Password', { exact: true }).fill(PASSWORD)
    await join.getByRole('button', { name: 'Create account' }).click()
    await expect(join.getByRole('heading', { name: 'Check your inbox' })).toBeVisible()
    await expect
      .poll(() => mailpitLink(learner, '/verify-email?token='), { timeout: 20_000 })
      .toBeTruthy()
    const verify = new URL((await mailpitLink(learner, '/verify-email?token='))!)
    await page.goto(verify.pathname + verify.search)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Email confirmed')

    // Staff enrol them in the batch and record the payment taken at the office.
    const deskContext = await browser.newContext()
    const desk = await deskContext.newPage()
    await adminSignIn(desk, staff)
    await desk.goto('/admin/collections/batches?search=CHK-A')
    await desk.getByRole('link', { name: 'CHK-A' }).first().click()
    const enrol = desk.getByRole('group', { name: 'Enroll a learner who paid offline' })
    await enrol.getByLabel('Learner’s email').fill(learner)
    await enrol.getByLabel('Method').selectOption('upi_direct')
    await enrol.getByLabel('Reference', { exact: true }).fill('UPI-4471')
    await enrol.getByRole('button', { name: 'Enroll and record payment' }).click()
    await expect(desk.getByText(/Enrolled \(LH-.*\)\. The learner has been emailed/)).toBeVisible({
      timeout: 20_000,
    })

    // The learner logs in and finds their class and receipt.
    await logIn(page, learner, PASSWORD)
    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByText('Checkout Course').first()).toBeVisible()
    await expect(page.getByRole('link', { name: /^Receipt RC-/ }).first()).toBeVisible()
    await expectAccessible(page)
    await expect
      .poll(async () => (await mailpitMessages(learner)).map((m) => m.Subject).join(' | '), {
        timeout: 20_000,
      })
      .toMatch(/You’re enrolled: Checkout Course/)

    // Ask for help.
    await page.goto('/support')
    await page.getByRole('link', { name: 'Ask for help' }).first().click()
    await page.getByLabel('What is it about?').selectOption('classes')
    await page.getByLabel('Subject', { exact: true }).fill('Can I switch to the weekend batch?')
    await page.getByLabel('Your message').fill('My office hours changed. Is there a weekend batch?')
    await page.getByRole('button', { name: 'Send request' }).click()
    await expect(page.getByText('Request sent.', { exact: false })).toBeVisible()
    await expectAccessible(page)
    const threadUrl = page.url()

    // Staff answer from the admin panel.
    await desk.goto(
      `/admin/collections/support-requests/${await newestIdFor('support-requests', learner)}`,
    )
    const reply = desk.getByRole('group', { name: 'Reply' })
    await reply.getByLabel('Message').fill('Yes: the weekend batch starts next month.')
    await reply.getByRole('button', { name: 'Send', exact: true }).click()
    await expect(desk.getByText('Reply sent. The learner has been emailed.')).toBeVisible()
    await deskContext.close()

    // The learner sees the answer.
    await page.goto(threadUrl)
    await expect(
      page.getByText('Yes: the weekend batch starts next month.', { exact: false }),
    ).toBeVisible()
  })
})
