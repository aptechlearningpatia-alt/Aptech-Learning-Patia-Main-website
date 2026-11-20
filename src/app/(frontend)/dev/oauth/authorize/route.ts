import { createTranslator } from 'next-intl'

import { defaultLocale } from '@/i18n/config'
import { catalogs } from '@/i18n/messages'
import { env } from '@/lib/env'
import { signValue } from '@/lib/signed-token'

import { mockEnabled, mockSub } from '../mock'

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** Mock "Google" consent screen: pick an email and name, then return a code to the app. */
export async function GET(request: Request) {
  if (!mockEnabled()) return new Response(null, { status: 404 })
  const t = createTranslator({
    locale: defaultLocale,
    messages: catalogs[defaultLocale],
    namespace: 'devOAuth',
  })
  const params = new URL(request.url).searchParams
  const hidden = ['redirect_uri', 'state', 'code_challenge']
    .map((k) => `<input type="hidden" name="${k}" value="${escape(params.get(k) ?? '')}">`)
    .join('')
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t('title')}</title>
<style>body{font-family:system-ui,sans-serif;max-width:28rem;margin:4rem auto;padding:0 1rem;color:#0b2350}label{display:block;margin:1rem 0 .25rem;font-weight:700}input{width:100%;padding:.6rem;border:2px solid #8fa3c2;font:inherit;box-sizing:border-box}button{margin-top:1.5rem;padding:.7rem 1.2rem;font:inherit;font-weight:700;background:#ff6b1a;border:2px solid #0b2350}</style></head>
<body><h1>${t('title')}</h1><p>${t('lede')}</p><form method="post">${hidden}
<label for="email">${t('email')}</label><input id="email" name="email" type="email" required value="learner@example.com">
<label for="name">${t('name')}</label><input id="name" name="name" value="Mock Learner">
<button type="submit">${t('continue')}</button></form></body></html>`
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}

/** Consent given: redirect back to the app with a signed one-time code. */
export async function POST(request: Request) {
  if (!mockEnabled()) return new Response(null, { status: 404 })
  const form = await request.formData()
  const email = String(form.get('email') ?? '')
    .trim()
    .toLowerCase()
  const name = String(form.get('name') ?? '').trim()
  const redirectUri = String(form.get('redirect_uri') ?? '')
  const code = signValue(
    { email, name, sub: mockSub(email), challenge: String(form.get('code_challenge') ?? '') },
    'mock-oauth',
    env.PAYLOAD_SECRET,
    120,
  )
  const target = new URL(redirectUri)
  target.searchParams.set('code', code)
  target.searchParams.set('state', String(form.get('state') ?? ''))
  return Response.redirect(target.toString(), 303)
}
