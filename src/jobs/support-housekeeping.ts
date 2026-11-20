import type { TaskConfig } from 'payload'

import { closeStaleResolved } from '@/modules/support/service'

/** Hourly: close support requests that stayed resolved for a week without a reply. */
export const supportHousekeepingTask: TaskConfig<{
  input: Record<string, never>
  output: { closed: number }
}> = {
  slug: 'supportHousekeeping',
  label: 'Close stale support requests',
  schedule: [{ cron: '0 0 * * * *', queue: 'default' }],
  outputSchema: [{ name: 'closed', type: 'number', required: true }],
  handler: async ({ req }) => ({ output: { closed: await closeStaleResolved(req.payload) } }),
}
