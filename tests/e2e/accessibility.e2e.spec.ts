import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

import { settle } from './helpers/axe'
import { seedSampleCatalog, seedSampleContent, seedSampleProgrammes } from './helpers/db'

/** WCAG 2.2 AA checks (axe-core) on every kind of public page, in both themes, at desktop and phone widths. */
const PAGES = [
  '/',
  '/programmes',
  '/programmes/ai-and-machine-learning',
  '/programmes/cloud-and-devops?level=intermediate&type=weekend',
  '/programme-finder',
  '/programme-finder?who=working&goal=data-science-and-analytics&experience=some&schedule=weekend',
  '/resources',
  '/articles',
  '/articles?topic=careers',
  '/articles/switching-careers-into-data',
  '/about',
  '/privacy',
  '/contact',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password?token=x',
  '/verify-email?token=x',
  '/no-such-page',
  '/no/such/page',
]

/** Dialogs every public page can open, checked open on the home page. */
const DIALOGS: { open: { role: 'link' | 'button'; name: string }; dialog: string }[] = [
  { open: { role: 'link', name: 'Reserve a seat' }, dialog: 'Reserve a seat' },
  { open: { role: 'link', name: 'Talk to Advisor' }, dialog: 'Talk to Advisor' },
  { open: { role: 'button', name: 'Ask a question' }, dialog: 'Ask a question' },
]

test.describe('accessibility', () => {
  test.beforeAll(async () => {
    await seedSampleCatalog()
    await seedSampleContent()
    // seedSampleContent() clears every story and article: put the programmes' back for the home page.
    await seedSampleProgrammes()
  })

  for (const theme of ['light', 'dark'] as const) {
    for (const viewport of [
      { name: 'desktop', width: 1280, height: 900 },
      { name: 'phone', width: 390, height: 844 },
    ]) {
      test(`no serious or critical violations (${theme} theme, ${viewport.name})`, async ({
        page,
        context,
        baseURL,
      }) => {
        // Every page type in one go; the first run also compiles them in the dev server.
        test.setTimeout(240_000)
        await context.addCookies([{ name: 'theme', value: theme, url: baseURL! }])
        await page.setViewportSize(viewport)
        // Colours are checked as they finally show: scroll-driven fades would otherwise be
        // measured half-way (motion is off for these visitors anyway, D104).
        await page.emulateMedia({ reducedMotion: 'reduce' })
        const problems: string[] = []
        const check = async (path: string) => {
          // Measure the settled page, not mid-way through an entrance fade.
          await settle(page)
          const { violations } = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
            // The Next.js dev-tools badge is injected in development only.
            .exclude('nextjs-portal')
            .analyze()
          for (const v of violations.filter(
            (v) => v.impact === 'serious' || v.impact === 'critical',
          )) {
            problems.push(
              `${path}: ${v.id} (${v.impact}) — ${v.nodes
                .map((n) => n.target.join(' '))
                .slice(0, 3)
                .join(' | ')}`,
            )
          }
        }
        for (const path of PAGES) {
          await page.goto(path)
          await check(path)
        }
        for (const { open, dialog } of DIALOGS) {
          await page.goto('/')
          await page.waitForLoadState('networkidle')
          // Phones show the header's actions in the bottom bar instead: use the one on screen.
          await page
            .getByRole(open.role, { name: open.name, exact: true })
            .filter({ visible: true })
            .first()
            .click()
          await expect(page.getByRole('dialog', { name: dialog })).toBeVisible()
          await check(`/ with "${dialog}" open`)
        }
        expect(problems).toEqual([])
      })
    }
  }
})
