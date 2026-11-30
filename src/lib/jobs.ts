// '.js' so Node's ESM resolver (seed scripts, Playwright helpers) finds it too.
import { timingSafeEqual } from 'node:crypto'

import { after } from 'next/server.js'
import type { Payload } from 'payload'

/**
 * Run queued jobs (e.g. emails) right after the response, so nobody waits for
 * them and nothing depends on the background runner (which is off on the
 * hosted site). Only jobs nobody has started are picked up, so a job the
 * background runner already sent is skipped, never sent twice. Jobs that fail
 * here are retried by the background runner, where it runs.
 */
export function sendSoon(payload: Payload, jobIds: (number | string)[]): void {
  // Outside the Next.js server (scripts, tests) the background runner sends them.
  if (!jobIds.length || !process.env.NEXT_RUNTIME) return
  try {
    after(() =>
      payload.jobs.run({ allQueues: true, limit: jobIds.length, where: { id: { in: jobIds } } }),
    )
  } catch {
    // Inside the server but not handling a request (e.g. a background task): same as above.
  }
}

/**
 * Whether a request is the hosted site's outside scheduler (MIGRATION.md 2.4):
 * it carries `Authorization: Bearer <CRON_SECRET>`. Compared in constant time;
 * always false while CRON_SECRET isn't set.
 */
export function isSchedulerCall(headers: Headers, secret = process.env.CRON_SECRET): boolean {
  if (!secret || secret.length < 32) return false
  const sent = Buffer.from(headers.get('authorization') ?? '')
  const expected = Buffer.from(`Bearer ${secret}`)
  return sent.length === expected.length && timingSafeEqual(sent, expected)
}
