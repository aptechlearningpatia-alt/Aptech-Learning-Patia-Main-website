import config from '@payload-config'
import { after } from 'next/server'
import { getPayload } from 'payload'
import { z } from 'zod'

import { CLIENT_EVENTS } from '@/modules/analytics/events'
import { track } from '@/modules/analytics/track'

const eventSchema = z.object({
  name: z.enum(CLIENT_EVENTS as [string, ...string[]]),
  path: z.string().startsWith('/').max(300),
  course: z.number().int().positive().optional(),
})

/** Beacon endpoint for browser-reported events. Same-origin only; answers before writing. */
export async function POST(request: Request) {
  // Same-origin only: the beacon's Origin must match the host it was sent to.
  const origin = request.headers.get('origin')
  if (origin && new URL(origin).host !== request.headers.get('host')) {
    return new Response(null, { status: 403 })
  }

  const parsed = eventSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return new Response(null, { status: 400 })

  const { name, path, course } = parsed.data
  after(async () => {
    const payload = await getPayload({ config })
    await track(payload, name as (typeof CLIENT_EVENTS)[number], { path, courseId: course })
  })
  return new Response(null, { status: 204 })
}
