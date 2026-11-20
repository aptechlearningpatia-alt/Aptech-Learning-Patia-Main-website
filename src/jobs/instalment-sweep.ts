import type { TaskConfig } from 'payload'

import { sweepInstalments } from '@/modules/payments/instalments'

/** Every ten minutes: instalment reminders (3 days before, on the day) and overdue handling (M26). */
export const instalmentSweepTask: TaskConfig<{
  input: Record<string, never>
  output: { reminded: number; overdue: number }
}> = {
  slug: 'instalmentSweep',
  label: 'Instalment reminders and overdue',
  schedule: [{ cron: '0 */10 * * * *', queue: 'default' }],
  outputSchema: [
    { name: 'reminded', type: 'number', required: true },
    { name: 'overdue', type: 'number', required: true },
  ],
  handler: async ({ req }) => ({ output: await sweepInstalments(req.payload) }),
}
