import type { PostgresAdapter } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { seatsTakenByBatch } from '../enrollment/service'

/** Seats taken per batch (confirmed or completed enrollments plus live seat holds). Always live, never cached. */
export async function getSeatsTaken(
  payload: Payload,
  batchIds: number[],
  now = new Date(),
): Promise<Map<number, number>> {
  return seatsTakenByBatch((payload.db as unknown as PostgresAdapter).drizzle, batchIds, now)
}
