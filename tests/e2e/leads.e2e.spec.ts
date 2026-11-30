import { expect, type Page, test } from '@playwright/test'

import { programmeHref } from '../../src/modules/catalog/programmes'
import { programmes } from '../../src/seed/programmes-data'
import { mailpitMessages, mailpitText } from '../helpers/mailpit'
import { expectAccessible } from './helpers/axe'
import {
  countAnalyticsEvents,
  newestInquiryFor,
  resetLeads,
  seedSampleCatalog,
  staffInbox,
} from './helpers/db'

/**
 * Lead capture as the site works now (M37, D133, D138): "Talk to Advisor"
 * (the call-back dialog on every page), "Reserve a seat" and the career
 * service slots. Every one saves an inquiry with consent and alerts staff.
 */
const run = Date.now()
const DONE = 'Thanks — your request is in.'
const [ai, data] = programmes.filter((p) => !p.draft)
const advisor = (page: Page) => page.getByRole('dialog', { name: 'Talk to Advisor' })

test.describe('lead capture', () => {
  test.beforeAll(async () => {
    await seedSampleCatalog()
    await resetLeads()
  })

  test.describe('from New York', () => {
    test.use({ timezoneId: 'America/New_York' })

    test('Talk to Advisor saves a call-back with the visitor’s answers, alerts staff and confirms by email', async ({
      page,
    }) => {
      const name = `Kiran Caller ${run}`
      const email = `caller.${run}@e2e.test`
      const before = await countAnalyticsEvents('inquiry_submitted', programmeHref(data!.slug))
      await page.goto(programmeHref(data!.slug))
      await page.waitForLoadState('networkidle') // the dialog opens once the page is interactive
      await page.getByRole('link', { name: 'Talk to Advisor' }).first().click()
      const form = advisor(page)
      // On a course page the course is already picked.
      await expect(form.getByLabel('Course').locator('option:checked')).toHaveText(data!.title)
      await form.getByLabel('Full name').fill(name)
      await form.getByLabel('Phone').fill('+91 98765 43210')
      await form.getByLabel('Email (optional)').fill(email)
      await form.getByRole('checkbox').check()
      await form.getByRole('button', { name: 'Request my call' }).click()

      const done = form.getByRole('status')
      await expect(done).toContainText(DONE)
      await expect(done).toBeFocused()
      await expectAccessible(page)

      expect(await newestInquiryFor(email)).toMatchObject({
        type: 'callback',
        name,
        phone: '+91 98765 43210',
        course: data!.slug,
        timezone: 'America/New_York',
        sourcePage: programmeHref(data!.slug),
        stage: 'new',
      })
      const inbox = await staffInbox()
      const subject = `New callback request: ${name}`
      await expect.poll(() => mailpitText(inbox, subject), { timeout: 20_000 }).not.toBeNull()
      expect(await mailpitText(inbox, subject)).toContain('+91 98765 43210')
      await expect
        .poll(async () => (await mailpitMessages(email)).length, { timeout: 20_000 })
        .toBeGreaterThan(0)
      await expect
        .poll(() => countAnalyticsEvents('inquiry_submitted', programmeHref(data!.slug)), {
          timeout: 15_000,
        })
        .toBe(before + 1)
    })
  })

  test('Talk to Advisor explains mistakes next to each field and keeps what was typed', async ({
    page,
    context,
    baseURL,
  }) => {
    for (const theme of ['light', 'dark'] as const) {
      await context.addCookies([{ name: 'theme', value: theme, url: baseURL! }])
      await page.goto('/')
      await page.getByRole('link', { name: 'Talk to Advisor' }).first().click()
      const form = advisor(page)
      await form.getByLabel('Full name').fill('Ravi')
      await form.getByLabel('Email (optional)').fill('not-an-email')
      await form.getByRole('button', { name: 'Request my call' }).click()

      await expect(form.getByRole('alert')).toHaveText('Check the highlighted fields.')
      await expect(form.getByLabel('Phone')).toHaveAttribute('aria-invalid', 'true')
      await expect(form.getByText('Enter a phone number so we can call you back.')).toBeVisible()
      await expect(
        form.getByText('Enter a valid email address, for example name@example.com.'),
      ).toBeVisible()
      await expect(form.getByText('Tick this box so we can contact you.')).toBeVisible()
      await expect(form.getByLabel('Full name')).toHaveValue('Ravi')
      await expectAccessible(page)
    }
    expect(await newestInquiryFor('not-an-email')).toBeNull()
  })

  test('Talk to Advisor works without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false })
    const page = await context.newPage()
    const email = `nojs.call.${run}@e2e.test`
    // Without a script the link leads to the contact page, set to "Call me back".
    await page.goto('/contact?type=callback')
    await expect(page.getByRole('radio', { name: 'Call me back' })).toBeChecked()
    await page.getByLabel('Your name').fill('No Script')
    await page.getByLabel('Email (optional)').fill(email)
    await page.getByLabel('Phone').fill('+91 98765 43210')
    await page.getByRole('checkbox', { name: /I agree to be contacted/ }).check()
    await page.getByRole('button', { name: 'Request a callback' }).click()
    await expect(page.getByRole('status').first()).toBeVisible()
    await context.close()
    expect(await newestInquiryFor(email)).toMatchObject({ type: 'callback', timezone: null })
  })

  test('Reserve a seat on a course page has that course picked and saves a seat request', async ({
    page,
  }) => {
    const email = `seat.${run}@e2e.test`
    await page.goto(programmeHref(ai!.slug))
    await page.waitForLoadState('networkidle')
    await page.getByRole('main').getByRole('link', { name: 'Reserve a seat' }).first().click()
    const seat = page.getByRole('dialog', { name: 'Reserve a seat' })
    // The course is already chosen: straight to "When do you want to learn?".
    await expect(seat.getByText('Step 2 of 3')).toBeVisible()
    await seat.getByRole('button', { name: 'Weekday', exact: true }).click()
    await seat.getByLabel('Full name').fill('Seat Seeker')
    await seat.getByLabel('Phone').fill('9876543210')
    await seat.getByLabel('Email (optional)').fill(email)
    await seat.getByRole('checkbox').check()
    await seat.getByRole('button', { name: 'Reserve my seat' }).click()
    await expect(page.getByText('Your seat request is in')).toBeVisible()
    await expectAccessible(page)
    expect(await newestInquiryFor(email)).toMatchObject({
      type: 'seat_request',
      course: ai!.slug,
      phone: expect.stringMatching(/9876543210$/),
    })
  })
})
