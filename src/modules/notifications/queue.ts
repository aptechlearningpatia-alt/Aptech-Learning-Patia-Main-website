import type { PayloadRequest } from 'payload'

import type { EmailKind } from './kinds'

/**
 * Queue an email for the background worker. Runs inside the caller's
 * transaction, so the email is queued only if the change that triggered it
 * is saved. Only ids go into the job; content is built fresh when sending.
 * `toUserId` picks the recipient for emails sent to many people (e.g. every
 * learner in a batch).
 */
export async function queueEmail(
  req: PayloadRequest,
  kind: EmailKind,
  refId: number,
  waitUntil?: Date,
  toUserId?: number,
): Promise<number | string> {
  const job = await req.payload.jobs.queue({
    task: 'sendEmail',
    input: { kind, refId, toUserId },
    waitUntil,
    req,
  })
  return job.id
}
