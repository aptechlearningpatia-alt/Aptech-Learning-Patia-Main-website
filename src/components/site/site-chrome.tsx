'use client'

import { usePathname } from 'next/navigation'
import { createContext, type ReactNode, useContext } from 'react'

/** The parts of the site's frame a page can replace with its own (as its board shows). */
export type ChromePart = 'header' | 'footer' | 'floating'

/**
 * A page that brings its own parts of the frame. `path` is an exact address
 * ("/login") or a pattern in which "*" stands for one segment
 * ("/courses/*\/batches/*\/enroll"). Built on the server (ownChromeRoutes), so
 * the first paint is already right.
 */
export type OwnChrome = { path: string; parts: readonly ChromePart[] }

const OwnChromeContext = createContext<readonly OwnChrome[]>([])

const escape = (text: string) => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&')

/** Whether an address matches a route's path (a trailing slash is ignored). */
export function matchesChromePath(path: string, pathname: string): boolean {
  const pattern = escape(path.replace(/\/+$/, '')).replace(/\*/g, '[^/]+')
  return new RegExp(`^${pattern}/?$`).test(pathname)
}

/** Whether the page on show brings its own `part` of the frame. */
export function useOwnChrome(part: ChromePart): boolean {
  const routes = useContext(OwnChromeContext)
  const pathname = usePathname()
  return routes.some(
    (route) => route.parts.includes(part) && matchesChromePath(route.path, pathname),
  )
}

/**
 * The site's frame, per route: which pages bring their own header, footer or
 * floating buttons (programme pages, M22; the account pages in M24 and the
 * enrolment pages in M25 add theirs to ownChromeRoutes). Wrap the layout in it
 * and the site's parts in SiteChromeGate.
 */
export function SiteChrome({
  routes,
  children,
}: {
  routes: readonly OwnChrome[]
  children: ReactNode
}) {
  return <OwnChromeContext.Provider value={routes}>{children}</OwnChromeContext.Provider>
}

/**
 * Shows one part of the site's frame (the header, the footer or the floating
 * buttons) except on pages that bring their own. The server renders the same,
 * so nothing flashes.
 */
export function SiteChromeGate({ part, children }: { part: ChromePart; children: ReactNode }) {
  return useOwnChrome(part) ? null : children
}

/**
 * The page's `<main>` landmark. A page with its own header renders its own
 * `<main id="main">` after it (a header inside `<main>` would not be the page's
 * banner), so here its content passes straight through.
 */
export function SiteMain({ children }: { children: ReactNode }) {
  return useOwnChrome('header') ? (
    children
  ) : (
    <main id="main" className="flex-1">
      {children}
    </main>
  )
}

/**
 * Shows its children only on the given pages (exact addresses or patterns, as
 * in OwnChrome) — for a part of the frame that only some pages use, such as
 * the slim footer of the Career services, Stories and About boards.
 */
export function ShownOn({ paths, children }: { paths: readonly string[]; children: ReactNode }) {
  const pathname = usePathname()
  return paths.some((path) => matchesChromePath(path, pathname)) ? children : null
}
