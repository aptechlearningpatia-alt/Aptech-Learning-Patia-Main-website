import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

import {
  MOCK_SIGNATURE_HEADER,
  mockEvent,
  mockOrderFromToken,
  signMockWebhook,
} from '../../src/modules/payments/mock-provider'
import { mailpitMessages } from '../helpers/mailpit'
import {
  countAnalyticsEvents,
  createCheckoutFixture,
  createUser,
  holdSeatForSomeoneElse,
  moneyRecordsFor,
  resetUsers,
  seedSampleContent,
} from './helpers/db'

/** M10: enroll in a batch and pay through the local mock gateway. */
const run = Date.now()
const PASSWORD = 'correct-horse-battery'
let slug: string

async function newStudent(page: Page, who: string): Promise<string> {
  const email = `${who}.${run}@e2e.test`
  await createUser({ email, name: who, role: 'student', password: PASSWORD, verified: true })
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  return email
}

/** From the batch page to the mock gateway. */
async function checkoutTo(page: Page, code: string, { applyCode }: { applyCode?: string } = {}) {
  await page.goto(`/courses/${slug}/batches/${code.toLowerCase()}`)
  await page.getByRole('link', { name: 'Enroll', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Enroll in Checkout Course')
  await page.getByLabel('Phone number').fill('+91 98765 43210')
  if (applyCode) {
    await page.getByLabel('Have a code? Enter it here').fill(applyCode)
    await page.getByRole('button', { name: 'Apply' }).click()
    await expect(page.getByText(`Code ${applyCode} applied.`)).toBeVisible()
  }
  await page.getByLabel(/I agree to the Terms of use/).check()
  await page.getByRole('button', { name: /^Pay ₹/ }).click()
  await expect(page.getByRole('heading', { name: 'Mock payment gateway' })).toBeVisible()
}

const gateway = (page: Page, outcome: 'Succeed' | 'Fail' | 'Leave pending') =>
  page.getByRole('button', { name: outcome }).click()

test.describe('checkout', () => {
  test.beforeAll(async () => {
    await resetUsers()
    await createUser({
      email: `admin.${run}@e2e.test`,
      name: 'Admin',
      role: 'admin',
      password: PASSWORD,
    })
    await seedSampleContent()
    ;({ slug } = await createCheckoutFixture())
  })

  test('enroll with a code, pay, get the receipt by email', async ({ page }) => {
    const email = await newStudent(page, 'asha')
    const started = await countAnalyticsEvents('enroll_started')
    await page.goto(`/courses/${slug}/batches/chk-a`)
    await page.getByRole('link', { name: 'Enroll', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Order summary' })).toContainText('₹12,000')

    await page.getByLabel('Have a code? Enter it here').fill('nope')
    await page.getByRole('button', { name: 'Apply' }).click()
    await expect(page.getByText('That code can’t be used. Check the spelling.')).toBeVisible()

    await page.getByLabel('Have a code? Enter it here').fill('welcome10')
    await page.getByRole('button', { name: 'Apply' }).click()
    await expect(page.getByText('Code WELCOME10 applied.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Pay ₹10,800' })).toBeVisible()

    // Consent is required.
    await page.getByLabel('Phone number').fill('+91 98765 43210')
    await page.getByRole('button', { name: 'Pay ₹10,800' }).click()
    await expect(page.getByText('Accept the terms and refund policy to continue.')).toBeVisible()
    await page.getByLabel(/I agree to the Terms of use/).check()
    await page.getByRole('button', { name: 'Pay ₹10,800' }).click()

    await expect(page.getByRole('heading', { name: 'Mock payment gateway' })).toBeVisible()
    await expect(page.getByText('₹10,800')).toBeVisible()
    await gateway(page, 'Succeed')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You’re enrolled')
    await expect(page.getByText(/^Enrollment LH-\d{4}-\d{6}$/)).toBeVisible()

    const receipt = await page.getByRole('link', { name: 'Download receipt' }).getAttribute('href')
    // Browsers send fetch metadata; Payload only honours the session cookie with it.
    const pdf = await page.request.get(receipt!, { headers: { 'Sec-Fetch-Site': 'same-origin' } })
    expect(pdf.headers()['content-type']).toBe('application/pdf')
    expect((await pdf.body()).subarray(0, 4).toString()).toBe('%PDF')

    await expect
      .poll(async () => (await mailpitMessages(email, { withAttachments: true }))[0], {
        timeout: 20_000,
      })
      .toMatchObject({
        Subject: 'You’re enrolled: Checkout Course',
        Attachments: [{ ContentType: 'application/pdf' }],
      })
    expect(await moneyRecordsFor(email)).toEqual({
      enrollments: ['confirmed'],
      payments: ['succeeded'],
    })
    await expect.poll(() => countAnalyticsEvents('enroll_started')).toBe(started + 1)
    await expect.poll(() => countAnalyticsEvents('payment_succeeded')).toBeGreaterThan(0)

    // Coming back to checkout goes straight to the enrollment.
    await page.goto(`/courses/${slug}/batches/chk-a/enroll`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You’re enrolled')
  })

  test('a failed payment can be retried', async ({ page }) => {
    const email = await newStudent(page, 'ravi')
    await checkoutTo(page, 'CHK-A')
    await gateway(page, 'Fail')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Payment didn’t go through')
    await expect(page.getByText('Your bank said: Declined by the bank (mock)')).toBeVisible()
    await expect
      .poll(async () => (await mailpitMessages(email)).map((m) => m.Subject), { timeout: 20_000 })
      .toContain('Your payment for Checkout Course didn’t go through')

    await page.getByRole('button', { name: 'Try again' }).click()
    await gateway(page, 'Succeed')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You’re enrolled')
    expect(await moneyRecordsFor(email)).toEqual({
      enrollments: ['confirmed'],
      payments: ['failed', 'succeeded'],
    })
  })

  test('a pending payment confirms when the bank settles it later', async ({ page }) => {
    const email = await newStudent(page, 'meera')
    await checkoutTo(page, 'CHK-A')
    const gatewayUrl = page.url()
    await gateway(page, 'Leave pending')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Waiting for your bank')

    // The bank settles: the gateway sends a success for the same order.
    await page.goto(gatewayUrl)
    await gateway(page, 'Succeed')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You’re enrolled')
    expect(await moneyRecordsFor(email)).toEqual({
      enrollments: ['confirmed'],
      payments: ['succeeded'],
    })
  })

  test('a repeated webhook creates no duplicate payment or enrollment', async ({
    page,
    request,
  }) => {
    const email = await newStudent(page, 'kabir')
    await checkoutTo(page, 'CHK-A')
    const order = mockOrderFromToken(new URL(page.url()).searchParams.get('order'))!
    const body = JSON.stringify(mockEvent(order, 'succeeded'))
    const deliver = () =>
      request.post('/payments/webhook/mock', {
        headers: {
          'Content-Type': 'application/json',
          [MOCK_SIGNATURE_HEADER]: signMockWebhook(body),
        },
        data: body,
      })
    const outcomes = []
    for (let i = 0; i < 3; i++) {
      const response = await deliver()
      expect(response.status()).toBe(200)
      outcomes.push((await response.json()).outcome)
    }
    expect(outcomes).toEqual(['applied', 'duplicate', 'duplicate'])

    // A forged webhook is refused.
    const forged = await request.post('/payments/webhook/mock', {
      headers: { 'Content-Type': 'application/json', [MOCK_SIGNATURE_HEADER]: 't=1,v1=bad' },
      data: body,
    })
    expect(forged.status()).toBe(401)

    await page.goto(new URL(order.returnUrl).pathname)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You’re enrolled')
    expect(await moneyRecordsFor(email)).toEqual({
      enrollments: ['confirmed'],
      payments: ['succeeded'],
    })
  })

  test('if the batch fills mid-checkout the learner is told and offered the waitlist', async ({
    page,
  }) => {
    await newStudent(page, 'zoya')
    await page.goto(`/courses/${slug}/batches/chk-one/enroll`)
    await page.getByLabel('Phone number').fill('+91 98765 43210')
    await page.getByLabel(/I agree to the Terms of use/).check()

    await holdSeatForSomeoneElse('CHK-ONE')
    await page.getByRole('button', { name: /^Pay ₹/ }).click()
    await expect(page.getByText(/This batch filled up while you were checking out/)).toBeVisible()
    await page.getByRole('link', { name: 'Join the waitlist' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Join the waitlist')
  })

  test('nobody else can see an enrollment or its receipt', async ({ page, browser }) => {
    await newStudent(page, 'owner')
    await checkoutTo(page, 'CHK-A')
    await gateway(page, 'Succeed')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You’re enrolled')
    const statusPath = new URL(page.url()).pathname
    const receipt = await page.getByRole('link', { name: 'Download receipt' }).getAttribute('href')

    const context = await browser.newContext()
    const other = await context.newPage()
    await newStudent(other, 'nosy')
    await other.goto(statusPath)
    await expect(other.getByRole('heading', { level: 1 })).toHaveText("This page doesn't exist")
    expect(
      (
        await other.request.get(receipt!, { headers: { 'Sec-Fetch-Site': 'same-origin' } })
      ).status(),
    ).toBe(404)
    await context.close()
  })

  test('checkout pages pass accessibility checks', async ({ page }) => {
    await newStudent(page, 'axe')
    const check = async () => {
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .exclude('nextjs-portal')
        .analyze()
      expect(
        violations
          .filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`),
      ).toEqual([])
    }
    await page.goto(`/courses/${slug}/batches/chk-a/enroll`)
    await check()
    await page.getByRole('button', { name: /^Pay ₹/ }).click()
    await check() // with inline errors showing
    await page.getByLabel('Phone number').fill('+91 98765 43210')
    await page.getByLabel(/I agree to the Terms of use/).check()
    await page.getByRole('button', { name: /^Pay ₹/ }).click()
    await gateway(page, 'Fail')
    await check()
  })
})
