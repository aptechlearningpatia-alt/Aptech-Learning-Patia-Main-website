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
import { logIn } from './helpers/auth'

/** M11, M26 with office payments (D135): staff enrol in instalments → record the next → refund. */
const run = Date.now()
const PASSWORD = 'correct-horse-battery'
const learner = `ola.${run}@e2e.test`
const staff = `sam.${run}@e2e.test`
// A 1×1 PNG, standing in for a payment screenshot.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

const signIn = (page: Page, email: string) => logIn(page, email, PASSWORD)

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

  test('staff enrol in instalments, record the next one, then refund', async ({
    page,
    browser,
  }) => {
    const deskContext = await browser.newContext()
    const desk = await deskContext.newPage()
    await adminSignIn(desk)

    // Enrol in 3 instalments; the bank transfer recorded now is the first, with its proof.
    await desk.goto('/admin/collections/batches?search=CHK-A')
    await desk.getByRole('link', { name: 'CHK-A' }).first().click()
    const enrol = desk.getByRole('group', { name: 'Enroll a learner who paid offline' })
    await enrol.getByLabel('Learner’s email').fill(learner)
    await enrol.getByLabel('Payment plan').selectOption('instalments')
    await enrol.getByLabel('Method').selectOption('bank_transfer')
    await enrol.getByLabel('Reference', { exact: true }).fill('NEFT-0042')
    await enrol
      .getByLabel('Proof (optional)')
      .setInputFiles({ name: 'proof.png', mimeType: 'image/png', buffer: PNG })
    await enrol.getByRole('button', { name: 'Enroll and record payment' }).click()
    await expect(desk.getByText(/Enrolled \(LH-.*\)\. The learner has been emailed/)).toBeVisible({
      timeout: 20_000,
    })
    expect(await moneyRecordsFor(learner)).toEqual({
      enrollments: ['confirmed'],
      payments: ['succeeded'],
    })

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

    // The learner sees the plan and the first receipt.
    await signIn(page, learner)
    await expect(page.getByRole('link', { name: /^Receipt RC-/ }).first()).toBeVisible()
    await expectAccessible(page)

    // The second instalment, paid at the office.
    const enrolmentPage = `/admin/collections/enrollments/${await newestIdFor('enrollments', learner)}`
    await desk.goto(enrolmentPage)
    const second = desk.getByRole('group', { name: 'Record instalment 2 paid at the office' })
    await second.getByLabel('Method').selectOption('cash')
    await second.getByLabel('Reference', { exact: true }).fill('CASH-2')
    await second.getByRole('button', { name: 'Record instalment 2' }).click()
    await expect(desk.getByText(/receipt RC-/i).first()).toBeVisible({ timeout: 20_000 })
    expect((await moneyRecordsFor(learner)).payments).toEqual(['succeeded', 'succeeded'])

    // Staff start a refund, then approve it.
    await desk.goto(enrolmentPage)
    const start = desk.getByRole('group', { name: 'Start a refund' })
    await start.getByLabel('Reason').fill('Exams moved to the batch dates.')
    await start.getByRole('button', { name: 'Open refund request' }).click()
    await expect(desk.getByText('Refund request opened.', { exact: false })).toBeVisible({
      timeout: 20_000,
    })
    await desk.goto(`/admin/collections/refunds/${await newestIdFor('refunds', learner)}`)
    const approve = desk.getByRole('group', { name: 'Approve and pay back' })
    await approve.getByLabel('Offline reference').fill('NEFT-BACK-7')
    await approve.getByRole('button', { name: 'Approve refund' }).click()
    await expect(desk.getByText('Refund processed. The learner has been emailed.')).toBeVisible({
      timeout: 20_000,
    })
    await deskContext.close()

    expect((await moneyRecordsFor(learner)).enrollments).toEqual(['withdrawn'])
    await expect
      .poll(async () => (await mailpitMessages(learner)).map((m) => m.Subject).join(' | '), {
        timeout: 20_000,
      })
      .toMatch(/Your refund of ₹[\d,]+ is on its way/)
  })
})
