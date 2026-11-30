import { expect, type Page } from '@playwright/test'

/**
 * Logs in through the site's log-in dialog (/login opens it over the home
 * page, D139) and waits for the person's own area: /dashboard, /teach or
 * /admin (or `next`, when the visit asked for one).
 */
export async function logIn(page: Page, email: string, password: string, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : '/login')
  const dialog = page.getByRole('dialog', { name: 'Welcome back' })
  await dialog.getByLabel('Email', { exact: true }).fill(email)
  await dialog.getByLabel('Password', { exact: true }).fill(password)
  await dialog.getByRole('button', { name: 'Log in', exact: true }).click()
  await page.waitForURL((url) => url.pathname !== '/' && !url.pathname.startsWith('/login'))
  await expect(dialog).toBeHidden()
}
