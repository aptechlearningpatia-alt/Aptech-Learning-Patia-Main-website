import config from '@payload-config'
import { getPayload } from 'payload'

import { redeemRoadmapLink, ROADMAP_EXPIRED_PATH, roadmapLink } from '@/modules/crm/roadmap'

/**
 * The link in a roadmap confirmation email (M32): while it is valid, each
 * visit issues a fresh short-lived download link and goes straight to it.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<'/resources/roadmaps/open/[token]'>,
) {
  const { token } = await params
  const payload = await getPayload({ config })
  const link = token.length <= 512 ? await redeemRoadmapLink(payload, 'email', token) : null
  const target = link ? roadmapLink('download', link.inquiryId) : ROADMAP_EXPIRED_PATH
  return new Response(null, {
    status: 303,
    headers: {
      Location: new URL(target, request.url).toString(),
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex',
    },
  })
}
