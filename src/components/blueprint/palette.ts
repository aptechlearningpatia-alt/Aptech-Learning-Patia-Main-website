/**
 * Hex mirrors of the colour tokens in globals.css, for places that can't read
 * CSS variables: emails, PDFs, generated images and the web manifest. Those are
 * always light pages with black bands. palette.test.ts fails if a value here
 * stops matching the stylesheet.
 */
export const HEX = {
  black: '#0a0a0a',
  yellow: '#ffc20e',
  red: '#e3262b',
  paper: '#f5f5f2',
  paperRaised: '#ffffff',
  paperSunken: '#ecebe5',
  ink: '#111111',
  inkSoft: '#4d4d4d',
  rule: '#e4e3dc',
  /** On a black band: raised panel, text and quiet text (the dark palette). */
  bandRaised: '#151515',
  bandInk: '#f5f5f2',
  bandInkSoft: '#b3b3b3',
  /** On a black band: hairlines. */
  bandRule: '#2a2a2a',
  violet: '#9b8cff',
  teal: '#4fd1a5',
  coral: '#ff7a59',
  sky: '#4fb8f5',
  indigo: '#7f8bff',
  saffron: '#ffc20e',
} as const

/** The four programme colours, for artwork that shows all of them. */
export const PROGRAMME_HEX = [HEX.violet, HEX.teal, HEX.coral, HEX.sky]
