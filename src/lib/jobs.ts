// '.js' so Node's ESM resolver (seed scripts, Playwright helpers) finds it too.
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
