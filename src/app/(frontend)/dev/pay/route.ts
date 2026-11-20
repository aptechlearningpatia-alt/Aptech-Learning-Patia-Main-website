import { createTranslator } from 'next-intl'

import { defaultLocale } from '@/i18n/config'
import { createFormat } from '@/i18n/format'
import { catalogs } from '@/i18n/messages'
import { env } from '@/lib/env'
import {
  MOCK_SIGNATURE_HEADER,
  type MockOrder,
  mockEvent,
  mockOrderFromToken,
  signMockWebhook,
} from '@/modules/payments/mock-provider'
import { paymentProvider } from '@/modules/payments/provider'

const OUTCOMES = ['succeeded', 'failed', 'pending'] as const

const enabled = () => paymentProvider()?.id === 'mock'
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const t = createTranslator({
  locale: defaultLocale,
  messages: catalogs[defaultLocale],
  namespace: 'devPay',
})

function page(body: string) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t('title')}</title>
<style>body{font-family:system-ui,sans-serif;max-width:30rem;margin:3rem auto;padding:0 1rem;color:#0b2350}.note{border:2px dashed #8fa3c2;padding:.6rem .8rem}.amount{font-size:2.5rem;font-weight:800;margin:.25rem 0 1.5rem}form{display:inline}button{margin:.25rem .5rem .25rem 0;padding:.7rem 1.1rem;font:inherit;font-weight:700;border:2px solid #0b2350;background:#fff;cursor:pointer}button.go{background:#ff6b1a}a{color:inherit}</style></head><body>${body}</body></html>`
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}

function choices(token: string) {
  const button = (outcome: string, label: string, go = false) =>
    `<form method="post"><input type="hidden" name="order" value="${escape(token)}"><input type="hidden" name="outcome" value="${outcome}"><button type="submit"${go ? ' class="go"' : ''}>${label}</button></form>`
  return [
    button('succeeded', t('succeed'), true),
    button('failed', t('fail')),
    button('pending', t('pending')),
    button('cancel', t('cancel')),
  ].join('')
}

/** Mock hosted checkout: shows the order and lets the tester choose what the bank does. */
export async function GET(request: Request) {
  if (!enabled()) return new Response(null, { status: 404 })
  const token = new URL(request.url).searchParams.get('order')
  const order = mockOrderFromToken(token)
  if (!order) return page(`<h1>${t('title')}</h1><p>${t('invalid')}</p>`)
  const format = createFormat(defaultLocale)
  return page(`<h1>${t('title')}</h1><p class="note">${t('note')}</p>
<p>${escape(order.description)}</p><p class="amount">${format.money(order.amountPaise)}</p>
<p>${t('order', { id: escape(order.orderId) })}</p>${choices(token!)}`)
}

/** The tester chose an outcome: send the signed webhook, then return the learner to the site. */
export async function POST(request: Request) {
  if (!enabled()) return new Response(null, { status: 404 })
  const form = await request.formData()
  const token = String(form.get('order') ?? '')
  const order: MockOrder | null = mockOrderFromToken(token)
  if (!order) return page(`<h1>${t('title')}</h1><p>${t('invalid')}</p>`)
  const outcome = String(form.get('outcome'))
  if (outcome !== 'cancel') {
    if (!OUTCOMES.includes(outcome as (typeof OUTCOMES)[number]))
      return new Response(null, { status: 400 })
    const body = JSON.stringify(mockEvent(order, outcome as (typeof OUTCOMES)[number]))
    const delivery = await fetch(`${env.NEXT_PUBLIC_SERVER_URL}/payments/webhook/mock`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [MOCK_SIGNATURE_HEADER]: signMockWebhook(body),
      },
      body,
    }).catch(() => null)
    if (!delivery?.ok) {
      return page(
        `<h1>${t('title')}</h1><p>${t('deliveryFailed', { status: delivery?.status ?? 0 })}</p>${choices(token)}`,
      )
    }
  }
  return Response.redirect(order.returnUrl, 303)
}
