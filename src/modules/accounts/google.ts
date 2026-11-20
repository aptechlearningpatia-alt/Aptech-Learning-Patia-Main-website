import { createHash, randomBytes } from 'node:crypto'

import type { Payload } from 'payload'

import { env } from '@/lib/env'
import type { User } from '@/payload-types'

/** Cookie holding the signed OAuth state between the redirect and the callback. */
export const OAUTH_COOKIE = 'lh_oauth'

/** Where Google sends the visitor back to. */
export const callbackUrl = () => `${env.NEXT_PUBLIC_SERVER_URL}/auth/google/callback`

/** Google sign-in is offered only when a client is configured. */
export const googleEnabled = () => !!env.GOOGLE_CLIENT_ID && !!env.GOOGLE_CLIENT_SECRET

/** Where Google sign-in starts, coming back to `next` (a safe path; '' = the role's home). */
export const googleStartPath = (next: string) =>
  next ? `/auth/google?next=${encodeURIComponent(next)}` : '/auth/google'

/** The account behind a Google sign-in, and whether this is the person's first sign-in. */
export type GoogleSignIn = {
  user: User
  /** This sign-in created the account (a sign-up through Google). */
  created: boolean
  /** The person never signed in before: the account is new, or its email was unconfirmed until Google confirmed it. */
  firstSignIn: boolean
}

/** PKCE pair for the authorization-code flow. */
export function pkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(48).toString('base64url')
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') }
}

export function googleAuthUrl({
  state,
  challenge,
  redirectUri,
}: {
  state: string
  challenge: string
  redirectUri: string
}): string {
  const url = new URL(env.GOOGLE_AUTH_URL)
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString()
  return url.toString()
}

export type GoogleProfile = { sub: string; email: string; email_verified: boolean; name?: string }

/** Exchange the authorization code and read the signed-in Google profile (server to server). */
export async function fetchGoogleProfile({
  code,
  verifier,
  redirectUri,
}: {
  code: string
  verifier: string
  redirectUri: string
}): Promise<GoogleProfile> {
  const tokenResponse = await fetch(env.GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
      code_verifier: verifier,
    }),
  })
  if (!tokenResponse.ok) throw new Error(`Google token exchange failed: ${tokenResponse.status}`)
  const { access_token } = (await tokenResponse.json()) as { access_token: string }
  const profileResponse = await fetch(env.GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${access_token}` },
  })
  if (!profileResponse.ok)
    throw new Error(`Google profile request failed: ${profileResponse.status}`)
  return (await profileResponse.json()) as GoogleProfile
}

/** Google said the email isn't verified, so it can't be trusted to identify an account. */
export class UnverifiedGoogleEmailError extends Error {
  constructor() {
    super('Google email not verified')
    this.name = 'UnverifiedGoogleEmailError'
  }
}

/**
 * Find or create the account for a Google profile:
 * 1. an account already linked to this Google id;
 * 2. otherwise an account with the same (Google-verified) email, which gets linked.
 *    If that address was never confirmed, whoever chose the account's password
 *    never proved they own it, so the password is replaced and any sessions end
 *    (the owner signs in with Google, or resets the password by email);
 * 3. otherwise a new student account, already verified.
 * Returns the account and whether this sign-in created it or is the first one.
 */
export async function userForGoogleProfile(
  payload: Payload,
  profile: GoogleProfile,
  ipHash: string,
): Promise<GoogleSignIn> {
  if (!profile.email_verified) throw new UnverifiedGoogleEmailError()
  const email = profile.email.trim().toLowerCase()

  const linked = await payload.find({
    collection: 'users',
    where: { googleSub: { equals: profile.sub } },
    limit: 1,
    overrideAccess: true,
  })
  if (linked.docs[0]) return { user: linked.docs[0], created: false, firstSignIn: false }

  const byEmail = await payload.find({
    collection: 'users',
    where: { email: { equals: email } },
    limit: 1,
    overrideAccess: true,
  })
  const existing = byEmail.docs[0]
  if (existing) {
    const confirmed = !!existing.emailVerifiedAt
    const user = await payload.update({
      collection: 'users',
      id: existing.id,
      // Google confirmed the address, which also counts as confirming it here.
      data: {
        googleSub: profile.sub,
        emailVerifiedAt: existing.emailVerifiedAt ?? new Date().toISOString(),
        ...(confirmed ? {} : { password: randomBytes(32).toString('base64url'), sessions: [] }),
      },
      // A random password isn't one the owner chose (passwordSetAt stays empty, M28).
      context: { randomPassword: true },
      overrideAccess: true,
    })
    return { user, created: false, firstSignIn: !confirmed }
  }

  const user = await payload.create({
    collection: 'users',
    data: {
      name: profile.name?.trim() || email.split('@')[0]!,
      email,
      // Never used to sign in; Google accounts sign in through Google (or after a password reset).
      password: randomBytes(32).toString('base64url'),
      role: 'student',
      googleSub: profile.sub,
      emailVerifiedAt: new Date().toISOString(),
      ipHash,
    },
    // A public sign-up is always a student, even on an empty database.
    context: { publicSignup: true, randomPassword: true },
    overrideAccess: true,
  })
  return { user, created: true, firstSignIn: true }
}
