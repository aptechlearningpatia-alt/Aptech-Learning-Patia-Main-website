import config from '@payload-config'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { getPayload } from 'payload'

import { clientIp, hashIp } from '@/lib/client-ip'
import { env } from '@/lib/env'
import { verifyValue } from '@/lib/signed-token'
import {
  callbackUrl,
  fetchGoogleProfile,
  googleEnabled,
  OAUTH_COOKIE,
  UnverifiedGoogleEmailError,
  userForGoogleProfile,
} from '@/modules/accounts/google'
import { homeFor } from '@/modules/accounts/current-user'
import { issueSession, setSessionCookie } from '@/modules/accounts/session'
import { welcomePath } from '@/modules/accounts/welcome'
import { track } from '@/modules/analytics/track'

/**
 * Finish Google sign-in: check state, read the profile, find or create the
 * account, start a session. A student's first sign-in opens the welcome page.
 */
export async function GET(request: Request) {
  if (!googleEnabled()) return new Response(null, { status: 404 })
  const params = new URL(request.url).searchParams
  const jar = await cookies()
  const saved = verifyValue<{ state: string; verifier: string; next: string }>(
    jar.get(OAUTH_COOKIE)?.value,
    'google-oauth',
    env.PAYLOAD_SECRET,
  )
  jar.delete({ name: OAUTH_COOKIE, path: '/auth/google' })

  const code = params.get('code')
  if (!saved || !code || params.get('state') !== saved.state) redirect('/login?error=google')

  const payload = await getPayload({ config })
  let destination: string
  try {
    const profile = await fetchGoogleProfile({
      code,
      verifier: saved.verifier,
      redirectUri: callbackUrl(),
    })
    const { user, created, firstSignIn } = await userForGoogleProfile(
      payload,
      profile,
      hashIp(clientIp(await headers()), env.PAYLOAD_SECRET),
    )
    const { token } = await issueSession(payload, user)
    await setSessionCookie(payload, token)
    if (created) after(() => track(payload, 'account_created', { path: '/auth/google' }))
    // A first sign-in shows the welcome (with the student's ID) before going on.
    destination =
      firstSignIn && user.role === 'student'
        ? welcomePath(saved.next)
        : saved.next || homeFor(user.role)
  } catch (error) {
    payload.logger.error({ err: error }, 'Google sign-in failed')
    redirect(
      error instanceof UnverifiedGoogleEmailError
        ? '/login?error=google-unverified'
        : '/login?error=google',
    )
  }
  redirect(destination)
}
