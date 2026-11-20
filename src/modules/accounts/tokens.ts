import type { Payload, PayloadRequest } from 'payload'

import { env } from '@/lib/env'
import { signId, verifySignedId } from '@/lib/signed-token'

/**
 * Email-verification and password-reset tokens. A token is "<userId>-<issuedAt>"
 * signed with the app secret; the user stores only the issue time, so the
 * database never holds a usable token and issuing a new one invalidates the old.
 */
export const TOKEN_TTL = {
  verify: 48 * 60 * 60 * 1000,
  reset: 60 * 60 * 1000,
} as const

type Purpose = keyof typeof TOKEN_TTL
const PURPOSE_FIELD = { verify: 'verificationIssuedAt', reset: 'resetIssuedAt' } as const

export function makeAccountToken(purpose: Purpose, userId: number, issuedAt: string): string {
  return signId(
    `${userId}-${new Date(issuedAt).getTime()}`,
    `account-${purpose}`,
    env.PAYLOAD_SECRET,
  )
}

/** Start a new token for a user (stores only the issue time), inside the caller's transaction. */
export async function issueAccountToken(
  req: PayloadRequest,
  purpose: Purpose,
  userId: number,
): Promise<void> {
  await req.payload.update({
    collection: 'users',
    id: userId,
    data: { [PURPOSE_FIELD[purpose]]: new Date().toISOString() },
    overrideAccess: true,
    req,
  })
}

/** The user id a valid, current, unexpired token belongs to — or null. */
export async function redeemAccountToken(
  payload: Payload,
  purpose: Purpose,
  token: string,
  now = Date.now(),
): Promise<number | null> {
  const signed = verifySignedId(token, `account-${purpose}`, env.PAYLOAD_SECRET)
  const match = signed?.match(/^(\d+)-(\d+)$/)
  if (!match) return null
  const [, id, issued] = match
  if (now - Number(issued) > TOKEN_TTL[purpose]) return null
  const user = await payload
    .findByID({ collection: 'users', id: Number(id), overrideAccess: true })
    .catch(() => null)
  const current = user?.[PURPOSE_FIELD[purpose]]
  if (!current || new Date(current).getTime() !== Number(issued)) return null
  return user.id
}
