import { env } from '@/lib/env'
import { verifyValue } from '@/lib/signed-token'

import { mockEnabled } from '../mock'

/** Mock userinfo endpoint: returns the profile chosen on the mock consent screen. */
export async function GET(request: Request) {
  if (!mockEnabled()) return new Response(null, { status: 404 })
  const token = request.headers.get('authorization')?.replace(/^Bearer /, '')
  const profile = verifyValue<{ email: string; name: string; sub: string }>(
    token,
    'mock-oauth',
    env.PAYLOAD_SECRET,
  )
  if (!profile) return Response.json({ error: 'invalid_token' }, { status: 401 })
  return Response.json({
    sub: profile.sub,
    email: profile.email,
    email_verified: true,
    name: profile.name,
  })
}
