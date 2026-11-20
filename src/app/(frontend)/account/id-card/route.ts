import config from '@payload-config'
import { getLocale } from 'next-intl/server'
import { getPayload } from 'payload'

import { sessionHeaders } from '@/modules/accounts/current-user'
import { getIdCard } from '@/modules/accounts/id-card'
import { renderIdCard } from '@/modules/accounts/id-card-pdf'
import { ID_CARD_DOWNLOAD_PATH } from '@/modules/accounts/id-card-rules'
import { getSiteSettings } from '@/modules/catalog/queries'
import type { User } from '@/payload-types'

/**
 * The signed-in student's ID card as a one-page PDF (M28). Visitors are sent to
 * sign in and back; accounts without a student ID get a 404.
 */
export async function GET(request: Request) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: sessionHeaders(request.headers) })
  if (!user) {
    const next = encodeURIComponent(ID_CARD_DOWNLOAD_PATH)
    return Response.redirect(new URL(`/login?next=${next}`, request.url), 303)
  }
  const [locale, settings] = await Promise.all([getLocale(), getSiteSettings()])
  const card = await getIdCard(payload, user as User, locale)
  if (!card) return new Response(null, { status: 404 })
  const pdf = await renderIdCard(card, { brand: settings.instituteName, locale })
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${card.fileName}"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
