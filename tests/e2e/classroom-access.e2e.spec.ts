import { expect, type Page, test } from '@playwright/test'

import {
  classroomFor,
  createTeachingFixture,
  createUser,
  firstSession,
  resetUsers,
} from './helpers/db'

/** M12/M15: the class link and materials only ever reach enrolled learners, and only at the right time. */
const run = Date.now()
const PASSWORD = 'correct-horse-battery'
const emails = {
  instructor: `ivy.${run}@e2e.test`,
  learner: `leo.${run}@e2e.test`,
  staff: `sue.${run}@e2e.test`,
}
const stranger = `stray.${run}@e2e.test`
const ROOM = 'https://meet.example.test/chk-a-room'
const SLIDES = 'https://slides.example.test/week-1'
// Browsers send fetch metadata; Payload only honours the session cookie with it.
const sameOrigin = { 'Sec-Fetch-Site': 'same-origin' }

async function signIn(page: Page, email: string) {
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/login'))
}

const location = async (page: Page, path: string) => {
  const response = await page.request.get(path, { headers: sameOrigin, maxRedirects: 0 })
  return { status: response.status(), location: response.headers()['location'] ?? '' }
}

test.describe.serial('classroom access', () => {
  let sessionId: number
  let materialId: number

  test.beforeAll(async () => {
    await resetUsers()
    await createUser({
      email: `admin.${run}@e2e.test`,
      name: 'Admin',
      role: 'admin',
      password: PASSWORD,
    })
    await createTeachingFixture(emails, PASSWORD)
    await createUser({
      email: stranger,
      name: 'Stray',
      role: 'student',
      password: PASSWORD,
      verified: true,
    })
    sessionId = await firstSession('CHK-A')
    materialId = await classroomFor('CHK-A', ROOM, SLIDES)
  })

  test('visitors are sent to sign in; other learners get nothing', async ({ page }) => {
    expect((await location(page, `/dashboard/join/${sessionId}`)).location).toMatch(
      /\/login\?next=/,
    )
    await signIn(page, stranger)
    expect((await location(page, `/dashboard/join/${sessionId}`)).status).toBe(404)
    expect((await location(page, `/dashboard/materials/${materialId}`)).status).toBe(404)
  })

  test('an enrolled learner opens materials, but the class only from 30 minutes before', async ({
    page,
  }) => {
    await signIn(page, emails.learner)
    expect(await location(page, `/dashboard/materials/${materialId}`)).toEqual({
      status: 303,
      location: SLIDES,
    })

    await page.goto(`/dashboard/join/${sessionId}`)
    await expect(page).toHaveURL(/\/dashboard\?join=not_yet$/)
    await expect(page.getByText('That class hasn’t opened yet.', { exact: false })).toBeVisible()

    await firstSession('CHK-A', 20)
    expect(await location(page, `/dashboard/join/${sessionId}`)).toEqual({
      status: 303,
      location: ROOM,
    })
    await page.goto('/dashboard')
    await expect(page.getByRole('link', { name: 'Join class' }).first()).toBeVisible()
    // The link itself never appears in the page.
    expect(await page.content()).not.toContain(ROOM)
  })

  test('the batch’s instructor can start the class from Teaching', async ({ page }) => {
    await signIn(page, emails.instructor)
    await page.goto('/teach/chk-a')
    await expect(page.getByRole('link', { name: 'Start class' })).toBeVisible()
    expect(await location(page, `/dashboard/join/${sessionId}`)).toEqual({
      status: 303,
      location: ROOM,
    })
  })
})
