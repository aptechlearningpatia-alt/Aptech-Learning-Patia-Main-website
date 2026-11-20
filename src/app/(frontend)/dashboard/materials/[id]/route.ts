import config from '@payload-config'
import { getPayload } from 'payload'

import { signedFileUrl } from '@/lib/storage'
import { sessionHeaders } from '@/modules/accounts/current-user'

/**
 * Open a course material: a link goes straight there; a file gets a
 * five-minute signed download link. Only learners enrolled in the course
 * (and staff) get past the access check.
 */
export async function GET(request: Request, { params }: RouteContext<'/dashboard/materials/[id]'>) {
  const { id: rawId } = await params
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: sessionHeaders(request.headers) })
  if (!user) {
    const next = encodeURIComponent(`/dashboard/materials/${rawId}`)
    return Response.redirect(new URL(`/login?next=${next}`, request.url), 303)
  }
  const id = Number(rawId)
  if (!Number.isInteger(id)) return new Response(null, { status: 404 })
  const material = await payload
    .find({
      collection: 'materials',
      where: { id: { equals: id } },
      depth: 0,
      limit: 1,
      user,
      overrideAccess: false,
    })
    .then((r) => r.docs[0])
    .catch(() => undefined)
  if (!material) return new Response(null, { status: 404 })

  if (material.kind === 'link' && material.url) return Response.redirect(material.url, 303)
  const fileId = typeof material.file === 'object' ? material.file?.id : material.file
  if (!fileId) return new Response(null, { status: 404 })
  const file = await payload.findByID({ collection: 'documents', id: fileId, overrideAccess: true })
  if (!file.filename) return new Response(null, { status: 404 })
  const key = [file.prefix, file.filename].filter(Boolean).join('/')
  const url = await signedFileUrl(key, { downloadName: file.filename })
  return new Response(null, {
    status: 303,
    headers: { Location: url, 'Cache-Control': 'private, no-store' },
  })
}
