import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

import { env } from '@/lib/env'
import { signValue, verifyValue } from '@/lib/signed-token'

import type { OrderInput, PaymentProvider, ProviderEvent } from './provider'
import { providerEventSchema } from './provider'

/** Webhooks older or newer than this are refused (replay protection). */
const SIGNATURE_TOLERANCE_SECONDS = 300
export const MOCK_SIGNATURE_HEADER = 'x-mock-signature'

/** The mock gateway's webhook secret, derived from the app secret so no extra setting is needed. */
const webhookSecret = () =>
  createHmac('sha256', env.PAYLOAD_SECRET).update('mock-payment-webhook').digest('hex')

const hmac = (timestamp: number, body: string) =>
  createHmac('sha256', webhookSecret()).update(`${timestamp}.${body}`).digest('hex')

/** Signature header for a webhook body, as the mock gateway sends it. */
export function signMockWebhook(body: string, now = new Date()): string {
  const timestamp = Math.floor(now.getTime() / 1000)
  return `t=${timestamp},v1=${hmac(timestamp, body)}`
}

/** An order as carried to the mock gateway's page, signed so it can't be altered. */
export type MockOrder = OrderInput & { orderId: string; returnUrl: string }

/** The order inside a mock checkout link, or null if the link was altered or is over a day old. */
export const mockOrderFromToken = (token: string | null) =>
  verifyValue<MockOrder>(token ?? undefined, 'mock-pay-order', webhookSecret())

/** The gateway's id for the payment made against an order (stable, like a real gateway's). */
export const mockPaymentId = (orderId: string) =>
  `pay_mock_${createHash('sha256').update(orderId).digest('hex').slice(0, 16)}`

/** Build a signed gateway event for an order. */
export function mockEvent(
  order: Pick<MockOrder, 'orderId' | 'amountPaise' | 'currency'>,
  outcome: 'succeeded' | 'failed' | 'pending',
  now = new Date(),
): ProviderEvent {
  return {
    id: `evt_mock_${randomBytes(9).toString('base64url')}`,
    type: `payment.${outcome}`,
    orderId: order.orderId,
    paymentId: mockPaymentId(order.orderId),
    amountPaise: order.amountPaise,
    currency: order.currency,
    failureReason: outcome === 'failed' ? 'Declined by the bank (mock)' : undefined,
    occurredAt: now.toISOString(),
  }
}

/**
 * Local stand-in for a real gateway: a hosted checkout page at /dev/pay where
 * the tester chooses Succeed, Fail or Leave pending, and HMAC-signed webhooks.
 * Nothing leaves this machine.
 */
export const mockProvider: PaymentProvider = {
  id: 'mock',

  async createOrder() {
    return { orderId: `order_mock_${randomBytes(9).toString('base64url')}` }
  },

  checkoutUrl(order, returnUrl) {
    const token = signValue(
      { ...order, returnUrl } satisfies MockOrder,
      'mock-pay-order',
      webhookSecret(),
      24 * 60 * 60,
    )
    return `${env.NEXT_PUBLIC_SERVER_URL}/dev/pay?order=${token}`
  },

  async refund() {
    return { refundId: `rfnd_mock_${randomBytes(9).toString('base64url')}` }
  },

  verifyWebhook(rawBody, headers, now = new Date()) {
    const header = headers.get(MOCK_SIGNATURE_HEADER) ?? ''
    const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]))
    const timestamp = Number(parts.t)
    if (!Number.isInteger(timestamp) || !parts.v1) return null
    if (Math.abs(now.getTime() / 1000 - timestamp) > SIGNATURE_TOLERANCE_SECONDS) return null
    const expected = Buffer.from(hmac(timestamp, rawBody))
    const given = Buffer.from(parts.v1)
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
    try {
      const parsed = providerEventSchema.safeParse(JSON.parse(rawBody))
      return parsed.success ? parsed.data : null
    } catch {
      return null
    }
  },
}
