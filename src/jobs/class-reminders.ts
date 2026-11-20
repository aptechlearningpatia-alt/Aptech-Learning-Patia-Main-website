import type { TaskConfig } from 'payload'

import { sendClassReminders } from '@/modules/learning/notify'

/** Every five minutes: queue the class reminders (day before, hour before) that are due. */
export const classRemindersTask: TaskConfig<{
  input: Record<string, never>
  output: { queued: number }
}> = {
  slug: 'classReminders',
  label: 'Queue class reminders',
  schedule: [{ cron: '0 */5 * * * *', queue: 'default' }],
  outputSchema: [{ name: 'queued', type: 'number', required: true }],
  handler: async ({ req }) => ({ output: await sendClassReminders(req.payload) }),
}
