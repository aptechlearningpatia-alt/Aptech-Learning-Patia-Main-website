import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

import { settle } from './helpers/axe'
import {
  seedSampleCatalog,
  seedSampleContent,
  seedSampleEvaluations,
  seedSampleProgrammes,
} from './helpers/db'

/** WCAG 2.2 AA checks (axe-core) on every kind of public page, in both themes, at desktop and phone widths. */
const PAGES = [
  '/',
  '/courses',
  '/courses?category=intensive&fee=under10k',
  '/courses/python-with-machine-learning',
  '/courses/python-with-machine-learning/batches/pyml-eve-a',
  '/programmes/ai-and-machine-learning',
  '/programmes/cloud-and-devops?level=intermediate&type=weekend',
  '/courses/compare?courses=sql-for-data-analysis,java-programming',
  '/learning-paths',
  '/learning-paths/btech-student',
  '/career-services',
  '/articles',
  '/articles/switching-careers-into-data',
  '/hackathons',
  '/hackathons/clean-the-sales-data',
  '/hackathons/results?q=sales',
  '/career-evaluation',
  '/career-evaluation/ai-ml-readiness',
  '/privacy',
  '/contact?course=sql-for-data-analysis',
  '/book-a-demo',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password?token=x',
  '/verify-email?token=x',
  '/no-such-page',
  '/no/such/page',
]

test.describe('accessibility', () => {
  test.beforeAll(async () => {
    await seedSampleCatalog()
    await seedSampleContent()
    // seedSampleContent() clears every story and article: put the programmes' back for the home page.
    await seedSampleProgrammes()
    await seedSampleEvaluations()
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
        const problems: string[] = []
        for (const path of PAGES) {
          await page.goto(path)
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
        expect(problems).toEqual([])
      })
    }
  }
})
