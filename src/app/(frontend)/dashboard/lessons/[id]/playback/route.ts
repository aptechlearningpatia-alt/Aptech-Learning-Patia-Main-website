import config from '@payload-config'
import { getPayload } from 'payload'

import { sessionHeaders } from '@/modules/accounts/current-user'
import { issuePlayback, type PlaybackRefusal } from '@/modules/learning/lessons'

const NO_STORE = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }

const REFUSAL_STATUS: Record<PlaybackRefusal, number> = {
  not_found: 404,
  none: 404,
  paused: 403,
  expired: 403,
  unavailable: 503,
}

/**
 * A fresh playback link for a lesson (JSON), issued after the access check
 * and valid for a few minutes. The lesson page calls it when its link runs
 * out. Signed out → 401; not theirs → 404; paused (overdue instalment) or
 * recording period over → 403 with the reason; no playable video → 503.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<'/dashboard/lessons/[id]/playback'>,
) {
  const { id } = await params
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: sessionHeaders(request.headers) })
  if (!user) return Response.json({ reason: 'signed_out' }, { status: 401, headers: NO_STORE })
  const result = await issuePlayback(payload, user, Number(id))
  if (!result.ok)
    return Response.json(
      { reason: result.reason },
      { status: REFUSAL_STATUS[result.reason], headers: NO_STORE },
    )
  return Response.json(result.playback, { headers: NO_STORE })
}
