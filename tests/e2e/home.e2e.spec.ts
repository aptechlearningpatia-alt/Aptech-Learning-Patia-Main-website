import { expect, type Page, test } from '@playwright/test'

import { addDays, DEFAULT_TIMEZONE, todayIn } from '../../src/lib/time'
import { instalmentPreview, programmeHref } from '../../src/modules/catalog/programmes'
import {
  BATCH_PATTERNS,
  careerArticles,
  learnerStories,
  LEVEL_FEES,
  mentors,
  programmes,
} from '../../src/seed/programmes-data'
import { expectAccessible } from './helpers/axe'
import { createCatalogFixture, seedSampleCatalog, updateSiteSettings } from './helpers/db'
import { everyText } from './helpers/text'

/** M21: the home page from the "Homepage" board, built from the live programme data. */
const CALL = 'Get a free 20-minute career call.'
const COMMUNITY = 'https://chat.whatsapp.com/E2ECommunityInvite'
const ASSISTANT = 'Programme Assistant · demo'
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The programme card whose heading is this title. */
const card = (page: Page, title: string) =>
  page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { level: 3, name: title, exact: true }) })

test.describe('home page', () => {
  test.beforeAll(async () => {
    await seedSampleCatalog() // includes the programmes
    await updateSiteSettings({ whatsappCommunityUrl: null })
  })

  test.afterAll(async () => {
    await updateSiteSettings({ whatsappCommunityUrl: null })
  })

  test.describe('on a 360px phone', () => {
    test.use({ viewport: { width: 360, height: 740 } })

    test('every programme is reachable from home in two clicks or fewer', async ({ page }) => {
      for (const p of programmes) {
        await page.goto('/')
        await page
          .getByRole('main')
          .getByRole('link', { name: /^Explore program/i })
          .click() // 1: down to the programme cards
        await expect(page).toHaveURL(/#programmes$/)
        await expect(
          page.getByRole('heading', { level: 2, name: /One clear path each/ }),
        ).toBeInViewport()
        await card(page, p.title)
          .getByRole('link', { name: /^View programme/ })
          .click() // 2
        await expect(page).toHaveURL(new RegExp(`${programmeHref(p.slug)}$`))
        // The programme page's h1 is its headline.
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(p.headline)
        await expect(page).toHaveTitle(new RegExp(escape(p.title)))
      }
    })

    test('the moving programme list links to every programme once', async ({ page }) => {
      // Read the links rather than click them: the list keeps moving.
      await page.goto('/')
      const hrefs = await page
        .getByRole('list', { name: 'Our programmes' })
        .getByRole('link')
        .evaluateAll((links) => links.map((a) => a.getAttribute('href')))
      // The copy that makes the loop seamless is hidden, so it isn't counted.
      expect(hrefs.sort()).toEqual(programmes.map((p) => programmeHref(p.slug)).sort())
    })
  })

  test('no price anywhere on the home page', async ({ page, context, baseURL }) => {
    // 34999, 34,999 and its instalment 11667, 11,667 … 64,999 and 21,667.
    const amounts = Object.values(LEVEL_FEES).flatMap((rupees) =>
      [rupees, instalmentPreview(rupees * 100) / 100].flatMap((n) => [
        String(n),
        new Intl.NumberFormat('en-IN').format(n),
      ]),
    )
    for (const theme of ['light', 'dark'] as const) {
      await context.addCookies([{ name: 'theme', value: theme, url: baseURL! }])
      for (const width of [1280, 360]) {
        await page.setViewportSize({ width, height: 900 })
        await page.goto('/')
        const where = `${theme} theme, ${width}px`
        const all = await everyText(page)
        expect(all, where).not.toContain('₹')
        expect(all, where).not.toMatch(/\b(?:Rs\.?|INR)\s?\d/i)
        expect(all, where).not.toMatch(/\d{1,3}(?:,\d{2})*,\d{3}\b/) // 34,999 · 1,00,000 · 10,000
        expect(all, where).not.toMatch(/×\s?\d/)
        for (const amount of amounts) expect(all, where).not.toContain(amount)
        expect(await page.locator('body').innerText(), where).not.toMatch(
          /^\s*(?:Fees?|Prices?|From)\s*$/im,
        )
        for (const ld of await page.locator('script[type="application/ld+json"]').allTextContents())
          expect(ld, where).not.toMatch(/"(?:offers|price|lowPrice|highPrice|priceCurrency)"/)
        // No fee data in what the page hands its client components either.
        expect(await page.content(), where).not.toMatch(/feePaise|feeRupees/)
      }
    }
  })

  test('every section shows the live programme data', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      /Pick a skill\.\s*Build real stuff\.\s*Grow your career\./,
    )
    for (const name of [
      'We help you choose a tech career, learn it by doing, and prepare for your next role.',
      'Four careers. One clear path each.',
      'Practise the real work.',
      'See exactly how you get there.',
      'Learn from people who do the job.',
      'Support starts in week one — not the last week.',
      'Real career moves, not generic praise.',
      'Know the market before you choose.',
      CALL,
      'Pick a time that fits your week.',
      'Good questions',
    ])
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible()

    // App code that loads the CMS editor or the message catalog is imported here, in the
    // worker: imported at the top of this file it stalled Playwright's runner after global setup.
    const format = (await import('../../src/i18n/format')).createFormat('en')
    const { firstSampleStart } = await import('../../src/seed/programmes')

    // Hero: the next programme batch (the older courses' batches don't count).
    const weekdayStart = firstSampleStart(todayIn(DEFAULT_TIMEZONE))
    await expect(page.getByText(/^Next batch starts/)).toContainText(format.date(weekdayStart))

    // Programme cards, in order, each with its tagline, a role and its link.
    const cards = page
      .getByRole('region', { name: 'Four careers. One clear path each.' })
      .getByRole('article')
    await expect(cards.getByRole('heading', { level: 3 })).toHaveText(
      programmes.map((p) => p.title),
    )
    for (const p of programmes) {
      await expect(card(page, p.title)).toContainText(p.tagline)
      await expect(card(page, p.title)).toContainText(p.careerPaths[0]!)
      await expect(
        card(page, p.title).getByRole('link', { name: /^View programme/ }),
      ).toHaveAttribute('href', programmeHref(p.slug))
    }

    // Labs: each programme's first lab.
    const labs = page.getByRole('region', { name: 'Practise the real work.' })
    for (const p of programmes) await expect(labs).toContainText(p.labs[0]!.name)

    // Mentors: one per programme, with their role and years in industry.
    const experts = page.getByRole('region', { name: 'Learn from people who do the job.' })
    for (const m of mentors) {
      await expect(experts).toContainText(m.name)
      await expect(experts).toContainText(m.headline)
      await expect(experts).toContainText(`${m.experienceYears} years`)
    }

    // Stories: the seeded samples, each visibly labelled.
    const stories = page.getByRole('region', { name: 'Real career moves, not generic praise.' })
    const shown = await stories.getByRole('article').count()
    expect(shown).toBeGreaterThan(0)
    await expect(stories.getByText('Sample story')).toHaveCount(shown)
    for (const text of await stories.getByRole('article').allInnerTexts())
      expect(
        learnerStories.some((s) => text.includes(s.learnerName)),
        text,
      ).toBe(true)

    // Articles: published career articles, linking to their pages.
    const hrefs = await page
      .getByRole('region', { name: 'Know the market before you choose.' })
      .getByRole('link')
      .evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''))
    const articles = hrefs.filter((href) => href.startsWith('/articles/'))
    expect(articles.length).toBeGreaterThanOrEqual(3)
    for (const href of articles)
      expect(careerArticles.map((a) => `/articles/${a.slug}`)).toContain(href)
    expect(hrefs).toContain('/articles')

    // Batch timings: each type's next start (seed: weekday +0, weekend +5, fast-track +14 days).
    for (const [type, label] of [
      ['weekday', 'Weekday'],
      ['weekend', 'Weekend'],
      ['fast_track', 'Fast-track'],
    ] as const)
      await expect(
        page.locator('#contact').getByRole('listitem').filter({ hasText: label }),
      ).toContainText(format.date(addDays(weekdayStart, BATCH_PATTERNS[type].startOffset)))

    // Class times always name their zone: the timings and the FAQ answer about working.
    const weekday = BATCH_PATTERNS.weekday
    const weekdayTime = format.zonedTimeRange(
      weekday.startTime,
      weekday.durationMinutes,
      DEFAULT_TIMEZONE,
      weekdayStart,
    )
    expect(weekdayTime).toMatch(/ IST$/)
    await expect(
      page.locator('#contact').getByRole('listitem').filter({ hasText: 'Weekday' }),
    ).toContainText(weekdayTime)
    await expect(
      page.locator('#faq details').filter({ hasText: 'Can I study while working full-time?' }),
    ).toContainText(weekdayTime)

    // The copy rule stays on the page (either apostrophe, whichever the catalog uses).
    await expect(page.getByText(/We don['’]t promise jobs or salaries/)).toBeVisible()
  })

  test('the career map shows the chosen programme and works from the keyboard', async ({
    page,
  }) => {
    await page.goto('/')
    const tabs = page.getByRole('tablist', { name: 'Career' })
    await expect(tabs.getByRole('tab')).toHaveText(programmes.map((p) => p.title))
    await expect(tabs.getByRole('tab', { name: programmes[0]!.title })).toHaveAttribute(
      'aria-selected',
      'true',
    )

    const cloud = programmes.find((p) => p.slug === 'cloud-and-devops')!
    await tabs.getByRole('tab', { name: cloud.title }).click()
    await expect(tabs.getByRole('tab', { name: cloud.title })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    for (const role of cloud.careerPaths)
      await expect(page.getByRole('tabpanel')).toContainText(role)
    await expect(page.getByRole('tabpanel')).toContainText(cloud.phases[0]!.project)
    await expect(page.getByRole('link', { name: /^Open the full programme/ })).toHaveAttribute(
      'href',
      programmeHref(cloud.slug),
    )

    // Arrow keys move to the previous programme and show it.
    await tabs.getByRole('tab', { name: cloud.title }).press('ArrowLeft')
    await expect(tabs.getByRole('tab', { name: programmes[2]!.title })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(tabs.getByRole('tab', { name: programmes[2]!.title })).toBeFocused()

    // A programme card's "Career map" opens the map on that programme.
    const data = programmes.find((p) => p.slug === 'data-science-and-analytics')!
    await card(page, data.title).getByRole('link', { name: 'Career map' }).click()
    await expect(tabs.getByRole('tab', { name: data.title })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(tabs).toBeInViewport()
  })

  test('the WhatsApp community link comes from site settings', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('link', { name: /^Join our WhatsApp community/ })).toHaveCount(0)

    await updateSiteSettings({ whatsappCommunityUrl: COMMUNITY })
    await page.reload()
    const join = page.getByRole('link', { name: /^Join our WhatsApp community/ })
    await expect(join).toHaveAttribute('href', COMMUNITY)
    await expect(join).toHaveAttribute('target', '_blank')
    await expect(join).toHaveAttribute('rel', /noopener/)
    await expectAccessible(page) // the community section, in both its colours
  })

  test('the page stays accessible with every common question open', async ({ page }) => {
    await page.goto('/')
    for (const question of await page.locator('#faq summary').all()) await question.click()
    await expect(page.locator('#faq details[open]')).toHaveCount(5)
    await expectAccessible(page)
  })

  test('the Programme Assistant demo answers from the programme data and hands focus back', async ({
    page,
  }) => {
    await page.goto('/')
    const toggle = page.getByRole('button', { name: /^Ask us/ })
    await toggle.click()
    const dialog = page.getByRole('dialog', { name: ASSISTANT })
    await expect(dialog).toBeFocused()
    await expect(dialog.getByText('sample answers, not a live AI')).toBeVisible()

    await dialog.getByRole('button', { name: 'What will I build?' }).click()
    const log = dialog.getByRole('log')
    for (const phase of programmes[0]!.phases) await expect(log).toContainText(phase.project)
    await dialog.getByRole('button', { name: 'Which programme is right for me?' }).click()
    for (const p of programmes) await expect(log).toContainText(p.tagline)
    // The conversation now scrolls: it must be reachable from the keyboard.
    await expectAccessible(page)

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(toggle).toBeFocused()
  })

  test('"Ask about this career" asks about the programme on the map and hands focus back', async ({
    page,
  }) => {
    await page.goto('/')
    const cloud = programmes.find((p) => p.slug === 'cloud-and-devops')!
    await page
      .getByRole('tablist', { name: 'Career' })
      .getByRole('tab', { name: cloud.title })
      .click()
    const ask = page.getByRole('button', { name: 'Ask about this career' })
    await ask.click()
    const dialog = page.getByRole('dialog', { name: ASSISTANT })
    await expect(dialog).toBeFocused()
    for (const phase of cloud.phases)
      await expect(dialog.getByRole('log')).toContainText(phase.project)

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(ask).toBeFocused()
    await ask.click()
    await dialog.getByRole('button', { name: 'Close assistant' }).click()
    await expect(ask).toBeFocused()
  })

  test('the open assistant never hides the element in focus', async ({ page }) => {
    await page.goto('/')
    const toggle = page.getByRole('button', { name: /^Ask us/ })
    const dialog = page.getByRole('dialog', { name: ASSISTANT })

    // Tabbing on to the page closes it, and focus goes where the visitor tabbed.
    await toggle.click()
    await dialog.getByRole('button', { name: 'Send' }).focus()
    await page.keyboard.press('Tab')
    await expect(dialog).toBeHidden()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(dialog.locator('*:focus')).toHaveCount(0)

    // A click elsewhere leaves it open; Escape from the page then closes it.
    await toggle.click()
    await page.getByRole('heading', { level: 1 }).click()
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  })

  test('the assistant fits between the header and the buttons on short and landscape phones', async ({
    page,
  }) => {
    for (const viewport of [
      { width: 390, height: 664 }, // iPhone with Safari's bars showing
      { width: 844, height: 390 }, // landscape
    ]) {
      await page.setViewportSize(viewport)
      await page.goto('/')
      await page.getByRole('button', { name: /^Ask us/ }).click()
      const dialog = page.getByRole('dialog', { name: ASSISTANT })
      const [panel, header, input, send] = await Promise.all([
        dialog.boundingBox(),
        page.getByRole('banner').boundingBox(),
        dialog.getByRole('textbox', { name: 'Ask a question' }).boundingBox(),
        dialog.getByRole('button', { name: 'Send' }).boundingBox(),
      ])
      const where = `${viewport.width}x${viewport.height}`
      expect(panel!.y, where).toBeGreaterThanOrEqual(header!.y + header!.height)
      for (const box of [input!, send!])
        expect(box.y + box.height, where).toBeLessThanOrEqual(panel!.y + panel!.height)
      await dialog.getByRole('button', { name: 'Close assistant' }).click() // not under the header
      await expect(dialog).toBeHidden()
    }
  })

  test('the moving programme list can be paused', async ({ page }) => {
    await page.goto('/')
    const pause = page.getByRole('button', { name: 'Pause the moving list of programmes' })
    const track = page.getByRole('list', { name: 'Our programmes' }).locator('..')
    await expect(pause).toHaveAttribute('aria-pressed', 'false')
    await expect(track).toHaveCSS('animation-play-state', 'running')
    await pause.click()
    await expect(pause).toHaveAttribute('aria-pressed', 'true')
    await expect(track).toHaveCSS('animation-play-state', 'paused')
    await pause.click()
    await expect(pause).toHaveAttribute('aria-pressed', 'false')
    await expect(track).toHaveCSS('animation-play-state', 'running')
  })

  test('keyboard focus in the moving list keeps each link in view with its whole focus ring', async ({
    page,
  }) => {
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/')
      await page.getByRole('button', { name: 'Pause the moving list of programmes' }).focus()
      for (const p of programmes) {
        await page.keyboard.press('Tab')
        const link = page.getByRole('list', { name: 'Our programmes' }).getByRole('link', {
          name: p.fullName,
        })
        await expect(link).toBeFocused()
        await expect(link).toBeInViewport({ ratio: 1 })
        // Inside the clipping box, with room for the 3px ring and its 3px offset.
        const gaps = await link.evaluate((a) => {
          const box = a.closest('[data-marquee]')!.getBoundingClientRect()
          const r = a.getBoundingClientRect()
          return [r.left - box.left, r.top - box.top, box.right - r.right, box.bottom - r.bottom]
        })
        for (const gap of gaps) expect(gap, `${width}px, ${p.slug}`).toBeGreaterThanOrEqual(6)
      }
    }
  })

  test('advisor links lead to the career-call form, and "Come see a class" to demo booking', async ({
    page,
  }) => {
    const form = page.getByRole('form', { name: CALL })
    await page.goto('/')
    await page.getByRole('main').getByRole('link', { name: 'Talk to a Career Advisor' }).click()
    await expect(form).toBeInViewport()

    // From any page, the header's advisor link opens the form on the home page.
    await page.goto('/stories')
    await page.getByRole('banner').getByRole('link', { name: 'Talk to an advisor' }).click()
    await expect(page).toHaveURL(/\/#contact$/)
    await expect(form).toBeInViewport()

    await page.getByRole('link', { name: 'Come see a class' }).click()
    await expect(page).toHaveURL(/\/book-a-demo$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Try a live class before you enroll',
    )
  })

  test('nothing keeps moving for visitors who prefer reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await expect(page.getByRole('list', { name: 'Our programmes' })).toBeVisible()
    expect(
      await page.evaluate(
        () =>
          document
            .getAnimations()
            .filter(
              (a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity,
            ).length,
      ),
    ).toBe(0)
  })
})

// Last: this empties the catalog (the next spec file seeds its own).
test.describe('home page before any programme is published', () => {
  test.beforeAll(async () => {
    // One ordinary course and no mentors; the programmes' stories and articles keep dangling links.
    await createCatalogFixture()
  })

  test('still works, with nothing to choose from but "Not sure yet"', async ({ page }) => {
    const failures: Error[] = []
    page.on('pageerror', (error) => failures.push(error))
    expect((await page.goto('/'))?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('link', { name: /^View programme/ })).toHaveCount(0)
    await expect(
      page.getByRole('form', { name: CALL }).getByLabel('Career interest').locator('option'),
    ).toHaveText(['Not sure yet'])
    expect(failures).toEqual([])
  })
})
