import { randomBytes } from 'node:crypto'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

import { env } from '@/lib/env'
import { signValue } from '@/lib/signed-token'
import { safeNext } from '@/modules/accounts/current-user'
import {
  callbackUrl,
  googleAuthUrl,
  googleEnabled,
  OAUTH_COOKIE,
  pkcePair,
} from '@/modules/accounts/google'

/** Start Google sign-in: remember state and PKCE verifier in a short-lived signed cookie, then redirect. */
export async function GET(request: Request) {
  if (!googleEnabled()) return new Response(null, { status: 404 })
  const next = safeNext(new URL(request.url).searchParams.get('next'))
  const state = randomBytes(24).toString('base64url')
  const { verifier, challenge } = pkcePair()
  ;(await cookies()).set(
    OAUTH_COOKIE,
    signValue({ state, verifier, next }, 'google-oauth', env.PAYLOAD_SECRET, 600),
    {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/auth/google',
      maxAge: 600,
    },
  )
  redirect(googleAuthUrl({ state, challenge, redirectUri: callbackUrl() }))
}
