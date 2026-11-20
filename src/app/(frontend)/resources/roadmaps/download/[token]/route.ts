import config from '@payload-config'
import { type DocumentProps, renderToBuffer } from '@react-pdf/renderer'
import { getLocale } from 'next-intl/server'
import { getPayload } from 'payload'
import { createElement, type ReactElement } from 'react'

import { env } from '@/lib/env'
import { DEFAULT_TIMEZONE, todayIn } from '@/lib/time'
import { getProgrammeDetail, getSiteSettings, listProgrammes } from '@/modules/catalog/queries'
import { RoadmapDocument } from '@/modules/catalog/roadmap-pdf'
import { redeemRoadmapLink, ROADMAP_EXPIRED_PATH } from '@/modules/crm/roadmap'

/**
 * A free roadmap PDF (M32), behind a short-lived signed link that exists only
 * once a roadmap inquiry with consent is stored. Built on every request from
 * the programme's published data (access control on), never cached. An
 * expired or broken link goes back to the roadmaps with a notice.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<'/resources/roadmaps/download/[token]'>,
) {
  const { token } = await params
  const payload = await getPayload({ config })
  const link = token.length <= 512 ? await redeemRoadmapLink(payload, 'download', token) : null
  const summary = link ? (await listProgrammes()).find((p) => p.id === link.courseId) : undefined
  const programme = summary ? await getProgrammeDetail(summary.slug) : null
  if (!programme) return Response.redirect(new URL(ROADMAP_EXPIRED_PATH, request.url), 303)

  const [settings, locale] = await Promise.all([getSiteSettings(), getLocale()])
  const pdf = await renderToBuffer(
    createElement(RoadmapDocument, {
      programme,
      brand: settings.instituteName,
      siteUrl: env.NEXT_PUBLIC_SERVER_URL,
      locale,
      today: todayIn(DEFAULT_TIMEZONE),
    }) as ReactElement<DocumentProps>, // RoadmapDocument renders a <Document>
  )
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${programme.slug}-roadmap.pdf"`,
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex',
    },
  })
}
