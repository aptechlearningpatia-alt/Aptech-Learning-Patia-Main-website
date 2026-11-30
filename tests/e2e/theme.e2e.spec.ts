import { expect, type Page, test } from '@playwright/test'

/** The page background (--paper) in each theme. */
const LIGHT = 'rgb(245, 245, 242)'
const DARK = 'rgb(10, 10, 10)'

const body = (page: Page) => page.locator('body')

test.describe('light and dark theme', () => {
  test.describe('on a device set to dark', () => {
    test.use({ colorScheme: 'dark' })

    test('a first visit follows the system, and the switch offers the light theme', async ({
      page,
    }) => {
      await page.goto('/')
      await expect(page.locator('html')).not.toHaveAttribute('data-theme')
      await expect(body(page)).toHaveCSS('background-color', DARK)
      await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible()
    })
  })

  test('the choice survives reloads and page changes, even against the system', async ({
    page,
    context,
  }) => {
    await page.goto('/')
    await expect(body(page)).toHaveCSS('background-color', LIGHT)

    await page.getByRole('button', { name: 'Switch to dark mode' }).click()
    await expect(body(page)).toHaveCSS('background-color', DARK)
    const stored = (await context.cookies()).find((cookie) => cookie.name === 'theme')
    expect(stored?.value).toBe('dark')
    expect(stored!.expires - Date.now() / 1000).toBeGreaterThan(360 * 24 * 3600)

    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(body(page)).toHaveCSS('background-color', DARK)

    // Moving to another page inside the site keeps it.
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Programmes', exact: true })
      .click()
    await expect(page).toHaveURL(/\/programmes$/)
    await expect(body(page)).toHaveCSS('background-color', DARK)

    // Back to light: remembered too, even when the device is set to dark.
    await page.getByRole('button', { name: 'Switch to light mode' }).click()
    await expect(body(page)).toHaveCSS('background-color', LIGHT)
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.reload()
    await expect(body(page)).toHaveCSS('background-color', LIGHT)
  })

  test.describe('before any script runs', () => {
    // With JavaScript off, only the HTML and CSS as sent decide the theme, so
    // what shows here is what the first paint shows: no flash of the other one.
    test.use({ javaScriptEnabled: false })

    test('a stored choice is already in the page as sent', async ({ page, context, baseURL }) => {
      await context.addCookies([{ name: 'theme', value: 'dark', url: baseURL! }])
      await page.goto('/programmes')
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      await expect(body(page)).toHaveCSS('background-color', DARK)
      await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible()
    })

    test('without a choice the system setting applies', async ({ page }) => {
      await page.emulateMedia({ colorScheme: 'dark' })
      await page.goto('/programmes')
      await expect(body(page)).toHaveCSS('background-color', DARK)
      await page.emulateMedia({ colorScheme: 'light' })
      await expect(body(page)).toHaveCSS('background-color', LIGHT)
    })
  })

  test('the page for unknown addresses uses the stored theme too', async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([{ name: 'theme', value: 'dark', url: baseURL! }])
    const response = await page.goto('/no/such/page')
    expect(response?.status()).toBe(404)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText("This page doesn't exist")
    await expect(body(page)).toHaveCSS('background-color', DARK)
  })
})
