import { expect, type Page } from '@playwright/test'

import { instalmentPreview } from '../../../src/modules/catalog/programmes'
import { LEVEL_FEES } from '../../../src/seed/programmes-data'

/**
 * Every bit of text a person or screen reader can get, hidden or not (closed
 * answers, menus, sr-only text, alt text, labels, the title and meta tags), but
 * not scripts: the message catalog and client props travel in them.
 * `outside` leaves out whatever matches that selector (e.g. '#plan').
 */
export function everyText(page: Page, { outside }: { outside?: string } = {}): Promise<string> {
  return page.evaluate((outside) => {
    const body = document.body.cloneNode(true) as HTMLElement
    const drop = ['script', 'style', 'template', 'noscript', ...(outside ? [outside] : [])].join(
      ', ',
    )
    body.querySelectorAll(drop).forEach((node) => node.remove())
    const named = [...document.querySelectorAll('[aria-label], [title], [alt], [placeholder]')]
      .filter((el) => !outside || !el.closest(outside))
      .flatMap((el) =>
        ['aria-label', 'title', 'alt', 'placeholder'].map((a) => el.getAttribute(a) ?? ''),
      )
    const meta = [...document.head.querySelectorAll('meta[content]')].map(
      (m) => m.getAttribute('content') ?? '',
    )
    return [document.title, ...meta, body.textContent ?? '', ...named].join('\n')
  }, outside ?? null)
}

/** Every way the sample fees and their instalments could be written: 34999, 34,999, 11667, 11,667 … */
export const sampleAmounts = (): string[] =>
  Object.values(LEVEL_FEES).flatMap((rupees) =>
    [rupees, instalmentPreview(rupees * 100) / 100].flatMap((n) => [
      String(n),
      new Intl.NumberFormat('en-IN').format(n),
    ]),
  )

/** Fails when the text names a price in any form (₹, Rs/INR, an instalment "× 3", or a sample fee). */
export function expectNoPrice(text: string, where: string): void {
  expect(text, where).not.toContain('₹')
  expect(text, where).not.toMatch(/\b(?:Rs\.?|INR)\s?\d/i)
  expect(text, where).not.toMatch(/×\s?\d/)
  for (const amount of sampleAmounts()) expect(text, where).not.toContain(amount)
}
