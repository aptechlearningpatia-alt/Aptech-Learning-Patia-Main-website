import { randomUUID } from 'node:crypto'

import { sql } from '@payloadcms/db-postgres'
import { cookies } from 'next/headers'
import { generatePayloadCookie, getFieldsToSign, jwtSign, type Payload } from 'payload'

import { txDb, withTransaction } from '@/lib/db'
import type { User } from '@/payload-types'

import { audit } from '../audit/audit'

/**
 * Start a Payload session for a user without a password check (used after
 * Google sign-in). Mirrors Payload's own login: a revocable session id is
 * stored on the user and signed into the token.
 */
export async function issueSession(
  payload: Payload,
  user: User,
): Promise<{ token: string; exp: number }> {
  const collectionConfig = payload.collections.users.config
  const tokenExpiration = collectionConfig.auth.tokenExpiration
  const sid = randomUUID()
  const now = new Date()
  const sessions = [
    ...(user.sessions ?? []).filter((s) => new Date(s.expiresAt) > now),
    {
      id: sid,
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + tokenExpiration * 1000).toISOString(),
    },
  ]
  await payload.db.updateOne({
    collection: 'users',
    id: user.id,
    data: { sessions },
    returning: false,
  })
  const fieldsToSign = getFieldsToSign({
    collectionConfig,
    email: user.email,
    user: { ...user, collection: 'users' },
    sid,
  })
  const { token, exp } = await jwtSign({ fieldsToSign, secret: payload.secret, tokenExpiration })
  return { token, exp }
}

/** Set the Payload auth cookie for a signed-in user. */
export async function setSessionCookie(payload: Payload, token: string): Promise<void> {
  const authConfig = payload.collections.users.config.auth
  const cookie = generatePayloadCookie({
    collectionAuthConfig: authConfig,
    cookiePrefix: payload.config.cookiePrefix,
    expires: new Date(Date.now() + authConfig.tokenExpiration * 1000),
    returnCookieAsObject: true,
    token,
  })
  if (!cookie.value) return
  ;(await cookies()).set(cookie.name, cookie.value, {
    httpOnly: true,
    path: '/',
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    expires: cookie.expires ? new Date(cookie.expires) : undefined,
  })
}

/** One of an account's sign-ins that hasn't ended. */
export type LiveSession = { id: string; createdAt: string; expiresAt: string; current: boolean }

/** A user's sessions that haven't expired: the current one (`_sid`) first, then newest first. */
export function liveSessions(
  user: Pick<User, 'sessions'> & { _sid?: string },
  now = new Date(),
): LiveSession[] {
  return (user.sessions ?? [])
    .filter((s) => new Date(s.expiresAt) > now)
    .map((s) => ({
      id: s.id,
      createdAt: s.createdAt ?? s.expiresAt,
      expiresAt: s.expiresAt,
      current: !!user._sid && s.id === user._sid,
    }))
    .sort((a, b) =>
      a.current !== b.current
        ? a.current
          ? -1
          : 1
        : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
}

/**
 * Keeps the user's unexpired sessions that pass `keep` and drops the rest, with
 * the user row locked; audits `user.sessions_revoked` (the actor is the person)
 * when any live session ended. Returns how many live sessions ended.
 */
async function keepSessions(
  payload: Payload,
  actor: User,
  keep: (session: { id: string }) => boolean,
): Promise<number> {
  return withTransaction(payload, async (req) => {
    await (await txDb(req)).execute(sql`select id from users where id = ${actor.id} for update`)
    const fresh = await payload.findByID({
      collection: 'users',
      id: actor.id,
      depth: 0,
      overrideAccess: true,
      req,
    })
    const now = new Date()
    const all = fresh.sessions ?? []
    const live = all.filter((s) => new Date(s.expiresAt) > now)
    const kept = live.filter(keep)
    const ended = live.length - kept.length
    if (kept.length !== all.length) {
      await payload.db.updateOne({
        collection: 'users',
        id: actor.id,
        data: { sessions: kept },
        req,
        returning: false,
      })
    }
    if (ended > 0) {
      req.user = { ...actor, collection: 'users' }
      await audit({
        req,
        action: 'user.sessions_revoked',
        entity: { type: 'users', id: actor.id },
        after: { ended },
      })
    }
    return ended
  })
}

/**
 * Ends every other session of the signed-in user and keeps this one (`user._sid`, as `payload.auth()` sets it).
 * Returns how many ended: 0 without a current session (never signs the current browser out). Audited when any ended.
 */
export async function revokeOtherSessions(
  payload: Payload,
  user: User & { _sid?: string },
): Promise<number> {
  const current = user._sid
  if (!current) return 0
  return keepSessions(payload, user, (s) => s.id === current)
}

/** Ends one other session of the signed-in user. 0 for the current session or a session that isn't theirs. Audited. */
export async function revokeSession(
  payload: Payload,
  user: User & { _sid?: string },
  sid: string,
): Promise<number> {
  if (!user._sid || sid === user._sid) return 0
  return keepSessions(payload, user, (s) => s.id !== sid)
}
