import config from '@payload-config'
import { type DocumentProps, renderToBuffer } from '@react-pdf/renderer'
import { getLocale } from 'next-intl/server'
import { getPayload } from 'payload'
import { createElement, type ReactElement } from 'react'

import { env } from '@/lib/env'
import { DEFAULT_TIMEZONE, todayIn } from '@/lib/time'
import { sessionHeaders } from '@/modules/accounts/current-user'
import { isProgramme } from '@/modules/catalog/programmes'
import { getCourseBySlug, getSiteSettings } from '@/modules/catalog/queries'
import { maySeeOlderCourse, RETIRED_CATALOGUE_TARGET } from '@/modules/catalog/retired'
import { SyllabusDocument } from '@/modules/catalog/syllabus-pdf'
import type { User } from '@/payload-types'

/**
 * Printable syllabus PDF for a published course, generated from its current
 * data. An older single-level course's is retired with its page (D98): only
 * its own learners and staff get it, anyone else goes to the programmes.
 */
export async function GET(request: Request, { params }: RouteContext<'/courses/[slug]/syllabus'>) {
  const { slug } = await params
  const course = /^[a-z0-9-]{1,80}$/.test(slug) ? await getCourseBySlug(slug) : null
  if (!course) return new Response(null, { status: 404 })
  if (!isProgramme(course)) {
    const payload = await getPayload({ config })
    const { user } = await payload.auth({ headers: sessionHeaders(request.headers) })
    if (!(await maySeeOlderCourse(user as User | null, course.id)))
      return Response.redirect(new URL(RETIRED_CATALOGUE_TARGET, request.url), 307)
  }

  const [settings, locale] = await Promise.all([getSiteSettings(), getLocale()])
  const pdf = await renderToBuffer(
    createElement(SyllabusDocument, {
      course,
      brand: settings.instituteName,
      siteUrl: env.NEXT_PUBLIC_SERVER_URL,
      locale,
      today: todayIn(DEFAULT_TIMEZONE),
    }) as ReactElement<DocumentProps>, // SyllabusDocument renders a <Document>
  )
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${course.slug}-syllabus.pdf"`,
      // Per viewer for an older course (D98); programmes' stay shareable.
      'Cache-Control': isProgramme(course) ? 'public, max-age=300' : 'private, no-store',
    },
  })
}
