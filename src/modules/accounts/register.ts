import type { Payload } from 'payload'

import { withTransaction } from '@/lib/db'
import type { User } from '@/payload-types'

import { queueEmail } from '../notifications/queue'
import { issueAccountToken } from './tokens'

/** A sign-up's answers. */
export type NewStudent = {
  name: string
  email: string
  password: string
  /** Phone number from the sign-up form (Google sign-ups have none). */
  phone?: string
  /** The programme they're interested in; undefined = not sure yet. */
  programmeInterest?: number
  timezone?: string
  ipHash: string
}

/** The email is already registered. Callers must not reveal this to the visitor. */
export class EmailTakenError extends Error {
  constructor() {
    super('Email already registered')
    this.name = 'EmailTakenError'
  }
}

/**
 * Create a student account (unverified) and queue the confirmation email in
 * the same transaction. Returns the queued job ids to send right away.
 */
export async function registerStudent(
  payload: Payload,
  input: NewStudent,
): Promise<{ user: User; jobIds: (number | string)[] }> {
  const email = input.email.trim().toLowerCase()
  const existing = await payload.count({
    collection: 'users',
    where: { email: { equals: email } },
    overrideAccess: true,
  })
  if (existing.totalDocs) throw new EmailTakenError()

  return withTransaction(payload, async (req) => {
    const user = await payload.create({
      collection: 'users',
      data: {
        name: input.name,
        email,
        password: input.password,
        role: 'student',
        phone: input.phone,
        programmeInterest: input.programmeInterest,
        timezone: input.timezone,
        ipHash: input.ipHash,
        verificationIssuedAt: new Date().toISOString(),
      },
      // A public sign-up is always a student, even on an empty database.
      context: { publicSignup: true },
      overrideAccess: true,
      req,
    })
    return { user, jobIds: [await queueEmail(req, 'account.verify', user.id)] }
  })
}

/** Shortest time between two confirmation emails to the same account. */
export const RESEND_COOLDOWN_MS = 2 * 60_000

/**
 * Queue a fresh confirmation email for an unconfirmed student — at most one
 * every two minutes per account. Returns the queued job ids (none when nothing
 * is sent); callers answer the same either way, so accounts can't be discovered.
 */
export async function resendVerification(
  payload: Payload,
  email: string,
  now = Date.now(),
): Promise<(number | string)[]> {
  const address = email.trim().toLowerCase()
  const user = (
    await payload.find({
      collection: 'users',
      where: { email: { equals: address } },
      limit: 1,
      overrideAccess: true,
    })
  ).docs[0]
  if (!user || user.role !== 'student' || user.emailVerifiedAt) return []
  const issued = user.verificationIssuedAt ? new Date(user.verificationIssuedAt).getTime() : 0
  if (now - issued < RESEND_COOLDOWN_MS) return []
  return withTransaction(payload, async (req) => {
    await issueAccountToken(req, 'verify', user.id)
    return [await queueEmail(req, 'account.verify', user.id)]
  })
}

/** Password rules for students: long enough, and not the email address. */
export function passwordProblem(
  password: string,
  email: string,
): 'tooShort' | 'sameAsEmail' | null {
  if (password.length < 10) return 'tooShort'
  if (password.trim().toLowerCase() === email.trim().toLowerCase()) return 'sameAsEmail'
  return null
}
