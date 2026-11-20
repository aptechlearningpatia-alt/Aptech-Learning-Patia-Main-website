import { expect, type Page, test } from '@playwright/test'

import { mailpitMessages } from '../helpers/mailpit'
import { expectAccessible } from './helpers/axe'
import {
  createCheckoutFixture,
  createUser,
  moneyRecordsFor,
  newestDocumentFilename,
  newestIdFor,
  resetUsers,
  seedSampleContent,
} from './helpers/db'

/** M11: pay offline → staff record it → learner asks for a refund → staff approve. */
const run = Date.now()
const PASSWORD = 'correct-horse-battery'
const learner = `ola.${run}@e2e.test`
const staff = `sam.${run}@e2e.test`
// A 1×1 PNG, standing in for a payment screenshot.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

async function signIn(page: Page, email: string) {
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/login'))
}

async function adminSignIn(page: Page) {
  await page.goto('/admin/login')
  await page.waitForLoadState('networkidle')
  await page.fill('#field-email', staff)
  await page.fill('#field-password', PASSWORD)
  await page.click('button[type="submit"]')
  await expect(page.locator('span[title="Dashboard"]').first()).toBeVisible({ timeout: 30_000 })
}

test.describe.serial('offline payments and refunds', () => {
  test.beforeAll(async () => {
    await resetUsers()
    await createUser({
      email: `admin.${run}@e2e.test`,
      name: 'Admin',
      role: 'admin',
      password: PASSWORD,
    })
    await createUser({ email: staff, name: 'Sam Staff', role: 'staff', password: PASSWORD })
    await createUser({
      email: learner,
      name: 'Ola Offline',
      role: 'student',
      password: PASSWORD,
      verified: true,
    })
    await seedSampleContent()
    await createCheckoutFixture()
  })

  test('pay offline, staff record it, refund it', async ({ page, browser }) => {
    await signIn(page, learner)
    await page.goto('/courses/checkout-course/batches/chk-a/enroll')
    await page.getByLabel('Phone number').fill('+91 98765 43210')
    await page.getByLabel(/I agree to the Terms of use/).check()
    await page.getByRole('button', { name: 'Pay offline instead' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Your seat is held while you pay',
    )
    await expect(page.getByText(/Put your reference LH-/)).toBeVisible()
    await expectAccessible(page)
    const statusUrl = page.url()
    await expect
      .poll(async () => (await mailpitMessages(learner)).map((m) => m.Subject), { timeout: 20_000 })
      .toEqual([expect.stringMatching(/^How to pay for Checkout Course/)])

    // Staff record the bank transfer with a screenshot.
    const deskContext = await browser.newContext()
    const desk = await deskContext.newPage()
    await adminSignIn(desk)
    await desk.goto(`/admin/collections/enrollments/${await newestIdFor('enrollments', learner)}`)
    const record = desk.getByRole('group', { name: 'Record an offline payment' })
    await record.getByLabel('Method').selectOption('bank_transfer')
    await record.getByLabel('Reference', { exact: true }).fill('NEFT-0042')
    await record
      .getByLabel('Proof (optional)')
      .setInputFiles({ name: 'proof.png', mimeType: 'image/png', buffer: PNG })
    await record.getByRole('button', { name: 'Record payment' }).click()
    await expect(desk.getByText(/Payment recorded \(receipt RC-/)).toBeVisible({ timeout: 20_000 })

    // The proof is private: not reachable through the public media route, nor anonymously.
    const proof = await newestDocumentFilename()
    expect([403, 404]).toContain((await page.request.get(`/api/media/file/${proof}`)).status())
    expect([403, 404]).toContain(
      (await page.request.get(`/api/media/file/..%2Fprivate%2F${proof}`)).status(),
    )
    const anonymous = await browser.newContext()
    expect([403, 404]).toContain(
      (await anonymous.request.get(`/api/documents/file/${proof}`)).status(),
    )
    await anonymous.close()

    await page.goto(statusUrl)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You’re enrolled')
    expect(await moneyRecordsFor(learner)).toEqual({
      enrollments: ['confirmed'],
      payments: ['succeeded'],
    })

    // The learner asks to cancel; three weeks ahead means a full refund.
    await page.getByRole('link', { name: 'Cancel and request a refund' }).click()
    await expect(page.getByText('You’ll get a full refund of ₹12,000.')).toBeVisible()
    await expectAccessible(page)
    await page.getByLabel('Why are you cancelling?').fill('My exams moved to these dates.')
    await page.getByRole('button', { name: 'Request cancellation and refund' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Refund requested')

    // Staff pay it back by bank transfer.
    await desk.goto(`/admin/collections/refunds/${await newestIdFor('refunds', learner)}`)
    const approve = desk.getByRole('group', { name: 'Approve and pay back' })
    await approve.getByLabel('Offline reference').fill('NEFT-BACK-7')
    await approve.getByRole('button', { name: 'Approve refund' }).click()
    await expect(desk.getByText('Refund processed. The learner has been emailed.')).toBeVisible({
      timeout: 20_000,
    })
    await deskContext.close()

    await page.goto(statusUrl)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You’ve left this batch')
    await expect(page.getByText('₹12,000 was refunded to you', { exact: false })).toBeVisible()
    expect(await moneyRecordsFor(learner)).toEqual({
      enrollments: ['withdrawn'],
      payments: ['refunded'],
    })
    await expect
      .poll(async () => (await mailpitMessages(learner)).map((m) => m.Subject), { timeout: 20_000 })
      .toContain('Your refund of ₹12,000 is on its way')
  })
})
