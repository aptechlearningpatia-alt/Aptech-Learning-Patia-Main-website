import 'server-only'

import config from '@payload-config'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'
import { cache } from 'react'

import type { User } from '@/payload-types'

/**
 * Request headers for reading the session. Payload ignores the session cookie
 * on requests that come from another site, so a visit that starts elsewhere —
 * the redirect back from Google sign-in, a link in an email — would show the
 * page signed out until a refresh. The cookie is SameSite=Lax, so across sites
 * the browser sends it only on top-level GET page visits, and showing a page
 * for one is safe. Requests that change data (server actions, form posts)
 * carry an Origin header and keep Payload's full check.
 */
export function sessionHeaders(source: Headers): Headers {
  const result = new Headers(source)
  const pageVisit =
    !result.has('origin') &&
    result.get('sec-fetch-mode') === 'navigate' &&
    result.get('sec-fetch-dest') === 'document'
  if (pageVisit) result.set('sec-fetch-site', 'same-origin')
  return result
}

/** The signed-in user for this request, or null. */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: sessionHeaders(await headers()) })
  return (user as User | null) ?? null
})

/** Where each role lands after signing in when no other page was asked for. */
export function homeFor(role: User['role'] | undefined): string {
  if (role === 'student') return '/dashboard'
  if (role === 'instructor') return '/teach'
  return '/admin'
}

/**
 * Only safe internal paths may be used as a post-login destination ('' = the
 * role's home). Whitespace and control characters are refused because browsers
 * strip them ("/\t/evil.com" becomes "//evil.com"), and the result must stay
 * on this site once resolved.
 */
export function safeNext(next: string | null | undefined, fallback = ''): string {
  if (!next || !next.startsWith('/') || /[\s\\\u0000-\u001f\u007f]/.test(next)) return fallback
  try {
    const base = 'http://this-site.invalid'
    const url = new URL(next, base)
    return url.origin === base ? `${url.pathname}${url.search}${url.hash}` : fallback
  } catch {
    return fallback
  }
}

/** The signed-in user, or a redirect to sign in that returns to `path` afterwards. */
export async function requireUser(path: string): Promise<User> {
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`)
  return user
}
