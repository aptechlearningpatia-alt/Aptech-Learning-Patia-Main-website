import type { Payload } from 'payload'

import type { AnalyticsEvent } from './events'

/** Record one funnel event. Call it after the response (e.g. in `after()`), never on the request path. */
export async function track(
  payload: Payload,
  name: AnalyticsEvent,
  { path, courseId }: { path?: string; courseId?: number } = {},
): Promise<void> {
  await payload.create({
    collection: 'analytics-events',
    data: { name, path: path?.slice(0, 300), course: courseId },
    overrideAccess: true,
  })
}
