/**
 * Light and dark themes. A visitor's choice is stored in a cookie, so the
 * server renders `<html data-theme>` with it and the page is in the right
 * theme from the first paint. Without a choice the attribute is absent and the
 * CSS follows the system setting (`prefers-color-scheme`).
 */
export const THEMES = ['light', 'dark'] as const

export type Theme = (typeof THEMES)[number]

/** Cookie that holds the visitor's choice. */
export const THEME_COOKIE = 'theme'

/** How long the choice is remembered: one year, in seconds. */
export const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

/** The stored theme, or undefined when the value is missing or not a theme (follow the system). */
export function parseTheme(value: string | undefined | null): Theme | undefined {
  return THEMES.find((theme) => theme === value)
}
