import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { HEX } from './palette'

/*
 * The colour tokens as written in globals.css: the light palette (with the
 * brand constants) and the dark palette (the dark theme and black bands).
 * Contrast is checked on the real stylesheet, so a token edit that breaks
 * WCAG AA fails here before it reaches a page.
 */
const css = readFileSync(new URL('../../app/(frontend)/globals.css', import.meta.url), 'utf8')

/** The declarations of the first block that opens with `opening`. */
function block(opening: string): Map<string, string> {
  const start = css.indexOf(opening)
  if (start < 0) throw new Error(`globals.css has no "${opening}"`)
  const body = css.slice(start + opening.length, css.indexOf('}', start))
  return new Map(
    [...body.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]),
  )
}

const LIGHT = block(':root {\n  color-scheme: light;')
const DARK_ONLY = block('@variant dark-palette {')

/** A token's hex value in a palette, following var(--x) references (constants live in :root). */
function resolve(palette: Map<string, string>, name: string): string {
  const value = palette.get(name) ?? LIGHT.get(name)
  if (!value) throw new Error(`no --${name} in globals.css`)
  const ref = value.match(/^var\(--([a-z0-9-]+)\)$/)
  if (ref) return resolve(palette, ref[1]!)
  if (!/^#[0-9a-f]{6}$/i.test(value)) throw new Error(`--${name} is not a 6-digit hex: ${value}`)
  return value.toLowerCase()
}

const channel = (c: number) => {
  const s = c / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16)))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
/** WCAG 2 contrast ratio. */
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

const PALETTES = {
  light: LIGHT,
  dark: new Map([...LIGHT, ...DARK_ONLY]),
}
const SURFACES = ['paper', 'paper-raised', 'paper-sunken']
const TONES = ['violet', 'teal', 'coral', 'sky', 'indigo', 'saffron']

/** [text, background] pairs as the components use them. */
const TEXT_PAIRS: [string, string][] = [
  ...SURFACES.flatMap((s): [string, string][] => [
    ['ink', s],
    ['ink-soft', s],
  ]),
  // Solid ink buttons and chips, at rest and on hover.
  ['paper-raised', 'ink'],
  ['paper-raised', 'ink-raised'],
  // Errors, success and destructive buttons.
  ['danger', 'paper'],
  ['danger', 'paper-raised'],
  ['danger', 'danger-wash'],
  ['ink', 'danger-wash'],
  ['paper-raised', 'danger'],
  ['success', 'paper-raised'],
  ['success', 'success-wash'],
  ['ink', 'success-wash'],
  // Yellow "talk to us" buttons and WhatsApp.
  ['black', 'yellow'],
  ['black', 'yellow-hover'],
  ['whatsapp-ink', 'whatsapp'],
  // The home page's WhatsApp community panel (constant colours, the same in both themes).
  ['community-soft', 'community'],
  ['whatsapp', 'community'],
  ['whatsapp', 'community-raised'],
  ['community-reply-ink', 'community-reply'],
  // Programme colours: tinted panels, programme-coloured text, text on a fill.
  ...TONES.flatMap((t): [string, string][] => [
    ['ink', `${t}-wash`],
    ['ink-soft', `${t}-wash`],
    [`${t}-deep`, 'paper'],
    [`${t}-deep`, 'paper-raised'],
    [`${t}-deep`, `${t}-wash`],
    ['black', t],
  ]),
]

/** Control edges and the focus ring, against what they sit on. */
const EDGE_PAIRS: [string, string][] = [
  ...SURFACES.map((s): [string, string] => ['rule-strong', s]),
  ['focus', 'paper'],
  ['focus', 'paper-raised'],
]

/** Text inside black bands (`.on-black`), which always use the dark palette. */
const BAND_TEXT_PAIRS: [string, string][] = [
  ['ink', 'community'],
  ['ink', 'community-raised'],
  ['yellow', 'paper'],
  ['yellow', 'paper-raised'],
  ['yellow', 'paper-sunken'],
  // The light card in the full-stack hero illustration (bg-ink inside a black band).
  ['paper', 'ink'],
  ['rule-strong', 'ink'],
]
/** The focus ring inside black bands (always the dark palette). */
const BAND_EDGE_PAIRS: [string, string][] = [['focus', 'community']]

describe('colour tokens', () => {
  for (const [theme, palette] of Object.entries(PALETTES)) {
    it(`every text colour has at least 4.5:1 contrast where it is used (${theme})`, () => {
      const failing = TEXT_PAIRS.map(([fg, bg]) => ({
        pair: `--${fg} on --${bg}`,
        ratio: contrast(resolve(palette, fg), resolve(palette, bg)),
      })).filter(({ ratio }) => ratio < 4.5)
      expect(failing).toEqual([])
    })

    it(`field borders and the focus ring have at least 3:1 contrast (${theme})`, () => {
      const failing = EDGE_PAIRS.map(([fg, bg]) => ({
        pair: `--${fg} on --${bg}`,
        ratio: contrast(resolve(palette, fg), resolve(palette, bg)),
      })).filter(({ ratio }) => ratio < 3)
      expect(failing).toEqual([])
    })
  }

  it('text inside black bands has at least 4.5:1 contrast', () => {
    const failing = BAND_TEXT_PAIRS.map(([fg, bg]) => ({
      pair: `--${fg} on --${bg}`,
      ratio: contrast(resolve(PALETTES.dark, fg), resolve(PALETTES.dark, bg)),
    })).filter(({ ratio }) => ratio < 4.5)
    expect(failing).toEqual([])
  })

  it('the focus ring inside black bands has at least 3:1 contrast', () => {
    const failing = BAND_EDGE_PAIRS.map(([fg, bg]) => ({
      pair: `--${fg} on --${bg}`,
      ratio: contrast(resolve(PALETTES.dark, fg), resolve(PALETTES.dark, bg)),
    })).filter(({ ratio }) => ratio < 3)
    expect(failing).toEqual([])
  })

  it('the hex mirrors for emails, PDFs and images match the stylesheet', () => {
    const kebab = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
    const band = {
      bandRaised: 'paper-raised',
      bandInk: 'ink',
      bandInkSoft: 'ink-soft',
      bandRule: 'rule',
    }
    for (const [key, hex] of Object.entries(HEX)) {
      const expected =
        key in band
          ? resolve(PALETTES.dark, band[key as keyof typeof band])
          : resolve(PALETTES.light, kebab(key))
      expect(hex, key).toBe(expected)
    }
  })
})
