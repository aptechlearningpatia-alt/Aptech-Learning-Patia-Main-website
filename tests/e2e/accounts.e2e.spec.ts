import { expect, type Page, test } from '@playwright/test'

import { mailpitLink } from '../helpers/mailpit'
import { createUser, resetUsers, seedSampleCatalog } from './helpers/db'

const run = Date.now()
const PASSWORD = 'correct-horse-battery'

async function register(page: Page, name: string, address: string) {
  await page.goto('/register')
  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Email', { exact: true }).fill(address)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByLabel(/I accept the/).check()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText(`Check your inbox at ${address}.`, { exact: false })).toBeVisible()
}

async function signIn(page: Page, address: string, password = PASSWORD) {
  await page.getByLabel('Email', { exact: true }).fill(address)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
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
    await page.goto('/account')
    await expect(page).toHaveURL(/\/login\?next=%2Faccount$/)
  })

  test('register → confirm by email → sign in → edit profile → sign out', async ({ page }) => {
    const address = `asha.${run}@e2e.test`
    await register(page, 'Asha Verma', address)

    const verify = await linkIn(address, '/verify-email?token=')
    await page.goto(new URL(verify!).pathname + new URL(verify!).search)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Email confirmed')

    await page.getByRole('link', { name: 'Sign in' }).last().click()
    await signIn(page, address)
    // Students land on My learning; the profile is one tab away.
    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('My learning')
    await page.getByRole('link', { name: 'Profile and emails' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('My account')

    await page.getByLabel('Your timezone').selectOption('America/New_York')
    await page.getByLabel('Class reminders').uncheck()
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Your timezone')).toHaveValue('America/New_York')
    await expect(page.getByLabel('Class reminders')).not.toBeChecked()

    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('banner').getByRole('link', { name: 'Log in' })).toBeVisible()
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
    await page.getByRole('button', { name: 'Save and sign in' }).click()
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
    await expect(page.getByRole('heading', { level: 1, name: 'My learning' })).toBeVisible()
  })

  test('sign in with Google (local mock provider)', async ({ page }) => {
    const address = `google.${run}@e2e.test`
    await page.goto('/login?next=/courses')
    await page.getByRole('link', { name: 'Continue with Google' }).click()
    await expect(page.getByRole('heading', { name: 'Mock Google sign-in' })).toBeVisible()
    await page.getByLabel('Email').fill(address)
    await page.getByLabel('Name').fill('Gita Google')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL(/\/courses$/)
    await page.goto('/account')
    await expect(page.getByRole('main').getByText(address)).toBeVisible()
  })
})
