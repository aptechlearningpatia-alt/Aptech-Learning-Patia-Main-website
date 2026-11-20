import config from '@payload-config'
import { getPayload } from 'payload'

import { sessionHeaders } from '@/modules/accounts/current-user'
import { joinWindow } from '@/modules/learning/rules'

/**
 * "Join class": sends an enrolled learner to the live class link, only from
 * 30 minutes before the class until shortly after it ends. The link itself
 * never appears in a page, so it can't be copied in advance or shared.
 */
export async function GET(request: Request, { params }: RouteContext<'/dashboard/join/[session]'>) {
  const { session: rawId } = await params
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: sessionHeaders(request.headers) })
  const back = (query: string) =>
    Response.redirect(new URL(`/dashboard?${query}`, request.url), 303)
  if (!user) {
    const next = encodeURIComponent(`/dashboard/join/${rawId}`)
    return Response.redirect(new URL(`/login?next=${next}`, request.url), 303)
  }
  const id = Number(rawId)
  if (!Number.isInteger(id)) return new Response(null, { status: 404 })

  // Access control decides whether this user may see the session at all.
  const visible = await payload
    .find({
      collection: 'class-sessions',
      where: { id: { equals: id } },
      depth: 0,
      limit: 1,
      user,
      overrideAccess: false,
    })
    .then((r) => r.docs[0])
    .catch(() => undefined)
  if (!visible) return new Response(null, { status: 404 })

  const window = joinWindow(visible)
  if (window !== 'open') return back(`join=${window}`)
  const session = await payload.findByID({
    collection: 'class-sessions',
    id,
    depth: 1,
    overrideAccess: true,
  })
  const batch = typeof session.batch === 'object' ? session.batch : null
  const link = session.meetingLink || batch?.meetingLink
  if (!link || !/^https:\/\//.test(link)) return back('join=no_link')
  return Response.redirect(link, 303)
}
