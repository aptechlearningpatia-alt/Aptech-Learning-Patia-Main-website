import { expect, type Page, test } from '@playwright/test'

import { mailpitMessages, mailpitText } from '../helpers/mailpit'
import { expectAccessible } from './helpers/axe'
import {
  countAnalyticsEvents,
  createDemoSlot,
  fillDemoSlot,
  newestInquiryFor,
  resetLeads,
  seedSampleCatalog,
  staffInbox,
} from './helpers/db'

const run = Date.now()
const CALL = 'Get a free 20-minute career call.'
const DONE = 'Thanks — your request is in.'
const callForm = (page: Page) => page.getByRole('form', { name: CALL })

test.describe('lead capture', () => {
  test.beforeAll(async () => {
    await seedSampleCatalog()
    await resetLeads()
  })

  test('a visitor books a demo seat and gets a confirmation email with a calendar invite', async ({
    page,
    request,
  }) => {
    await createDemoSlot({ title: 'E2E open demo', capacity: 5 })
    const email = `booker.${run}@e2e.test`

    // "Come see a class" on the home page leads to demo booking.
    await page.goto('/')
    await page.getByRole('link', { name: 'Come see a class' }).click()
    await expect(page).toHaveURL(/\/book-a-demo$/)
    await page
      .getByRole('radio', { name: /E2E open demo|General demo/ })
      .first()
      .check()
    await page.getByLabel('Your name').fill('Asha Verma')
    await page.getByLabel('Email', { exact: true }).fill(email)
    await page.getByLabel('I agree to be contacted about this request.').check()
    await page.getByRole('button', { name: 'Book my seat' }).click()

    await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible()
    await expect(
      page.getByText(`We've emailed the details and a calendar invite to ${email}.`),
    ).toBeVisible()

    const calendarHref = await page
      .getByRole('link', { name: 'Add to calendar' })
      .getAttribute('href')
    const ics = await request.get(calendarHref!)
    expect(ics.headers()['content-type']).toContain('text/calendar')
    expect(await ics.text()).toContain('SUMMARY:E2E open demo')

    // Sent in the background right after the response.
    await expect
      .poll(async () => (await mailpitMessages(email)).map((m) => m.Subject), { timeout: 20_000 })
      .toEqual([expect.stringMatching(/^Booked: E2E open demo/)])
  })

  test('a full demo slot is shown but cannot be chosen', async ({ page }) => {
    const slotId = await createDemoSlot({ title: 'E2E full demo', capacity: 1, daysAhead: 4 })
    await fillDemoSlot(slotId, 1)
    await page.goto('/book-a-demo')
    const full = page.locator(`input[name="slot"][value="${slotId}"]`)
    await expect(full).toBeDisabled()
    await expect(page.getByText('Full').first()).toBeVisible()
  })

  test('the contact form explains mistakes next to each field and keeps what was typed', async ({
    page,
  }) => {
    await page.goto('/contact')
    await page.getByLabel('Your name').fill('Ravi')
    await page.getByLabel('Email', { exact: true }).fill('not-an-email')
    await page.getByRole('button', { name: 'Send message' }).click()

    await expect(page.locator('form').getByRole('alert')).toHaveText(
      'Check the highlighted fields.',
    )
    await expect(page.getByLabel('Email', { exact: true })).toHaveAttribute('aria-invalid', 'true')
    await expect(
      page.getByText('Enter a valid email address, for example name@example.com.'),
    ).toBeVisible()
    await expect(page.getByText('Please fill this in.')).toBeVisible() // the question
    await expect(page.getByText('Tick this box so we can contact you.')).toBeVisible()
    await expect(page.getByLabel('Your name')).toHaveValue('Ravi')
  })

  test('a callback request needs a phone number', async ({ page }) => {
    await page.goto('/contact')
    await page.getByLabel('Call me back').check()
    await page.getByLabel('Your name').fill('Ravi')
    await page.getByLabel('Email', { exact: true }).fill(`callback.${run}@e2e.test`)
    await page.getByLabel('I agree to be contacted about this request.').check()
    await page.getByRole('button', { name: 'Request a callback' }).click()
    await expect(page.getByText('Enter a phone number so we can call you back.')).toBeVisible()
  })

  test('the contact form works without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false })
    const page = await context.newPage()
    const email = `nojs.${run}@e2e.test`
    await page.goto('/contact?course=sql-for-data-analysis')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Ask about SQL for Data Analysis',
    )
    await page.getByLabel('Your name').fill('No Script')
    await page.getByLabel('Email', { exact: true }).fill(email)
    await page.getByLabel('Your question').fill('Is there a weekday batch?')
    await page.getByLabel('I agree to be contacted about this request.').check()
    await page.getByRole('button', { name: 'Send message' }).click()
    await expect(page.getByRole('heading', { name: 'Message received' })).toBeVisible()
    await context.close()
    await expect
      .poll(async () => (await mailpitMessages(email)).map((m) => m.Subject), { timeout: 20_000 })
      .toEqual(['We got your message about SQL for Data Analysis'])
  })

  test('course and batch buttons open the right form', async ({ page }) => {
    await page.goto('/courses/sql-for-data-analysis')
    await page
      .getByRole('complementary', { name: 'Enrollment summary' })
      .getByRole('link', { name: 'Ask about this course' })
      .click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Ask about SQL for Data Analysis',
    )

    // A closed batch offers the waitlist.
    await page.goto('/courses/data-engineering-with-pyspark')
    await page
      .getByTestId('batch')
      .filter({ hasText: 'Closed' })
      .getByRole('link', { name: 'Join the waitlist' })
      .click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Join the waitlist')
    await expect(page.getByText(/batch SPARK-INT-0/)).toBeVisible()
  })

  test.describe('from New York', () => {
    test.use({ timezoneId: 'America/New_York' })

    test('a visitor asks for a career call: the inquiry keeps their answers, staff are alerted, the visitor gets a confirmation', async ({
      page,
    }) => {
      const name = `Kiran Caller ${run}`
      const email = `caller.${run}@e2e.test`
      const before = await countAnalyticsEvents('inquiry_submitted', '/')
      await page.goto('/')
      const form = callForm(page)
      // Hydrated: the form now knows the visitor's timezone.
      await expect(form.locator('input[name="timezone"]')).toHaveValue('America/New_York')
      await form.getByLabel('Full name').fill(name)
      await form.getByLabel('Email', { exact: true }).fill(email)
      await form.getByLabel('Phone', { exact: true }).fill('+91 98765 43210')
      await form.getByLabel('Current status').selectOption({ label: 'Working in IT' })
      await form.getByLabel('Career interest').selectOption({ label: 'Data Science & Analytics' })
      await form.getByLabel('Preferred time').selectOption({ label: 'Evening' })
      await form.getByLabel('I agree to be contacted about this request.').check()
      await form.getByRole('button', { name: 'Request my call' }).click()

      const done = form.getByRole('status')
      await expect(done).toContainText(DONE)
      await expect(done).toContainText(
        'An advisor will call you at your preferred time and suggest the programme and level that fit you.',
      )
      // The button it replaces is gone, so focus moves to the confirmation.
      await expect(done).toBeFocused()
      await expectAccessible(page)

      expect(await newestInquiryFor(email)).toMatchObject({
        type: 'callback',
        name,
        phone: '+91 98765 43210',
        currentStatus: 'working_it',
        preferredTime: 'evening',
        course: 'data-science-and-analytics',
        timezone: 'America/New_York',
        sourcePage: '/',
        stage: 'new',
        consentText: 'I agree to be contacted about this request. (Privacy policy: /privacy)',
      })

      // Sent in the background right after the response.
      const inbox = await staffInbox()
      const subject = `New callback request: ${name}`
      await expect.poll(() => mailpitText(inbox, subject), { timeout: 20_000 }).not.toBeNull()
      const alert = (await mailpitText(inbox, subject))!
      for (const fact of [
        '+91 98765 43210',
        'Data Science & Analytics',
        'Working in IT',
        'Evening',
        'America/New_York',
      ])
        expect(alert).toContain(fact)
      await expect
        .poll(async () => (await mailpitMessages(email)).map((m) => m.Subject), { timeout: 20_000 })
        .toEqual(['We got your message about Data Science & Analytics'])
      // The funnel counts it as an inquiry from the home page.
      await expect
        .poll(() => countAnalyticsEvents('inquiry_submitted', '/'), { timeout: 15_000 })
        .toBe(before + 1)
    })
  })

  test('the career-call form explains mistakes next to each field and keeps what was typed, in both themes', async ({
    page,
    context,
    baseURL,
  }) => {
    for (const theme of ['light', 'dark'] as const) {
      await context.addCookies([{ name: 'theme', value: theme, url: baseURL! }])
      await page.goto('/')
      const form = callForm(page)
      await form.getByLabel('Full name').fill('Ravi')
      await form.getByLabel('Email', { exact: true }).fill('not-an-email')
      await form.getByLabel('Career interest').selectOption({ label: 'Not sure yet' })
      await form.getByLabel('Preferred time').selectOption({ label: 'Afternoon' })
      // A tampered choice gets its own message (the lists have no blank option, so only tampering can).
      await form.getByLabel('Current status').evaluate((select) => {
        ;(select as HTMLSelectElement).options[0]!.value = 'ceo'
      })
      await form.getByRole('button', { name: 'Request my call' }).click()

      await expect(form.getByRole('alert')).toHaveText('Check the highlighted fields.')
      await expect(form.getByLabel('Email', { exact: true })).toHaveAttribute(
        'aria-invalid',
        'true',
      )
      // The first field with a mistake takes focus (the button was disabled while sending).
      await expect(form.getByLabel('Email', { exact: true })).toBeFocused()
      await expect(
        form.getByText('Enter a valid email address, for example name@example.com.'),
      ).toBeVisible()
      await expect(form.getByText('Enter a phone number so we can call you back.')).toBeVisible()
      await expect(form.getByText('Choose one of the options.')).toBeVisible()
      await expect(form.getByText('Tick this box so we can contact you.')).toBeVisible()
      await expect(form.getByLabel('Full name')).toHaveValue('Ravi')
      await expect(form.getByLabel('Preferred time')).toHaveValue('afternoon')
      // "Not sure yet" (an empty value) stays chosen, not the first programme.
      await expect(form.getByLabel('Career interest')).toHaveValue('')
      await expect(form.getByLabel('Career interest').locator('option:checked')).toHaveText(
        'Not sure yet',
      )
      await expectAccessible(page)
    }
    expect(await newestInquiryFor('not-an-email')).toBeNull()
  })

  test('the career-call form works without JavaScript and opens again at the form', async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false })
    const page = await context.newPage()
    const email = `nojs.call.${run}@e2e.test`
    await page.goto('/')
    const form = callForm(page)
    await form.getByLabel('Full name').fill('No Script')
    await form.getByLabel('Email', { exact: true }).fill(email)
    await form.getByLabel('Phone', { exact: true }).fill('+91 98765 43210')
    await form.getByLabel('I agree to be contacted about this request.').check()
    await form.getByRole('button', { name: 'Request my call' }).click()
    const done = page.getByRole('status').filter({ hasText: DONE })
    await expect(done).toBeVisible()
    await expect(done).toBeInViewport() // the '/#contact' permalink
    await context.close()
    // The board's preselected answers, and no timezone without a script to read it.
    expect(await newestInquiryFor(email)).toMatchObject({
      type: 'callback',
      currentStatus: 'working_professional',
      preferredTime: 'morning',
      course: 'ai-and-machine-learning',
      timezone: null,
      sourcePage: '/',
    })
  })
})
