import { expect, test } from '@playwright/test'

import { createUser, resetLeads, resetUsers, seedSampleCatalog } from './helpers/db'

/**
 * R0 exit: staff publish a course, a batch and a demo slot; a visitor finds the
 * course, books the demo and sends a question; staff see both in the admin.
 */
const PASSWORD = 'Test-password-123!'
const staff = { email: 'staff@walkthrough.test', name: 'Sam Staff', role: 'staff' as const }
const run = Date.now()
const title = `Rust for Beginners ${run}`

test('R0 walkthrough: publish → discover → book a demo → ask → staff follow-up', async ({
  page,
}) => {
  await seedSampleCatalog()
  await resetLeads()
  await resetUsers()
  await createUser({ ...staff, password: PASSWORD })

  // Setup calls use a token (cookie-authenticated API calls must come from an allowed origin — CSRF protection).
  const login = await page.request.post('/api/users/login', {
    data: { email: staff.email, password: PASSWORD },
  })
  const auth = { Authorization: `JWT ${(await login.json()).token}` }

  // The API login also set the session cookie, so the admin panel opens signed in.
  await page.goto('/admin')
  await expect(page.locator('span[title="Dashboard"]').first()).toBeVisible({ timeout: 30_000 })

  const categories = await (
    await page.request.get('/api/categories?where[kind][equals]=short_term', { headers: auth })
  ).json()
  const subjects = await (
    await page.request.get('/api/subjects?where[slug][equals]=programming-foundations', {
      headers: auth,
    })
  ).json()
  const course = await page.request.post('/api/courses', {
    headers: auth,
    data: {
      title,
      overview: 'Systems programming with a friendly compiler.',
      category: categories.docs[0].id,
      subject: subjects.docs[0].id,
      level: 'beginner',
      audiences: ['college_students'],
      outcomes: [{ item: 'Write safe Rust programs' }],
      teachingHours: 20,
      durationWeeks: 5,
      language: 'english',
      deliveryMode: 'live_online',
      certificate: { type: 'institute_completion' },
      _status: 'published',
    },
  })
  expect(course.status()).toBe(201)
  const courseDoc = (await course.json()).doc
  const batch = await page.request.post('/api/batches', {
    headers: auth,
    data: {
      course: courseDoc.id,
      code: `RUST-${run}`.slice(0, 20),
      status: 'open',
      startDate: '2026-12-07',
      endDate: '2027-01-08',
      weekdays: ['mon', 'wed'],
      startTime: '19:00',
      durationMinutes: 90,
      timezone: 'Asia/Kolkata',
      capacity: 25,
      feeRupees: 9999,
    },
  })
  expect(batch.status()).toBe(201)
  const slot = await page.request.post('/api/demo-slots', {
    headers: auth,
    data: {
      title: 'Rust demo',
      course: courseDoc.id,
      startsAt: new Date(Date.now() + 2 * 24 * 3600_000).toISOString(),
      durationMinutes: 45,
      timezone: 'Asia/Kolkata',
      capacity: 10,
      status: 'scheduled',
    },
  })
  expect(slot.status()).toBe(201)

  // A visitor (no session) finds the course by searching.
  const visitor = await page.context().browser()!.newContext()
  const v = await visitor.newPage()
  await v.goto('/courses')
  await v.getByRole('searchbox', { name: 'Search courses' }).fill('rust')
  await v.getByRole('button', { name: 'Search' }).click()
  await v.getByRole('link', { name: title, exact: true }).click()
  await expect(v.getByRole('heading', { level: 1 })).toHaveText(title)
  await expect(v.getByTestId('batch')).toContainText('₹9,999')

  // …books the demo…
  await v.goto('/book-a-demo')
  await v.getByRole('radio', { name: new RegExp(title) }).check()
  await v.getByLabel('Your name').fill('Visitor Vee')
  await v.getByLabel('Email', { exact: true }).fill(`vee.${run}@e2e.test`)
  await v.getByLabel(/I agree to be contacted/).check()
  await v.getByRole('button', { name: 'Book my seat' }).click()
  await expect(v.getByRole('heading', { name: "You're booked" })).toBeVisible()

  // …and asks a question from the course page.
  await v.goto(`/courses/${courseDoc.slug}`)
  await v
    .getByRole('complementary', { name: 'Enrollment summary' })
    .getByRole('link', { name: 'Ask about this course' })
    .click()
  await v.getByLabel('Your name').fill('Visitor Vee')
  await v.getByLabel('Email', { exact: true }).fill(`vee.${run}@e2e.test`)
  await v.getByLabel('Your question').fill('Do I need a powerful laptop?')
  await v.getByLabel(/I agree to be contacted/).check()
  await v.getByRole('button', { name: 'Send message' }).click()
  await expect(v.getByRole('heading', { name: 'Message received' })).toBeVisible()
  await visitor.close()

  // Staff see both in the admin panel.
  await page.goto('/admin/collections/inquiries')
  await expect(page.getByText('Visitor Vee').first()).toBeVisible({ timeout: 30_000 })
  await page.goto('/admin/collections/demo-bookings')
  await expect(page.getByText('Visitor Vee').first()).toBeVisible({ timeout: 30_000 })
})
