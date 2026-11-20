import { createHash } from 'node:crypto'

import { env } from '@/lib/env'
import { verifyValue } from '@/lib/signed-token'

import { mockEnabled } from '../mock'

/** Mock token endpoint: checks the client secret and the PKCE verifier, then returns an access token. */
export async function POST(request: Request) {
  if (!mockEnabled()) return new Response(null, { status: 404 })
  const form = new URLSearchParams(await request.text())
  if (form.get('client_secret') !== env.GOOGLE_CLIENT_SECRET)
    return Response.json({ error: 'invalid_client' }, { status: 401 })
  const code = verifyValue<{ challenge: string }>(
    form.get('code') ?? '',
    'mock-oauth',
    env.PAYLOAD_SECRET,
  )
  const verifier = form.get('code_verifier') ?? ''
  if (!code || createHash('sha256').update(verifier).digest('base64url') !== code.challenge) {
    return Response.json({ error: 'invalid_grant' }, { status: 400 })
  }
  return Response.json({ access_token: form.get('code'), token_type: 'Bearer', expires_in: 120 })
}
