import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

/**
 * Waits until the page's entrance animations and transitions are over, so axe
 * measures the settled page. Scroll-driven animations follow scrolling and
 * endless ones (the home page's moving programme list) never finish, so they
 * are skipped; one that is cancelled or replaced midway (a button's hover
 * transition when it turns disabled) counts as over.
 */
export async function settle(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(
          (a) => a.timeline === document.timeline && a.effect?.getTiming().iterations !== Infinity,
        )
        .map((a) => a.finished.catch(() => undefined)),
    ),
  )
}

/** WCAG 2.2 AA (axe-core): fails on any serious or critical violation on the current page. */
export async function expectAccessible(page: Page): Promise<void> {
  // Measure the settled page, not mid-way through an entrance fade.
  await settle(page)
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    // The Next.js dev-tools badge is injected in development only.
    .exclude('nextjs-portal')
    .analyze()
  expect(
    violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map(
        (v) =>
          `${page.url()}: ${v.id} — ${v.nodes
            .map((n) => n.target.join(' '))
            .slice(0, 3)
            .join(' | ')}`,
      ),
  ).toEqual([])
}
