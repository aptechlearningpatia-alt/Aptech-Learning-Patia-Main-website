import config from '@payload-config'
import { after } from 'next/server'
import { getPayload } from 'payload'

import { sendSoon } from '@/lib/jobs'
import { track } from '@/modules/analytics/track'
import { providerById } from '@/modules/payments/provider'
import { handlePaymentEvent } from '@/modules/payments/service'

const MAX_BODY = 64 * 1024

/**
 * Payment gateway webhooks. Only a correctly signed, recent event is accepted;
 * processing is idempotent, so the gateway may safely deliver an event more
 * than once. Any error answers 500 so the gateway retries later.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<'/payments/webhook/[provider]'>,
) {
  const provider = providerById((await params).provider)
  if (!provider) return new Response(null, { status: 404 })
  const raw = await request.text()
  if (raw.length > MAX_BODY) return new Response(null, { status: 413 })
  const event = provider.verifyWebhook(raw, request.headers)
  if (!event) return Response.json({ error: 'invalid_signature' }, { status: 401 })

  const payload = await getPayload({ config })
  const result = await handlePaymentEvent(payload, provider.id, event)
  sendSoon(payload, result.jobIds)
  if (
    result.outcome === 'applied' &&
    (result.status === 'succeeded' || result.status === 'failed')
  ) {
    const name = result.status === 'succeeded' ? 'payment_succeeded' : 'payment_failed'
    after(() => track(payload, name, { path: '/checkout', courseId: result.courseId }))
  }
  return Response.json({ received: true, outcome: result.outcome })
}
