import type { TaskConfig } from 'payload'

import { deliverEmail } from '@/modules/notifications/compose'
import { EMAIL_KINDS, type EmailKind } from '@/modules/notifications/kinds'

/**
 * Background task that sends one email. Retries with exponential backoff
 * (30s, 1m, 2m, 4m, 8m) so a brief SMTP outage never loses a message; jobs
 * that still fail stay visible to admins in the jobs list.
 */
export const sendEmailTask: TaskConfig<{
  input: { kind: EmailKind; refId: number; toUserId?: number | null }
  output: { result: 'sent' | 'skipped' }
}> = {
  slug: 'sendEmail',
  label: 'Send email',
  retries: { attempts: 5, backoff: { type: 'exponential', delay: 30_000 } },
  inputSchema: [
    {
      name: 'kind',
      type: 'select',
      required: true,
      options: EMAIL_KINDS.map((value) => ({ value, label: value })),
    },
    { name: 'refId', type: 'number', required: true },
    { name: 'toUserId', type: 'number' },
  ],
  outputSchema: [{ name: 'result', type: 'text', required: true }],
  handler: async ({ input, req }) => ({
    output: {
      result: await deliverEmail(req.payload, input.kind, input.refId, input.toUserId ?? undefined),
    },
  }),
}
