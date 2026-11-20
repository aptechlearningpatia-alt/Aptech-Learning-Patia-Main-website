'use client'

import { useLayoutEffect } from 'react'

import { THEME_COOKIE } from '@/lib/theme'

/** Puts the theme stored in the cookie on <html>. Also serialised into the inline script below. */
function applyStoredTheme(cookie: string) {
  try {
    const match = document.cookie.match(new RegExp(`(?:^|; )${cookie}=(light|dark)(?:;|$)`))
    if (match) document.documentElement.setAttribute('data-theme', match[1]!)
  } catch {
    // No cookie access: the page follows the system theme.
  }
}

const SCRIPT = `(${applyStoredTheme.toString()})(${JSON.stringify(THEME_COOKIE)})`

/**
 * For pages outside the site layout (the global 404), which can't read the
 * theme cookie on the server: an inline script applies the stored theme while
 * the HTML is parsed, before the first paint, and an effect applies it again
 * after React's development remount resets <html>. Render it in <head>, with
 * suppressHydrationWarning on <html>.
 */
export function StoredTheme() {
  useLayoutEffect(() => applyStoredTheme(THEME_COOKIE), [])
  return (
    <script
      // A live script only in the server HTML; React must not render one on the client.
      type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: SCRIPT }}
    />
  )
}
