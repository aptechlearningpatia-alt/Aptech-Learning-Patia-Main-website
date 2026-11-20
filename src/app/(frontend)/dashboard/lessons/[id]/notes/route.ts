import config from '@payload-config'
import { getPayload } from 'payload'

import { sessionHeaders } from '@/modules/accounts/current-user'
import { issueNotePage, type NoteRefusal } from '@/modules/learning/lesson-materials'

const NO_STORE = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }

const REFUSAL_STATUS: Record<NoteRefusal, number> = {
  not_found: 404,
  none: 404,
  no_page: 404,
  paused: 403,
  expired: 403,
}

/**
 * A link to one page of a lesson's notes (JSON, `?page=<n>`), issued after the
 * access check and valid for a couple of minutes, for this viewer only. The
 * notes viewer calls it each time it shows a page. Signed out → 401; not
 * theirs or no such page → 404; paused (overdue instalment) or recording
 * period over → 403 with the reason.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<'/dashboard/lessons/[id]/notes'>,
) {
  const { id } = await params
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: sessionHeaders(request.headers) })
  if (!user) return Response.json({ reason: 'signed_out' }, { status: 401, headers: NO_STORE })
  const page = Number(new URL(request.url).searchParams.get('page') ?? '1')
  const result = await issueNotePage(payload, user, Number(id), page)
  if (!result.ok)
    return Response.json(
      { reason: result.reason },
      { status: REFUSAL_STATUS[result.reason], headers: NO_STORE },
    )
  return Response.json(result.page, { headers: NO_STORE })
}
