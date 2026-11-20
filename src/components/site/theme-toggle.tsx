'use client'

import { Moon, Sun } from 'lucide-react'
import { useEffect } from 'react'

import { parseTheme, type Theme, THEME_COOKIE, THEME_COOKIE_MAX_AGE } from '@/lib/theme'
import { cn } from '@/lib/utils'

const storedTheme = (): Theme | undefined =>
  parseTheme(document.cookie.match(new RegExp(`(?:^|; )${THEME_COOKIE}=([^;]*)`))?.[1])

/** The theme on screen: the stored choice, else the system's. */
const shownTheme = (): Theme =>
  parseTheme(document.documentElement.dataset.theme) ??
  (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')

/**
 * Switches between the light and dark theme and remembers the choice for a
 * year (a cookie, so the server renders the next page in it). The icon and the
 * label follow the theme through CSS, so the button is right before and
 * without JavaScript; only the switch itself needs it.
 */
export function ThemeToggle({
  toDark,
  toLight,
  className,
}: {
  /** Label while the light theme shows, e.g. "Switch to dark mode". */
  toDark: string
  /** Label while the dark theme shows. */
  toLight: string
  className?: string
}) {
  // A page restored from the back/forward cache keeps the theme it was left
  // with; show the choice made since (in this or another tab) instead.
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      const stored = event.persisted ? storedTheme() : undefined
      if (stored) document.documentElement.dataset.theme = stored
    }
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

  const toggle = () => {
    const next: Theme = shownTheme() === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=${THEME_COOKIE_MAX_AGE}; samesite=lax`
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-ink/30 text-ink transition-colors duration-150 hover:border-ink hover:bg-ink/10',
        className,
      )}
    >
      <Moon aria-hidden className="size-5 dark:hidden" />
      <Sun aria-hidden className="hidden size-5 dark:block" />
      <span className="sr-only dark:hidden">{toDark}</span>
      <span className="sr-only hidden dark:inline">{toLight}</span>
    </button>
  )
}
