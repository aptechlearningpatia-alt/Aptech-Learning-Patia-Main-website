import 'server-only'

import { cookies } from 'next/headers'

import { getCurrentUser } from '@/modules/accounts/current-user'

import { CLAIM_COOKIE_DAYS } from './rules'
import type { Viewer } from './service'

/** The cookie that ties an attempt started without an account to this browser. */
export const claimCookieName = (reference: string) => `lh_eval_${reference}`

/** Who is looking at an attempt: the signed-in user and this browser's claim token for it. */
export async function viewerFor(reference: string): Promise<Viewer> {
  const [user, jar] = await Promise.all([getCurrentUser(), cookies()])
  return { user, claimToken: jar.get(claimCookieName(reference))?.value ?? null }
}

/** Keep the claim token in this browser (server actions only). */
export async function rememberClaim(reference: string, token: string): Promise<void> {
  ;(await cookies()).set(claimCookieName(reference), token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    // The whole site: a log-in form renders the page it returns to inside its own (/login) request.
    path: '/',
    maxAge: CLAIM_COOKIE_DAYS * 86_400,
  })
}
