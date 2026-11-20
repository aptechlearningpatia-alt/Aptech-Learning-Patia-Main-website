import type { TaskConfig } from 'payload'

import { expireSeatHolds } from '@/modules/enrollment/service'

/** Every minute: free seats from abandoned checkouts (holds with a payment in progress are extended). */
export const expireSeatHoldsTask: TaskConfig<{
  input: Record<string, never>
  output: { expired: number; extended: number }
}> = {
  slug: 'expireSeatHolds',
  label: 'Expire seat holds',
  schedule: [{ cron: '0 * * * * *', queue: 'default' }],
  outputSchema: [
    { name: 'expired', type: 'number', required: true },
    { name: 'extended', type: 'number', required: true },
  ],
  handler: async ({ req }) => ({ output: await expireSeatHolds(req.payload) }),
}
