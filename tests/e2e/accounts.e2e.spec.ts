import { expect, type Page, test } from '@playwright/test'

import { mailpitLink } from '../helpers/mailpit'
import { expectAccessible } from './helpers/axe'
import { createUser, resetUsers, seedSampleCatalog } from './helpers/db'

const run = Date.now()
const PASSWORD = 'correct-horse-battery'

async function register(page: Page, name: string, address: string) {
  await page.goto('/register')
  const dialog = page.getByRole('dialog', { name: 'Create your account' })
  await dialog.getByLabel('Full name').fill(name)
  await dialog.getByLabel('Email', { exact: true }).fill(address)
  await dialog.getByLabel('Phone').fill('9876543210')
  await dialog.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await dialog.getByRole('button', { name: 'Create account' }).click()
  await expect(dialog.getByRole('heading', { name: 'Check your inbox' })).toBeVisible()
  await expect(dialog.getByText(address)).toBeVisible()
}

async function signIn(page: Page, address: string, password = PASSWORD) {
  await page.getByLabel('Email', { exact: true }).fill(address)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
}

const linkIn = (address: string, path: string) =>
  expect
    .poll(() => mailpitLink(address, path), { timeout: 20_000 })
    .toBeTruthy()
    .then(() => mailpitLink(address, path))

test.describe('student accounts', () => {
  test.beforeAll(async () => {
    await seedSampleCatalog()
    await resetUsers()
    // The first account on a fresh install becomes the admin; make sure that isn't a student.
    await createUser({
      email: `admin.${run}@e2e.test`,
      name: 'Admin',
      role: 'admin',
      password: PASSWORD,
    })
  })

  test('private pages send visitors to sign in and back', async ({ page }) => {
    const address = `back.${run}@e2e.test`
    await createUser({
      email: address,
      name: 'Back',
      role: 'student',
      password: PASSWORD,
      verified: true,
    })
    await page.goto('/account')
    // The log-in dialog opens over the home page; after logging in the visitor is back.
    await expect(page.getByRole('dialog', { name: 'Welcome back' })).toBeVisible()
    await signIn(page, address)
    await expect(page).toHaveURL(/\/account$/)
  })

  test('register → confirm by email → sign in → edit profile → sign out', async ({ page }) => {
    const address = `asha.${run}@e2e.test`
    await register(page, 'Asha Verma', address)

    const verify = await linkIn(address, '/verify-email?token=')
    await page.goto(new URL(verify!).pathname + new URL(verify!).search)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Email confirmed')

    // The confirmation page has the log-in form.
    await signIn(page, address)
    // First log-in: the welcome page with the new student ID, then the dashboard.
    await expect(page).toHaveURL(/\/welcome/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Asha')
    await expect(page.getByText(/^LH\d{2}-\d{5}$/)).toBeVisible()
    await page.getByRole('link', { name: 'Go to my dashboard' }).click()
    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Asha')

    await page.goto('/account')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Profile & student ID')
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Sign out of this device' }).click()
    await expect(page.getByRole('banner').getByRole('link', { name: 'Log in' })).toBeVisible()
    expect((await page.goto('/dashboard'))?.url()).toMatch(/auth=login|\/login/)
  })

  test('an unconfirmed account cannot sign in and can ask for a new link', async ({ page }) => {
    const address = `late.${run}@e2e.test`
    await register(page, 'Late Confirmer', address)
    await page.goto('/login')
    await signIn(page, address)
    await expect(page.getByText('Confirm your email first.', { exact: false })).toBeVisible()
    await page.getByRole('button', { name: 'Send a new confirmation link' }).click()
    await expect(
      page.getByText(`If ${address} has an unconfirmed account`, { exact: false }),
    ).toBeVisible()
  })

  test('a wrong password gets a clear message', async ({ page }) => {
    await page.goto('/login')
    await signIn(page, `nobody.${run}@e2e.test`, 'not-the-password')
    await expect(
      page.getByText("That email and password don't match an account.", { exact: false }),
    ).toBeVisible()
  })

  test('forgot password → email link → new password → signed in', async ({ page }) => {
    const address = `forgot.${run}@e2e.test`
    await createUser({
      email: address,
      name: 'Forgetful',
      role: 'student',
      password: PASSWORD,
      verified: true,
    })
    await page.goto('/forgot-password')
    await page.getByLabel('Email', { exact: true }).fill(address)
    await page.getByRole('button', { name: 'Email me a link' }).click()
    await expect(page.getByText(`If ${address} has an account`, { exact: false })).toBeVisible()

    const reset = await linkIn(address, '/reset-password?token=')
    await page.goto(new URL(reset!).pathname + new URL(reset!).search)
    await page.getByLabel('New password').fill('a-brand-new-password')
    await page.getByRole('button', { name: 'Save and log in' }).click()
    await expect(page).toHaveURL(/\/account\?reset=1$/)
    await expect(page.getByText("Your password is changed and you're signed in.")).toBeVisible()
  })

  test('coming back from another site (Google, an email link) shows you signed in', async ({
    page,
    baseURL,
  }) => {
    const address = `away.${run}@e2e.test`
    await createUser({
      email: address,
      name: 'Away',
      role: 'student',
      password: PASSWORD,
      verified: true,
    })
    await page.goto('/login')
    await signIn(page, address)
    await page.waitForURL('**/dashboard')
    // A page on another site that links back here, like Google's redirect or an email.
    await page.route('http://elsewhere.test/', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<a href="${baseURL}/dashboard">Open my learning</a>`,
      }),
    )
    await page.goto('http://elsewhere.test/')
    await page.getByRole('link', { name: 'Open my learning' }).click()
    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByRole('heading', { level: 1, name: /^Welcome/ })).toBeVisible()
  })

  test('sign in with Google (local mock provider)', async ({ page }) => {
    const address = `google.${run}@e2e.test`
    await page.goto('/login?next=/programmes')
    await page.getByRole('link', { name: 'Continue with Google' }).click()
    await expect(page.getByRole('heading', { name: 'Mock Google sign-in' })).toBeVisible()
    await page.getByLabel('Email').fill(address)
    await page.getByLabel('Name').fill('Gita Google')
    await page.getByRole('button', { name: 'Continue' }).click()
    // A new Google account sees its student ID first, then carries on where it was going.
    await expect(page).toHaveURL(/\/welcome\?next=%2Fprogrammes$/)
    await page.getByRole('link', { name: 'Continue where you left off' }).click()
    await expect(page).toHaveURL(/\/programmes$/)
    await page.goto('/account')
    await expect(page.getByRole('main').getByText(address)).toBeVisible()
  })
})
