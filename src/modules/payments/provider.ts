import { z } from 'zod'

import { mockProvider } from './mock-provider'

/** A payment order: what the learner is asked to pay in one checkout attempt. */
export type OrderInput = {
  amountPaise: number
  currency: 'INR'
  /** Our receipt key, shown in the gateway dashboard (the enrollment reference). */
  receipt: string
  /** Shown to the learner on the gateway's page. */
  description: string
}

/** A gateway notification, already verified and normalised. */
export const providerEventSchema = z.object({
  id: z.string().min(1).max(100),
  type: z.enum(['payment.succeeded', 'payment.failed', 'payment.pending']),
  orderId: z.string().min(1).max(100),
  paymentId: z.string().min(1).max(100).optional(),
  amountPaise: z.number().int().nonnegative(),
  currency: z.string().length(3),
  failureReason: z.string().max(300).optional(),
  occurredAt: z.iso.datetime(),
})
export type ProviderEvent = z.infer<typeof providerEventSchema>

/**
 * What every payment gateway adapter provides. The learner pays on the
 * gateway's own page; the gateway tells us the result with a signed webhook,
 * and only that webhook can confirm an enrollment.
 */
export interface PaymentProvider {
  readonly id: 'mock'
  /** Register an order with the gateway. */
  createOrder(input: OrderInput): Promise<{ orderId: string }>
  /** Where to send the learner to pay for an order; they come back to `returnUrl`. */
  checkoutUrl(order: OrderInput & { orderId: string }, returnUrl: string): string
  /** The event in a webhook request, or null when its signature is missing, wrong or stale. */
  verifyWebhook(rawBody: string, headers: Headers, now?: Date): ProviderEvent | null
  /** Send money back for a captured payment. Returns the gateway's refund id. */
  refund(input: { paymentId: string; amountPaise: number }): Promise<{ refundId: string }>
}

/**
 * The gateway in use, or null when online payment isn't available. The mock
 * gateway never runs in production; the Razorpay adapter is a go-live task.
 */
export function paymentProvider(): PaymentProvider | null {
  return process.env.NODE_ENV === 'production' ? null : mockProvider
}

/** Look up a gateway by the id in its webhook URL. */
export function providerById(id: string): PaymentProvider | null {
  const provider = paymentProvider()
  return provider && provider.id === id ? provider : null
}
